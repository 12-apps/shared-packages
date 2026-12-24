import { describe, expect, it } from "vitest";

import type { CategoryRemovalJobPayload } from "../core/category-removal-port";
import { categories } from "../server/jobs-categories";
import { storeWith, type Store } from "./category-removal-fixture";
import { FIRST, LAST, asks, latest, publish, stored } from "./category-sync-fixture";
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
  const store = await storeWith({ products: [] });
  stored(store.h, { name: "Burgers", hostCategoryId: "hc-1", externalId: "cat-1" });
  return store;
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
    const store = await storeWith();
    store.hook.answer = on(method, "/categories/cat-1", 400);
    await store.archive();
    await store.settle();
    expect(await store.view()).toMatchObject({ state: "FAILED", failureCode: "REFUSED", failureDetail: expect.stringContaining("not now") as string });
    expect(store.held.map(({ id }) => id)).toContain("cat-1");

    store.hook.answer = null;
    store.tick();
    await store.h.engine.removeCategory(store.input);
    await store.settle();
    expect(store.calls.filter((sent) => sent === call)).toHaveLength(2);
    expect(await store.view()).toMatchObject({ ...deleted, failureCode: null });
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

  it("is each store's and each connection's own", async () => {
    const store = await storeWith();
    const other = { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" };
    stored(store.h, { ...other, clientId: "other-store" });
    stored(store.h, { ...other, provider: "KEETA", externalId: "k-1" });
    stored(store.h, { ...other, hostCategoryId: "hc-2", clientId: "other-store" });

    expect((await store.archive()).marketplaces).toEqual([
      { provider: "IFOOD", outcome: "queued" },
      { provider: "KEETA", outcome: "unsupported" },
    ]);
    await store.settle();

    expect(await store.view()).toMatchObject(deleted);
    expect(store.rows.filter(({ clientId, provider }) => clientId !== TENANT || provider === "KEETA").every(({ externalId }) => externalId !== null)).toBe(true);
    expect(await store.h.engine.categoryRemovals("other-store")).toEqual([]);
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
