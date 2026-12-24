import { describe, expect, it } from "vitest";

import type { CategoryRemovalJobPayload } from "../core/category-removal-port";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { categories } from "../server/jobs-categories";
import { storeWith, type Store } from "./category-removal-fixture";
import { BURGER, FIRST, LAST, asks, latest, publish, stored } from "./category-sync-fixture";
import { TENANT } from "./harness";

/** The removal's odd moments (FUT-7685): purges, publishes on their way, refusals, sweeps, shared ids and two runs at once. */

const HIDE = "UNAVAILABLE cat-1";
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
const on = (method: string, end: string, status: number): Store["hook"]["answer"] => (request) =>
  request.method === method && request.url.endsWith(end) ? { status, body: JSON.stringify({ message: "not now" }) } : null;

describe("a purge", () => {
  it("before the removal ran takes the engine's row with it, and the category still leaves", async () => {
    const store = await storeWith();
    await store.archive();
    store.rows.splice(0, store.rows.length);
    await store.settle();

    expect(store.calls).toEqual([MOVE, HIDE, DELETE]);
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

  it("loses nothing when it lands after the hide: the product is moved before the delete", async () => {
    const store = await storeWith();
    await store.archive();
    await store.settle(isSent(store, HIDE));
    // A publish that already had the id, landing late: iFood has the product back in the hidden category.
    store.onIfood[0]!.categoryId = "cat-1";
    store.h.memory.tables.marketplaceCataloguePublication.rows[0]!.sentItem = { categoryId: "cat-1", categoryName: "Burgers" };
    await store.settle();

    expect(store.calls).toEqual([MOVE, HIDE, MOVE, DELETE]);
    expect(store.menu()).toEqual({ Outros: ["AVAILABLE"] });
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

  it("is sent again when it lands in the hidden category, whose delete iFood refuses", async () => {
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
  it.each([
    ["hide", "PATCH", HIDE],
    ["delete", "DELETE", DELETE],
  ])("a refused %s is shown in iFood's words, and done when asked again", async (_name, method, call) => {
    const shop = await storeWith();
    shop.hook.answer = on(method, "/categories/cat-1", 400);
    await shop.archive();
    await shop.settle();
    expect(await shop.view()).toMatchObject({ state: "FAILED", failureCode: "REFUSED", failureDetail: expect.stringContaining("not now") as string });
    expect(shop.held.map(({ id }) => id)).toContain("cat-1");

    shop.hook.answer = null;
    shop.tick();
    await shop.h.engine.removeCategory(shop.input);
    await shop.settle();
    expect(shop.calls.filter((sent) => sent === call)).toHaveLength(2);
    expect(await shop.view()).toMatchObject({ ...deleted, failureCode: null });
  });

  it("shows on a restore a category whose hide was never answered", async () => {
    const store = await storeWith();
    store.hook.answer = (request) => {
      if (request.method === "PATCH" && request.url.endsWith("/categories/cat-1")) throw new Error("timeout");
      return null;
    };
    await store.archive();
    await store.settle();
    store.hook.answer = null;
    store.tick();
    await store.restore();
    await store.settle();

    expect(store.calls.slice(-2)).toEqual(["AVAILABLE cat-1", "item into cat-1"]);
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
    await store.settle();
    expect(await store.view()).toMatchObject(deleted);
  });
});

describe("an id that is not this category's alone", () => {
  it("is never hidden or deleted while another of the store's categories has it", async () => {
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

  it("is each store's own: two removals of the same id at once, and one refused leaves the other's alone", async () => {
    const store = await storeWith();
    Object.assign(store.sold, { "p-9": { ...BURGER, hostCategoryId: "hc-9" } });
    store.host.push({ id: "hc-9", name: "Burgers" });
    const other = await store.another({ clientId: "other-store", provider: "IFOOD", productId: "p-9" });
    store.hook.answer = on("DELETE", "merchant-other-store-IFOOD/catalogs/cg-default/categories/cat-1", 400);
    await store.archive();
    store.host.splice(0, store.host.length);
    Object.assign(store.sold["p-9"]!, { hostCategoryId: null, categoryName: "Outros" });
    await store.h.engine.removeCategory({ clientId: "other-store", hostCategoryId: "hc-9" });
    await store.settle();

    expect([store.calls, other.calls]).toEqual([[MOVE, HIDE, DELETE], [MOVE, HIDE, DELETE]]);
    expect([store.menu(), store.menu(other)]).toEqual([{ Outros: ["AVAILABLE"] }, { Burgers: [], Outros: ["AVAILABLE"] }]);
    expect(await store.h.engine.categoryRemovals(TENANT)).toEqual([expect.objectContaining(deleted)]);
    expect(await store.h.engine.categoryRemovals("other-store")).toEqual([expect.objectContaining({ hostCategoryId: "hc-9", state: "FAILED", removedAt: null })]);
  });

  it("is each connection's own: one removal ends while the other's fails, and a restore of one leaves the other", async () => {
    const ifood = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
    const store = await storeWith({ options: { adapters: [ifood, { ...ifood, provider: "KEETA" }] } });
    const other = await store.another({ clientId: TENANT, provider: "KEETA", productId: "p-1" });
    store.hook.answer = on("DELETE", "-KEETA/catalogs/cg-default/categories/cat-1", 400);
    await store.archive();
    await store.settle();

    expect([store.calls, other.calls]).toEqual([[MOVE, HIDE, DELETE], [MOVE, HIDE, DELETE]]);
    const ends = async () => Object.fromEntries((await store.h.engine.categoryRemovals(TENANT)).map(({ provider, action, state }) => [provider, `${action} ${state}`]));
    expect(await ends()).toEqual({ IFOOD: "REMOVE DONE", KEETA: "REMOVE FAILED" });

    store.tick();
    store.calls.length = 0;
    await store.h.engine.restoreCategory({ ...store.input, provider: "KEETA" });
    await store.settle();
    expect(other.calls.slice(3)).toEqual(["AVAILABLE cat-1"]);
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
    expect(store.calls).toEqual([HIDE]);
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
    expect(store.calls).toEqual([HIDE, DELETE]);
  });

  it("one whose refused hide comes late does not wipe the hide of the other, which a restore undoes", async () => {
    const store = await emptyCategory();
    await store.archive();
    const payload = removalJob(store);
    store.hook.answer = async ({ method }) => {
      if (method !== "PATCH") return null;
      store.hook.answer = null;
      store.tick(4 * 60_000);
      await store.h.engine.runCategoryRemoval(payload, LAST);
      return { status: 400, body: "{}" };
    };
    await store.h.engine.runCategoryRemoval(payload, LAST);
    store.tick();
    await store.restore();
    await store.settle();
    expect(store.held).toEqual([expect.objectContaining({ id: "cat-1", status: "AVAILABLE" })]);
  });

  it("a restore asked while the hide is on its way shows the category again", async () => {
    const store = await emptyCategory();
    const once = { asked: false };
    store.hook.answer = async (request) => {
      if (once.asked || request.method !== "PATCH") return null;
      once.asked = true;
      store.tick();
      await store.restore();
      return null;
    };
    await store.archive();
    await store.settle();

    expect(store.calls).toEqual([HIDE, "AVAILABLE cat-1"]);
    expect(await store.view()).toMatchObject({ action: "RESTORE", state: "DONE", hiddenAt: null });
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
  });

  it("runs a removal with the job it already has for the categories' names", async () => {
    const store = await emptyCategory();
    await store.archive();
    const context = { attempt: 1, maxAttempts: 3, logger: { info: () => undefined, warn: () => undefined } };

    await categories.handle(removalJob(store), { engine: store.h.engine } as never, context as never);

    expect(store.calls).toEqual([HIDE]);
  });
});
