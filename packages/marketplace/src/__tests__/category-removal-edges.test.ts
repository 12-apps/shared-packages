import { describe, expect, it, vi } from "vitest";

import type { CategoryRemovalJobPayload } from "../core/category-removal-port";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { categories } from "../server/jobs-categories";
import { listOf, storeWith, type Store } from "./category-removal-fixture";
import { BURGER, FIRST, LAST, asks, latest, publish, stored } from "./category-sync-fixture";
import { TENANT } from "./harness";

/** The removal's odd moments (FUT-7685): purges, publishes on their way, refusals, sweeps, shared ids and two runs at once. */

const DELETE = "delete cat-1";
const MOVE = "item into cat-Outros";
const isSent = (store: Store, call: string) => () => store.calls.includes(call);
const deleted = { state: "DONE", keptCode: null, removedAt: expect.any(Date) as Date };
const removalJob = (store: Store) => latest(asks(store.h)) as CategoryRemovalJobPayload;
/** The category with no product in it. */
async function emptyCategory(): Promise<Store> {
  const shop = await storeWith({ products: [] });
  stored(shop.h, { name: "Burgers", hostCategoryId: "hc-1", externalId: "cat-1" });
  return shop;
}
/** iFood's answer to one call, by its method and the end of its path. */
const on = (method: string, end: string, status: number): NonNullable<Store["hook"]["answer"]> => (request) =>
  request.method === method && request.url.endsWith(end) ? { status, body: JSON.stringify({ message: "not now" }) } : null;

describe("a purge", () => {
  it("before the removal ran takes the engine's row with it, and the category still leaves", async () => {
    const store = await storeWith();
    await store.archive();
    store.rows.splice(0, store.rows.length);
    await store.settle();

    expect(store.calls).toEqual([MOVE, DELETE]);
    expect(await store.view()).toMatchObject(deleted);
  });

  it("asked again once the row is gone adds no second removal", async () => {
    const store = await storeWith();
    await store.archive();
    store.rows.splice(0, store.rows.length);

    expect(await store.h.engine.removeCategory(store.input)).toEqual({ marketplaces: [{ provider: "IFOOD", outcome: "queued" }] });
    expect(await store.h.engine.categoryRemovals(TENANT)).toHaveLength(1);
  });
});

describe("a publish on its way when the category leaves", () => {
  it("is moved after it lands, when it had read the product before the archive", async () => {
    const store = await storeWith();
    store.during.itemsRead = async () => {
      await store.archive();
      await store.settle(() => true);
    };
    await publish(store.h);
    await store.settle();

    expect(store.menu()).toEqual({ Outros: ["AVAILABLE"] });
    expect(await store.view()).toMatchObject(deleted);
  });

  /** A first publish of p-2 that has the category's id and is about to send its item. */
  async function sendingInto(store: Store, answer: NonNullable<Store["hook"]["answer"]>) {
    store.sold["p-2"] = { ...store.sold["p-1"]! };
    store.hook.answer = answer;
    await store.h.engine.publish({ clientId: TENANT, provider: "IFOOD", productId: "p-2" });
  }
  const isPut = ({ method, body }: { method: string; body?: string }) => method === "PUT" && body?.includes('"cat-1"') === true;
  const BOTH = { Outros: ["AVAILABLE", "AVAILABLE"] };

  it("is sent again when iFood took it and the category was deleted before its answer was stored", async () => {
    const store = await storeWith();
    await sendingInto(store, async (request) => {
      if (!isPut(request)) return null;
      await store.archive();
      await store.settle();
      expect(await store.view()).toMatchObject(deleted);
      return null;
    });
    await store.settle();

    expect(store.menu()).toEqual(BOTH);
  });

  it("is sent again when its answer is stored while the delete is on its way", async () => {
    const store = await storeWith();
    const put: { arrived?: () => void; land?: () => void } = {};
    const arrived = new Promise<void>((resolve) => (put.arrived = resolve));
    const landing = new Promise<void>((resolve) => (put.land = resolve));
    const sending: { job?: Promise<boolean> } = {};
    await sendingInto(store, async (request) => {
      if (isPut(request)) {
        put.arrived?.();
        await landing;
      }
      if (request.method === "DELETE") {
        put.land?.();
        await sending.job;
      }
      return null;
    });
    sending.job = store.step();
    await arrived;
    await store.archive();
    await store.settle();

    expect(await store.view()).toMatchObject(deleted);
    expect(store.menu()).toEqual(BOTH);
  });

  it("refused after the delete, creates the category again, which is removed in its turn", async () => {
    const store = await storeWith();
    await sendingInto(store, async (request) => {
      if (!isPut(request)) return null;
      if (store.held.some(({ id }) => id === "cat-1")) {
        await store.archive();
        await store.settle();
      }
      return { status: 404, body: "{}" };
    });
    await store.settle();

    expect(store.calls).toContain("item into cat-Burgers-new");
    expect(store.menu()).toEqual(BOTH);
    expect((await store.h.engine.categoryRemovals(TENANT)).map(({ removedAt }) => removedAt)).toEqual([expect.any(Date), expect.any(Date)]);
  });

  it("is sent again when it lands in a category whose delete iFood refused", async () => {
    const store = await storeWith();
    await sendingInto(store, async (request) => {
      if (request.method === "DELETE") return { status: 400, body: "{}" };
      if (!isPut(request)) return null;
      await store.archive();
      await store.settle(isSent(store, DELETE));
      return null;
    });
    await store.settle();

    expect(store.menu()).toEqual({ Burgers: [], ...BOTH });
  });

  /** A publish of p-2 with the id, landing after the removal ended and left the category there. */
  async function landsAfterTheEnd(store: Store, keptCode: string, before: () => unknown) {
    await sendingInto(store, async (request) => {
      if (!isPut(request) || store.record()) return null;
      await before();
      await store.archive();
      await store.settle();
      expect(await store.view()).toMatchObject({ state: "DONE", keptCode });
      return null;
    });
  }
  /** p-2's one item call, and p-1's move while it was on its way: nothing was sent again. */
  const SENT_ONCE = ["item into cat-1", MOVE];

  it("is sent again when it lands in a category left there with a paused item", async () => {
    const store = await storeWith();
    await landsAfterTheEnd(store, "ITEMS_LEFT", () => store.onIfood.push({ id: "portal", categoryId: "cat-1", status: "UNAVAILABLE" }));
    await store.settle();
    expect(store.menu()).toEqual({ Burgers: ["UNAVAILABLE"], ...BOTH });
  });

  it("is sent again only once while the host still states the old category: it waits, and ends", async () => {
    const store = await storeWith();
    await landsAfterTheEnd(store, "ITEMS_LEFT", () => store.onIfood.push({ id: "portal", categoryId: "cat-1", status: "UNAVAILABLE" }));
    const row = () => store.h.memory.tables.marketplaceCataloguePublication.rows[1]!;
    await store.step();
    Object.assign(store.sold["p-2"]!, { hostCategoryId: "hc-1", categoryName: "Burgers" });
    await store.settle();
    expect(store.calls).toEqual(SENT_ONCE);
    expect(row()).toMatchObject({ status: "PUBLISHING" });

    for (const minutes of [11, 11]) {
      store.tick(minutes * 60_000);
      await store.h.engine.sweepOutbound();
      await store.settle();
    }
    expect(store.calls).toEqual(SENT_ONCE);
    store.tick(25 * 60 * 60_000);
    await store.h.engine.sweepOutbound();
    await store.settle();
    expect(row()).toMatchObject({ status: "FAILED" });
    expect(store.calls).toEqual(SENT_ONCE);
  });

  it("is left where it landed when another category of the store shares the id", async () => {
    const store = await storeWith();
    await landsAfterTheEnd(store, "SHARED", () => stored(store.h, { name: "Lanches", hostCategoryId: "hc-2", externalId: "cat-1" }));
    await store.settle();
    expect(store.calls).toEqual(SENT_ONCE);
  });

  it("is sent once into an id that another category of the store has by now", async () => {
    const store = await storeWith();
    await store.archive();
    await store.settle();
    store.held.push({ id: "cat-1", name: "Lanches" });
    stored(store.h, { name: "Lanches", hostCategoryId: "hc-2", externalId: "cat-1" });
    Object.assign(store.sold["p-1"]!, { hostCategoryId: "hc-2", categoryName: "Lanches" });
    store.tick();
    store.calls.length = 0;
    await publish(store.h);
    await store.settle();

    expect(store.calls).toEqual(["item into cat-1"]);
  });

  it("waits while it asks for the leaving category's id, and is not failed", async () => {
    const store = await storeWith({ products: ["p-1", "p-2"] });
    await store.archive();
    // The host has not moved this one yet.
    Object.assign(store.sold["p-2"]!, { hostCategoryId: "hc-1", categoryName: "Burgers" });
    store.tick();

    const run = publish(store.h, "p-2", FIRST);

    await expect(run).rejects.toThrow("leaving the marketplace");
    expect(store.calls).toEqual([]);
    await store.h.engine.runCatalogue(latest(store.h.enqueued.filter(({ name }) => name === "marketplace.catalogue")).payload as never, LAST);
    expect(store.h.memory.tables.marketplaceCataloguePublication.rows[1]).toMatchObject({ status: "PUBLISHING" });
  });

  it("creating the category while it is archived has it removed afterwards", async () => {
    const store = await storeWith({ products: [] });
    store.held.splice(0, 1);
    Object.assign(store.sold, { "p-1": { name: "Burger", description: null, imageUrl: null, categoryName: "Burgers", hostCategoryId: "hc-1", priceCents: 2500 } });
    store.during.itemsRead = async () => expect(await store.archive()).toEqual({ marketplaces: [] });
    await publish(store.h);
    await store.settle();

    expect(store.menu()).toEqual({ Outros: ["AVAILABLE"] });
    expect(await store.view()).toMatchObject({ ...deleted, externalId: "cat-Burgers-new" });
  });
});

describe("iFood says no, or nothing", () => {
  it.each([400, 404])("a delete refused with a %i, for a category iFood still lists, is shown in iFood's words, and done when asked again", async (status) => {
    const shop = await storeWith();
    shop.hook.answer = on("DELETE", "/categories/cat-1", status);
    await shop.archive();
    await shop.settle();
    expect(await shop.view()).toMatchObject({ state: "FAILED", failureCode: "REFUSED", failureDetail: expect.stringContaining("not now") as string, removedAt: null });
    expect(shop.held.map(({ id }) => id)).toContain("cat-1");

    shop.hook.answer = null;
    shop.tick();
    await shop.h.engine.removeCategory(shop.input);
    await shop.settle();
    expect(shop.calls.filter((sent) => sent === DELETE)).toHaveLength(2);
    expect(await shop.view()).toMatchObject({ ...deleted, failureCode: null });
  });

  it("a refused delete keeps iFood's own words when the category list cannot be read either", async () => {
    const store = await storeWith();
    await store.archive();
    await store.foundEmpty();
    store.hook.answer = (request) => on("DELETE", "/categories/cat-1", 400)(request) ?? (request.url.endsWith("/catalogs") ? { status: 403, body: "{}" } : null);
    await store.settle();
    expect(await store.view()).toMatchObject({ state: "FAILED", failureCode: "REFUSED", failureDetail: expect.stringContaining("not now") as string });
  });

  it.each([
    ["a part of the list", 206, "[]"],
    ["a list with a row it cannot read", 200, '[{"id":"cat-Outros"},{"name":"Burgers"}]'],
  ])("a refused delete is not a category gone on %s, and a restore creates no second one", async (_case, status, body) => {
    const shop = await storeWith();
    shop.hook.answer = (request) => {
      if (request.method === "DELETE") return { status: 400, body: JSON.stringify({ message: "not now" }) };
      return isSent(shop, DELETE)() && request.method === "GET" && request.url.endsWith("/categories") ? { status, body } : null;
    };
    await shop.archive();
    await shop.settle();
    expect(await shop.view()).toMatchObject({ state: "FAILED", failureCode: "REFUSED", removedAt: null });

    await shop.restore();
    await shop.settle();
    expect(shop.menu()).toEqual({ Outros: [], Burgers: ["AVAILABLE"] });
    expect(shop.rows.find(({ hostCategoryId }) => hostCategoryId === "hc-1")?.externalId).toBe("cat-1");
    expect(shop.held.filter(({ name }) => name === "Burgers")).toHaveLength(1);
  });

  it("a refused delete is a category gone when the full list has no such id, and a restore creates it again", async () => {
    const store = await storeWith();
    store.hook.answer = (request) => {
      if (request.method === "DELETE") store.held.splice(0, 1);
      return on("DELETE", "/categories/cat-1", 400)(request);
    };
    await store.archive();
    await store.settle();
    expect(await store.view()).toMatchObject({ ...deleted, failureCode: null });

    await store.restore();
    await store.settle();
    expect(store.rows.find(({ hostCategoryId }) => hostCategoryId === "hc-1")?.externalId).toBe("cat-Burgers-new");
  });

  it("sends no delete for a category that the last reading finds gone", async () => {
    const store = await storeWith();
    await store.archive();
    await store.foundEmpty();
    const seen = { lists: 0 };
    store.hook.answer = ({ url }) => {
      if (url.endsWith("/cat-1/items") && ++seen.lists === 2) store.held.splice(0, 1);
      return null;
    };
    await store.settle();
    expect(store.calls).toEqual([MOVE]);
    expect(await store.view()).toMatchObject(deleted);
  });

  it("creates the category again on a restore, when a delete whose answer was lost had taken it", async () => {
    const store = await storeWith();
    store.hook.answer = (request) => {
      if (request.method !== "DELETE") return null;
      store.held.splice(0, 1);
      throw new Error("timeout");
    };
    await store.archive();
    await store.settle(isSent(store, DELETE));
    expect(await store.view()).toMatchObject({ state: "SENDING", removedAt: null });
    store.tick();
    await store.restore();
    // A publish meanwhile waits for the restore to check the id.
    await expect(publish(store.h, "p-1", FIRST)).rejects.toThrow("leaving the marketplace");
    await store.settle();

    expect(store.menu()).toEqual({ Outros: [], Burgers: ["AVAILABLE"] });
    expect(store.rows.find(({ hostCategoryId }) => hostCategoryId === "hc-1")?.externalId).toBe("cat-Burgers-new");
  });

  it("tries a delete with no answer again, then leaves it to the sweep, which gives up after a day", async () => {
    const store = await storeWith();
    store.hook.answer = on("DELETE", "/categories/cat-1", 503);
    await store.archive();
    await store.settle();
    expect(store.calls.filter((call) => call === DELETE)).toHaveLength(3);
    expect(await store.view()).toMatchObject({ state: "SENDING" });

    store.tick(11 * 60_000);
    expect(await store.h.engine.sweepOutbound()).toBeDefined();
    store.hook.answer = null;
    await store.settle();
    expect(await store.view()).toMatchObject(deleted);

    const lost = await storeWith();
    await lost.archive();
    lost.tick(25 * 60 * 60_000);
    await lost.h.engine.sweepOutbound();
    expect(await lost.view()).toMatchObject({ state: "FAILED", failureCode: "UNANSWERED" });
    expect(lost.calls).toEqual([]);
  });

  it("is asked again by itself when the connection comes back on", async () => {
    const store = await storeWith();
    await store.archive();
    const row = store.h.memory.tables.marketplaceIntegration.rows[0]!;
    row.enabled = false;
    await store.settle();
    expect(await store.view()).toMatchObject({ state: "FAILED", failureCode: "NOT_CONNECTED" });

    store.tick();
    await store.h.connect("IFOOD");
    expect(await store.afterLink()).toBe(1);
    await store.settle();
    expect(await store.view()).toMatchObject(deleted);
  });

  it("is asked again by the after-link job, never by the save that connects: with nothing failed and with a failure the save reads no removal", async () => {
    const store = await storeWith();
    const reads = vi.spyOn(store.h.memory.db.marketplaceCatalogueCategoryRemoval!, "findMany");
    await store.h.connect("IFOOD");
    expect(reads).not.toHaveBeenCalled();

    await store.archive();
    store.h.memory.tables.marketplaceIntegration.rows[0]!.enabled = false;
    await store.settle();
    reads.mockClear();
    store.tick();
    await store.h.connect("IFOOD");
    expect(reads).not.toHaveBeenCalled();
    expect(await store.view()).toMatchObject({ state: "FAILED", failureCode: "NOT_CONNECTED" });

    await store.afterLink();
    expect(await store.view()).toMatchObject({ state: "SENDING" });
  });

  it("is still asked again, by the sweep, when the queue refuses the after-link job", async () => {
    const queue = { down: false };
    const store = await storeWith({ options: { queueDown: () => queue.down } });
    await store.archive();
    store.h.memory.tables.marketplaceIntegration.rows[0]!.enabled = false;
    await store.settle();
    expect(await store.view()).toMatchObject({ state: "FAILED", failureCode: "NOT_CONNECTED" });

    store.tick();
    const before = store.h.enqueued.length;
    queue.down = true;
    await store.h.connect("IFOOD");
    queue.down = false;
    // The harness lists what the queue refused too: the one job, never one more for each removal. It may not run.
    expect(store.h.enqueued.splice(before).map(({ name }) => name)).toEqual(["marketplace.after-link"]);
    expect(await store.afterLink()).toBe(0);
    expect(await store.view()).toMatchObject({ state: "SENDING", failureCode: null, failedAt: null });

    // An ask this old goes one pass a sweep: the product out, found empty, deleted.
    for (const minutes of [11, 11, 11]) {
      store.tick(minutes * 60_000);
      await store.h.engine.sweepOutbound();
      await store.settle();
    }
    expect(await store.view()).toMatchObject(deleted);
  });

  it("left to the sweep, a removal starts over and a return keeps what the removal had read", async () => {
    const queue = { down: false };
    const store = await storeWith({ options: { queueDown: () => queue.down } });
    await store.archive();
    const read = new Date("2026-01-01T00:00:00Z");
    const reconnect = async (action: string) => {
      Object.assign(store.record()!, { action, state: "FAILED", failureCode: "NOT_CONNECTED", emptySince: read });
      store.tick();
      queue.down = true;
      await store.h.connect("IFOOD");
      queue.down = false;
      return store.record();
    };
    expect(await reconnect("REMOVE")).toMatchObject({ state: "SENDING", emptySince: null, requestedAt: store.h.clock.at });
    expect(await reconnect("RESTORE")).toMatchObject({ state: "SENDING", emptySince: read, requestedAt: store.h.clock.at });
  });
});

describe("an id that is not this category's alone", () => {
  it("is never deleted while another of the store's categories has it", async () => {
    const store = await storeWith();
    stored(store.h, { name: "Lanches", hostCategoryId: "hc-2", externalId: "cat-1" });
    await store.archive();
    await store.settle();

    expect(store.calls).toEqual([MOVE]);
    expect(await store.view()).toMatchObject({ state: "DONE", keptCode: "SHARED" });
  });

  it("is asked only of a marketplace that can lose a category", async () => {
    const store = await storeWith();
    stored(store.h, { hostCategoryId: "hc-1", name: "Burgers", provider: "KEETA", externalId: "k-1" });

    expect((await store.archive()).marketplaces).toEqual([
      { provider: "IFOOD", outcome: "queued" },
      { provider: "KEETA", outcome: "unsupported" },
    ]);
  });

  it("is found by name by a new category of the store, once its removal ended, left it there, and the old one was purged", async () => {
    const store = await storeWith();
    store.onIfood.push({ id: "portal", categoryId: "cat-1", status: "UNAVAILABLE" });
    await store.archive();
    await store.settle();
    expect(await store.view()).toMatchObject({ state: "DONE", keptCode: "ITEMS_LEFT" });
    store.rows.splice(0, store.rows.length, ...store.rows.filter(({ hostCategoryId }) => hostCategoryId !== "hc-1"));

    store.host.push({ id: "hc-9", name: "Burgers" });
    Object.assign(store.sold["p-1"]!, { hostCategoryId: "hc-9", categoryName: "Burgers" });
    await publish(store.h);
    await store.settle();
    expect(store.rows.find(({ hostCategoryId }) => hostCategoryId === "hc-9")).toMatchObject({ externalId: "cat-1" });
    expect(store.held.map(({ name }) => name)).toEqual(["Burgers", "Outros"]);
  });

  it("is each store's own: two removals of the same id at once, and one refused leaves the other's alone", async () => {
    const store = await storeWith();
    Object.assign(store.sold, { "p-9": { ...BURGER, hostCategoryId: "hc-9" } });
    store.host.push({ id: "hc-9", name: "Burgers" });
    const other = await store.another({ clientId: "other-store", provider: "IFOOD", productId: "p-9" });
    store.hook.answer = on("DELETE", "merchant-other-store-IFOOD/categories/cat-1", 400);
    await store.archive();
    store.host.splice(0, store.host.length);
    Object.assign(store.sold["p-9"]!, { hostCategoryId: null, categoryName: "Outros" });
    await store.h.engine.removeCategory({ clientId: "other-store", hostCategoryId: "hc-9" });
    await store.settle();

    expect([store.calls, other.calls]).toEqual([[MOVE, DELETE], [MOVE, DELETE]]);
    expect([store.menu(), store.menu(other)]).toEqual([{ Outros: ["AVAILABLE"] }, { Burgers: [], Outros: ["AVAILABLE"] }]);
    expect(await store.h.engine.categoryRemovals(TENANT)).toEqual([expect.objectContaining(deleted)]);
    expect(await store.h.engine.categoryRemovals("other-store")).toEqual([expect.objectContaining({ hostCategoryId: "hc-9", state: "FAILED", removedAt: null })]);
  });

  it("is each connection's own: one removal ends while the other's fails, and a restore of one leaves the other", async () => {
    const ifood = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
    const store = await storeWith({ options: { adapters: [ifood, { ...ifood, provider: "KEETA" }] } });
    const other = await store.another({ clientId: TENANT, provider: "KEETA", productId: "p-1" });
    store.hook.answer = on("DELETE", "-KEETA/categories/cat-1", 400);
    await store.archive();
    await store.settle();

    expect([store.calls, other.calls]).toEqual([[MOVE, DELETE], [MOVE, DELETE]]);
    const ends = async () => Object.fromEntries((await store.h.engine.categoryRemovals(TENANT)).map(({ provider, action, state }) => [provider, `${action} ${state}`]));
    expect(await ends()).toEqual({ IFOOD: "REMOVE DONE", KEETA: "REMOVE FAILED" });

    store.tick();
    store.calls.length = 0;
    await store.h.engine.restoreCategory({ ...store.input, provider: "KEETA" });
    await store.settle();
    expect(other.calls.slice(2)).toEqual([]);
    expect(store.calls).toEqual([]);
    expect(await ends()).toEqual({ IFOOD: "REMOVE DONE", KEETA: "RESTORE DONE" });
  });
});

describe("two runs at once", () => {
  it("send each step once: one has the record, the other waits", async () => {
    const store = await emptyCategory();
    await store.archive();
    const job = removalJob(store);

    const ended = await Promise.allSettled([store.h.engine.runCategoryRemoval(job, FIRST), store.h.engine.runCategoryRemoval(job, FIRST)]);

    expect(ended.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(store.h.enqueued.filter(({ delayMs }) => delayMs === 3 * 60_000)).toHaveLength(1);
  });

  it("one that lost its hold to another writes no end over the other's work", async () => {
    const store = await emptyCategory();
    await store.archive();
    const payload = removalJob(store);
    const ends: unknown[] = [];
    store.hook.answer = async ({ url }) => {
      if (!url.endsWith("/items")) return null;
      store.hook.answer = null;
      store.tick(4 * 60_000);
      ends.push(await store.h.engine.runCategoryRemoval(payload, LAST));
      return { status: 200, body: "{}" };
    };
    ends.push(await store.h.engine.runCategoryRemoval(payload, LAST));
    expect(ends).toEqual([expect.objectContaining({ kind: "waiting" }), expect.objectContaining({ kind: "failed" })]);
    expect(await store.view()).toMatchObject({ state: "SENDING", failureCode: null });
    await store.settle();
    expect(await store.view()).toMatchObject({ state: "DONE", keptCode: null });
    expect(store.calls).toEqual([DELETE]);
  });

  /** A pass on a category due for its delete, with a step taken while its last reading, which says empty, is on its way. */
  async function whileLastRead(store: Store, act: (job: CategoryRemovalJobPayload) => unknown) {
    await store.archive();
    await store.foundEmpty();
    store.tick(4 * 60_000);
    const job = removalJob(store);
    const seen = { lists: 0 };
    store.hook.answer = async ({ url }) => {
      if (!url.endsWith("/cat-1/items") || ++seen.lists !== 2) return null;
      await act(job);
      return { status: 200, body: JSON.stringify(listOf("cat-1", [])) };
    };
    return store.h.engine.runCategoryRemoval(job, LAST);
  }
  const LOST = { kind: "owed", reason: "another run is working on this category's removal" };

  it("one that lost its hold during its last reading sends no delete over the product the other found there", async () => {
    const store = await storeWith();
    const publication = store.h.memory.tables.marketplaceCataloguePublication.rows[0]!;
    const ended = await whileLastRead(store, async (job) => {
      store.tick(4 * 60_000);
      // A publish from before the ask lands: the other run sees its item and sends it on its way.
      Object.assign(store.onIfood[0]!, { categoryId: "cat-1" });
      publication.sentItem = { categoryId: "cat-1", categoryName: "Burgers" };
      expect(await store.h.engine.runCategoryRemoval(job, LAST)).toMatchObject({ kind: "waiting" });
    });

    expect(ended).toEqual(LOST);
    expect(store.calls).toEqual([MOVE]);
    expect(store.menu()).toMatchObject({ Burgers: ["AVAILABLE"] });
    store.tick(11 * 60_000);
    await store.h.engine.sweepOutbound();
    await store.settle();
    expect(store.menu()).toEqual({ Outros: ["AVAILABLE"] });
  });

  it("one that lost its hold leaves the other's claim standing", async () => {
    const store = await storeWith();
    const others = new Date(store.h.clock.at.getTime() + 60 * 60_000);
    const ended = await whileLastRead(store, () => Object.assign(store.record()!, { claimedAt: others }));

    expect(ended).toEqual(LOST);
    expect(store.calls).toEqual([MOVE]);
    expect(store.record()).toMatchObject({ claimedAt: others });
  });
});

describe("the host's side", () => {
  it("without the model records nothing, sends nothing and publishes as before", async () => {
    const store = await storeWith({ options: { categoryRemoval: undefined } });

    expect(await store.archive()).toEqual({ marketplaces: [] });
    expect(await store.h.engine.restoreCategory(store.input)).toEqual({ marketplaces: [] });
    expect(await store.h.engine.categoryRemovals(TENANT)).toEqual([]);
    expect(await store.h.engine.runCategoryRemoval({ clientId: TENANT, provider: "IFOOD", removalId: "r", action: "REMOVE", requestedAt: new Date(0).toISOString() }, LAST)).toMatchObject({ kind: "skipped" });
    Object.assign(store.sold["p-1"]!, { hostCategoryId: "hc-1", categoryName: "Burgers", name: "Burger 2" });
    store.tick();
    await publish(store.h);
    expect(store.calls).toEqual(["item into cat-1"]);

    await store.h.connect("IFOOD");
    expect(await store.afterLink()).toBe(0);
  });

  it("runs a removal with the job it already has for the categories' names", async () => {
    const store = await emptyCategory();
    await store.archive();
    const context = { attempt: 1, maxAttempts: 3, logger: { info: () => undefined, warn: () => undefined } };

    await categories.handle(removalJob(store), { engine: store.h.engine } as never, context as never);

    expect(store.record()).toMatchObject({ emptySince: expect.any(Date) as Date });
  });
});
