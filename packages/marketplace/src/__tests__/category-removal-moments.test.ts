import { describe, expect, it } from "vitest";

import type { CategoryRemovalJobPayload } from "../core/category-removal-port";
import { storeWith, type Store } from "./category-removal-fixture";
import { BURGER, LAST, asks, latest, publish, stored } from "./category-sync-fixture";
import { TENANT } from "./harness";

/** How each pass of a removal ends, and what may happen between two of its steps (FUT-7685). */

const LIST = "/categories/cat-1/items";
const MOVE = "item into cat-Outros";
const portal = (status: string) => ({ id: `portal-${status}`, categoryId: "cat-1", status });
const said = (status: number) => ({ status, body: "{}" });
const run = (shop: Store, change = {}) => shop.h.engine.runCategoryRemoval({ ...latest(asks(shop.h)), ...change } as CategoryRemovalJobPayload, LAST);
const archived = async () => {
  const shop = await storeWith();
  await shop.archive();
  return shop;
};
const empty = async () => {
  const shop = await storeWith({ products: [] });
  stored(shop.h, { name: "Burgers", hostCategoryId: "hc-1", externalId: "cat-1" });
  return shop;
};
const BACK = { hostCategoryId: "hc-1", categoryName: "Burgers" };
const askPublish = (shop: Store) => shop.h.engine.publish({ clientId: TENANT, provider: "IFOOD", productId: "p-1" });
const publication = (shop: Store) => shop.h.memory.tables.marketplaceCataloguePublication.rows[0]!;
const hidden = async (shop: Store) => {
  await shop.settle(() => shop.calls.includes("UNAVAILABLE cat-1"));
  shop.tick(4 * 60_000);
};
/** `act` runs once, right before iFood answers a call whose path ends so. */
const onceOn = (shop: Store, end: string, act: () => unknown) => {
  shop.hook.answer = async ({ url }) => {
    if (!url.endsWith(end)) return null;
    shop.hook.answer = null;
    await act();
    return null;
  };
};
/** `act` runs once, right before the engine's next `method` on a table. */
const before = (table: object, method: string, act: () => unknown) => {
  const methods = table as Record<string, (args: unknown) => Promise<unknown>>;
  const real = methods[method]!;
  methods[method] = async (args) => {
    methods[method] = real;
    await act();
    return real.call(table, args);
  };
};

describe("a pass", () => {
  const ends: [string, object, number, (shop: Store) => unknown][] = [
    ["shared", { kind: "done", ended: "SHARED" }, 1, (shop) => stored(shop.h, { name: "Lanches", hostCategoryId: "hc-2", externalId: "cat-1" })],
    ["on sale", { kind: "done", ended: "ITEMS_ON_SALE" }, 1, (shop) => shop.onIfood.push(portal("AVAILABLE"))],
    ["not empty", { kind: "done", ended: "ITEMS_LEFT" }, 1, (shop) => (shop.onIfood.push(portal("UNAVAILABLE")), hidden(shop))],
    ["empty", { kind: "done", ended: "REMOVED" }, 1, hidden],
    ["refused", { kind: "failed", code: "REFUSED" }, 1, (shop) => (shop.hook.answer = ({ method }) => (method === "PATCH" ? said(400) : null))],
    ["of a connection that does not open", { kind: "failed", code: "CREDENTIALS" }, 1, (shop) => (shop.h.memory.tables.marketplaceIntegration.rows[0]!.credentials = "x")],
    ["in the menu again", { kind: "skipped", reason: "the category is in the store's menu again" }, 1, (shop) => shop.host.push({ id: "hc-1", name: "Burgers" })],
    ["unanswered", { kind: "owed", reason: "timeout" }, 0, (shop) => onceOn(shop, LIST, () => { throw new Error("timeout"); })],
    ["listed to a token iFood refuses", { kind: "owed", reason: "iFood refused the token" }, 0, (shop) => (shop.hook.answer = ({ url }) => (url.endsWith(LIST) ? said(401) : null))],
    ["whose delete gets no token", { kind: "owed", reason: "iFood refused the token" }, 0, async (shop) => (await hidden(shop), (shop.hook.answer = ({ method }) => (method === "DELETE" ? said(401) : null)))],
    ["to delete, and the catalogue unread", { kind: "owed", reason: expect.stringContaining("500") as string }, 0, async (shop) => (await hidden(shop), (shop.hook.answer = ({ url }) => (url.endsWith("/catalogs") ? said(500) : null)))],
    ["gone, on a 500", { kind: "owed", reason: expect.stringContaining("500") as string }, 0, (shop) => (shop.held.pop(), (shop.hook.answer = ({ url }) => (url.endsWith(LIST) ? said(500) : null)))],
    ["gone, and the catalogue unread", { kind: "owed", reason: expect.stringContaining("500") as string }, 0, (shop) => (shop.held.pop(), (shop.hook.answer = ({ url }) => (url.endsWith("/catalogs") ? said(500) : null)))],
  ];

  it.each(ends)("on a category %s says how it ended, and the store hears of each end", async (_name, outcome, heard, given) => {
    const shop = await empty();
    await shop.archive();
    await given(shop);
    shop.h.published.length = 0;
    expect(await run(shop)).toEqual(outcome);
    expect(shop.h.published).toHaveLength(heard);
  });

  it("waits a minute for the products it sent, and one of another ask does nothing", async () => {
    const store = await archived();
    const { length } = store.h.http.requests;
    for (const other of [{ clientId: "other" }, { action: "RESTORE" }, { requestedAt: new Date(0).toISOString() }]) expect(await run(store, other)).toMatchObject({ kind: "skipped" });
    expect(store.h.http.requests).toHaveLength(length);
    expect(await run(store)).toEqual({ kind: "waiting", reason: "products are on their way out of the category" });
    expect(store.h.enqueued.at(-1)?.delayMs).toBe(60_000);
    await store.settle();
    expect(await run(store)).toMatchObject({ kind: "skipped" });
    store.tick();
    expect(await store.restore()).toEqual({ marketplaces: [{ provider: "IFOOD", outcome: "queued" }] });
    expect(await run(store)).toEqual({ kind: "done", ended: "RESTORED" });
  });

  it("shows the whole record of a refused hide, which a restore has nothing to undo of", async () => {
    const store = await empty();
    store.hook.answer = ({ method }) => (method === "PATCH" ? said(400) : null);
    await store.archive();
    await store.settle();
    const at = store.h.clock.at;
    expect(await store.view()).toEqual({ provider: "IFOOD", hostCategoryId: "hc-1", externalId: "cat-1", name: "Burgers", action: "REMOVE", state: "FAILED", keptCode: null, failureCode: "REFUSED", failureDetail: expect.any(String) as string, requestedAt: at, failedAt: at, hiddenAt: null, removedAt: null });
    store.tick();
    await store.restore();
    await store.settle();
    expect(store.calls).toEqual(["UNAVAILABLE cat-1"]);
  });
});

describe("a product of the category", () => {
  const failed = { status: "FAILED", failedAction: "PUBLISH", failureReason: "no photo" };
  const cases: [string, object, string[], (shop: Store) => unknown][] = [
    ["whose new category has the same id stays, and so does the category", { keptCode: "SHARED" }, [], (shop) => (stored(shop.h, { name: "Lanches", hostCategoryId: "hc-2", externalId: "cat-1" }), Object.assign(shop.sold["p-1"]!, { hostCategoryId: "hc-2", categoryName: "Lanches" }))],
    ["the host has not moved yet keeps the category", { state: "SENDING", keptCode: null }, [], (shop) => Object.assign(shop.sold["p-1"]!, BACK)],
    ["iFood goes on listing after the move keeps the category", { keptCode: "ITEMS_ON_SALE" }, [MOVE], (shop) => (shop.hook.answer = ({ url }) => (url.endsWith(LIST) ? { status: 200, body: JSON.stringify({ items: [portal("AVAILABLE"), { ...portal("AVAILABLE"), id: shop.onIfood[0]!.id }] }) } : null))],
    ["with a publish on its way is waited for", { keptCode: null, state: "DONE" }, [MOVE], (shop) => (shop.tick(), askPublish(shop))],
    ["that failed before the ask is moved", { keptCode: null, state: "DONE" }, [MOVE], (shop) => Object.assign(publication(shop), failed)],
    ["that iFood refuses to move keeps the category, with why", { state: "FAILED", failureCode: "ITEMS_NOT_MOVED", failureDetail: "no photo" }, [], (shop) => Object.assign(publication(shop), failed, { requestedAt: new Date(shop.h.clock.at.getTime() + 1) })],
    ["that failed and is not on iFood holds nothing", { keptCode: null, state: "DONE" }, [], (shop) => (shop.onIfood.pop(), Object.assign(publication(shop), failed, { requestedAt: new Date(shop.h.clock.at.getTime() + 1) }))],
    ["paused on the portal in its new category is not put on sale by a restore", { action: "RESTORE", state: "DONE", hiddenAt: null }, [MOVE], async (shop) => (await hidden(shop), (shop.onIfood[0]!.status = "UNAVAILABLE"), shop.restore())],
    ["that lands in it while it is deleted is sent again", { keptCode: null, state: "DONE" }, [MOVE, MOVE], async (shop) => (await hidden(shop), onceOn(shop, "/categories/cat-1", () => ((shop.onIfood[0]!.categoryId = "cat-1"), (publication(shop).sentItem = { categoryId: "cat-1", categoryName: "Burgers" }))))],
    ["published when it was left hidden, and is in the menu again, has it shown", { action: "RESTORE", state: "DONE", hiddenAt: null }, [MOVE, "item into cat-1"], async (shop) => (shop.onIfood.push(portal("UNAVAILABLE")), await shop.settle(), shop.host.push({ id: "hc-1", name: "Burgers" }), Object.assign(shop.sold["p-1"]!, BACK), shop.tick(), askPublish(shop))],
  ];

  it.each(cases)("%s", async (_name, ended, items, given) => {
    const shop = await archived();
    await given(shop);
    await shop.settle();
    expect(await shop.view()).toMatchObject(ended);
    expect(shop.calls.filter((call) => call.startsWith("item"))).toEqual(items);
  });

  it("on its way to its new category when the restore is asked is brought back", async () => {
    const store = await archived();
    await hidden(store);
    await askPublish(store);
    const passes: unknown[] = [];
    onceOn(store, "/items", async () => (store.tick(), await store.restore(), passes.push(await run(store))));
    await store.settle();
    expect(passes).toEqual([expect.objectContaining({ kind: "waiting" })]);
    expect(store.menu()).toEqual({ Burgers: ["AVAILABLE"], Outros: [] });
  });

  it("published into a new category of the same name does not take the id of the one that leaves", async () => {
    const store = await storeWith({ products: ["p-1", "p-2"] });
    await store.archive();
    store.rows.splice(0, store.rows.length);
    store.host.push({ id: "hc-2", name: "Burgers" });
    store.sold["p-2"] = { ...BURGER, hostCategoryId: "hc-2" };
    store.tick();
    await publish(store.h, "p-2");
    expect(store.calls).toEqual(["item into cat-Burgers"]);
  });
});

describe("a newer ask", () => {
  const publishes = (shop: Store) => shop.h.enqueued.filter(({ name }) => name === "marketplace.catalogue").length;

  it.each<[string, (shop: Store) => unknown]>([
    ["a restore asked while iFood lists the items", (shop) => onceOn(shop, LIST, () => (shop.tick(), shop.restore()))],
    ["a change of the product since it was read", (shop) => before(shop.h.memory.db.marketplaceCataloguePublication!, "updateMany", () => Object.assign(publication(shop), { status: "WITHDRAWING" }))],
  ])("sends no product on its way after %s", async (_name, given) => {
    const shop = await archived();
    given(shop);
    const asked = publishes(shop);
    await run(shop);
    expect(publishes(shop)).toBe(asked);
  });

  it.each([
    ["showing the category", "marketplaceIntegration", "findMany", ["UNAVAILABLE cat-1"]],
    ["bringing its products back", "marketplaceCataloguePublication", "findMany", ["UNAVAILABLE cat-1", "AVAILABLE cat-1"]],
  ] as const)("stops an older restore before %s", async (_name, table, method, calls) => {
    const shop = await archived();
    await hidden(shop);
    await shop.restore();
    const [asked, job] = [publishes(shop), latest(asks(shop.h))];
    before(shop.h.memory.db[table]!, method, () => (shop.tick(), shop.archive()));
    expect(await shop.h.engine.runCategoryRemoval(job as CategoryRemovalJobPayload, LAST)).toMatchObject({ kind: "skipped" });
    expect(shop.calls.slice(1)).toEqual(calls);
    expect(publishes(shop)).toBe(asked);
  });

  it("asked twice at once is one ask, for a removal and for a restore", async () => {
    const store = await storeWith();
    store.leave();
    for (const ask of [store.h.engine.removeCategory, store.h.engine.restoreCategory]) {
      store.h.published.length = 0;
      store.tick();
      const queued = { marketplaces: [{ provider: "IFOOD", outcome: "queued" }] };
      expect(await Promise.all([ask(store.input), ask(store.input)])).toEqual([queued, queued]);
      expect(store.h.published).toEqual([TENANT]);
    }
  });

  it("that cannot be written is an error for the host", async () => {
    const store = await storeWith();
    before(store.h.memory.db.marketplaceCatalogueCategoryRemoval!, "create", () => Promise.reject(new Error("database down")));
    await expect(store.archive()).rejects.toThrow("database down");
  });
});
