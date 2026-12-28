import { describe, expect, it } from "vitest";

import type { CategoryRemovalJobPayload } from "../core/category-removal-port";
import { listOf, storeWith, type Store } from "./category-removal-fixture";
import { TENANT } from "./harness";

/** A category the store archives leaves iFood, and no product is lost on the way (FUT-7685). */

const MOVE = "item into cat-Outros";
const DELETE = "delete cat-1";
const WAIT = 3 * 60_000;
/** The queue run until the delete goes out: a pass left over from before may still wait its turn after it. */
const untilDeleted = (store: Store) => store.settle(() => store.calls.includes(DELETE));
const LIST = "/categories/cat-1/items";
const portalItem = (status: string) => ({ id: `portal-${status}`, categoryId: "cat-1", status });
const paused = (store: Store) => store.h.engine.withdraw({ clientId: TENANT, provider: "IFOOD", productId: "p-2" });

describe("a category that leaves the store's menu", () => {
  it("has its products moved first, and is deleted once it was empty for three minutes", async () => {
    const store = await storeWith({ products: ["p-1", "p-2"] });

    expect(await store.archive()).toEqual({ marketplaces: [{ provider: "IFOOD", outcome: "queued" }] });
    expect(store.calls).toEqual([]);
    await store.foundEmpty();
    const emptyAt = store.h.clock.at.getTime();
    expect(store.calls).toEqual([MOVE, MOVE]);
    expect(store.held.map(({ id }) => id)).toContain("cat-1");
    await untilDeleted(store);

    expect(store.calls).toEqual([MOVE, MOVE, DELETE]);
    expect(store.h.clock.at.getTime() - emptyAt).toBeGreaterThanOrEqual(WAIT);
    expect(store.menu()).toEqual({ Outros: ["AVAILABLE", "AVAILABLE"] });
    expect(store.rows.find(({ hostCategoryId }) => hostCategoryId === "hc-1")).toMatchObject({ externalId: null });
    expect(await store.view()).toMatchObject({ hostCategoryId: "hc-1", externalId: "cat-1", action: "REMOVE", state: "DONE", keptCode: null, failureCode: null });
  });

  it("is deleted at the merchant's own path, right after its list was read, and never has its status changed", async () => {
    const store = await storeWith();
    await store.archive();
    store.h.http.requests.length = 0;
    await store.settle();

    const sent = store.h.http.requests.map(({ method, url }) => `${method} ${url}`);
    const at = sent.findIndex((call) => call.startsWith("DELETE"));
    expect(sent.slice(at - 1, at + 1)).toEqual([
      "GET https://merchant-api.ifood.com.br/catalog/v2.0/merchants/merchant-IFOOD/categories/cat-1/items",
      "DELETE https://merchant-api.ifood.com.br/catalog/v2.0/merchants/merchant-IFOOD/categories/cat-1",
    ]);
    expect(sent.filter((call) => call.startsWith("PATCH") && call.includes("/categories/"))).toEqual([]);
  });

  it("has nothing but the claim renewed between the last reading and the delete", async () => {
    const store = await storeWith();
    await store.archive();
    await store.foundEmpty();
    const steps: string[] = [];
    store.hook.answer = ({ method, url }) => {
      if (url.endsWith("/cat-1/items") || method === "DELETE") steps.push(method);
      return null;
    };
    for (const [name, model] of Object.entries(store.h.memory.db)) {
      const methods = model as unknown as Record<string, (args: unknown) => Promise<unknown>>;
      for (const method of ["findFirst", "findMany", "updateMany"]) {
        const real = methods[method]?.bind(model);
        if (real) methods[method] = (args) => (steps.push(`${name}.${method}`), real(args));
      }
    }
    await store.settle();

    expect(steps.slice(steps.lastIndexOf("GET"), steps.indexOf("DELETE") + 1)).toEqual(["GET", "marketplaceCatalogueCategoryRemoval.updateMany", "DELETE"]);
  });

  it("stays as it was with a product the store paused, which is neither put on sale nor lost", async () => {
    const store = await storeWith({ products: ["p-1", "p-2"] });
    await paused(store);
    await store.settle();
    store.calls.length = 0;

    await store.archive();
    await store.settle();

    expect(store.calls).toEqual([MOVE]);
    expect(store.menu()).toEqual({ Burgers: ["UNAVAILABLE"], Outros: ["AVAILABLE"] });
    expect(await store.view()).toMatchObject({ state: "DONE", keptCode: "ITEMS_LEFT", removedAt: null });
  });

  it("never puts on sale a product paused on iFood's portal", async () => {
    const store = await storeWith();
    store.onIfood[0]!.status = "UNAVAILABLE";

    await store.archive();
    await store.settle();

    expect(store.calls).toEqual([]);
    expect(await store.view()).toMatchObject({ state: "DONE", keptCode: "ITEMS_LEFT" });
  });

  it("is left on sale while it holds an item made on iFood's portal, with the reason", async () => {
    const store = await storeWith();
    store.onIfood.push(portalItem("AVAILABLE"));

    await store.archive();
    await store.settle();

    expect(store.calls).toEqual([MOVE]);
    expect(store.menu()).toEqual({ Burgers: ["AVAILABLE"], Outros: ["AVAILABLE"] });
    expect(await store.view()).toMatchObject({ state: "DONE", keptCode: "ITEMS_ON_SALE" });
  });

  it("moves only what is on sale when live, paused and portal-made items are together", async () => {
    const store = await storeWith({ products: ["p-1", "p-2"] });
    await paused(store);
    await store.settle();
    store.onIfood.push(portalItem("AVAILABLE"), portalItem("UNAVAILABLE"));
    store.calls.length = 0;

    await store.archive();
    await store.settle();

    expect(store.calls).toEqual([MOVE]);
    expect(store.menu()).toEqual({ Burgers: ["UNAVAILABLE", "AVAILABLE", "UNAVAILABLE"], Outros: ["AVAILABLE"] });
  });

  // Seen by the pass that comes back after the wait, or only by its last reading, right before the delete.
  const readings: [string, (shop: Store, arrive: () => void) => void][] = [
    ["the second reading", (_shop, arrive) => arrive()],
    ["the last reading", (shop, arrive) => {
      const seen = { lists: 0 };
      shop.hook.answer = ({ url }) => {
        if (url.endsWith(LIST) && ++seen.lists === 2) arrive();
        return null;
      };
    }],
  ];

  it.each(readings.flatMap(([reading, on]) => [
    [reading, "on sale", "AVAILABLE", "ITEMS_ON_SALE", on] as const,
    [reading, "paused", "UNAVAILABLE", "ITEMS_LEFT", on] as const,
  ]))("is not deleted when %s finds a portal item that is %s", async (_reading, _what, status, keptCode, on) => {
    const shop = await storeWith();
    await shop.archive();
    await shop.foundEmpty();
    on(shop, () => shop.onIfood.push(portalItem(status)));
    await shop.settle();

    expect(shop.calls).toEqual([MOVE]);
    expect(shop.menu()).toEqual({ Burgers: [status], Outros: ["AVAILABLE"] });
    expect(await shop.view()).toMatchObject({ state: "DONE", keptCode, removedAt: null });
    expect(shop.record()).toMatchObject({ emptySince: null });
  });

  it.each(readings)("waits all over again when %s finds a product of the store, which is moved", async (_reading, on) => {
    const shop = await storeWith();
    await shop.archive();
    await shop.foundEmpty();
    const emptyAt = shop.h.clock.at.getTime();
    on(shop, () => {
      shop.onIfood[0]!.categoryId = "cat-1";
      shop.h.memory.tables.marketplaceCataloguePublication.rows[0]!.sentItem = { categoryId: "cat-1", categoryName: "Burgers" };
    });
    await shop.settle(() => shop.record()?.emptySince === null);
    expect(shop.h.clock.at.getTime()).toBe(emptyAt + WAIT);
    expect(shop.calls).toEqual([MOVE]);

    await shop.foundEmpty();
    expect(shop.calls).toEqual([MOVE, MOVE]);
    const again = shop.h.clock.at.getTime();
    await untilDeleted(shop);
    expect(shop.calls).toEqual([MOVE, MOVE, DELETE]);
    expect(shop.h.clock.at.getTime() - again).toBeGreaterThanOrEqual(WAIT);
    expect(shop.menu()).toEqual({ Outros: ["AVAILABLE"] });
  });

  it("is not deleted by a pass that comes too soon, however empty the list", async () => {
    const store = await storeWith();
    await store.archive();
    const [job] = store.h.enqueued.slice(-1);
    await store.foundEmpty();

    const early = await store.h.engine.runCategoryRemoval(job?.payload as unknown as CategoryRemovalJobPayload, { attempt: 1, maxAttempts: 3 });

    expect(early).toMatchObject({ kind: "waiting" });
    expect(store.calls).not.toContain(DELETE);
  });

  it("is not deleted on an emptiness read before a restore, when it is removed again", async () => {
    const store = await storeWith({ products: [] });
    store.rows.push({ id: "row-1", clientId: TENANT, provider: "IFOOD", name: "Burgers", hostCategoryId: "hc-1", externalId: "cat-1" });
    await store.archive();
    await store.foundEmpty();
    store.tick(WAIT);
    await store.h.engine.restoreCategory(store.input);
    store.tick();
    await store.h.engine.removeCategory(store.input);
    const askedAt = store.h.clock.at.getTime();
    await untilDeleted(store);

    expect(store.calls).toEqual([DELETE]);
    expect(store.h.clock.at.getTime() - askedAt).toBeGreaterThanOrEqual(WAIT);
  });
});

const json = (status: number, body: unknown) => ({ status, body: JSON.stringify(body) });

describe("an item list that cannot be trusted", () => {
  /** iFood's answer for an empty category, as measured: each doubt below differs from it in one thing. */
  const EMPTY = listOf("cat-1", []);
  const UNREADABLE = { state: "FAILED", failureCode: "ITEMS_UNREADABLE" };
  const doubts: [string, () => ReturnType<typeof json>, { state: string; failureCode?: string }][] = [
    ["a 500", () => json(500, {}), { state: "SENDING" }],
    ["a timeout", () => { throw new Error("timeout"); }, { state: "SENDING" }],
    ["no list in it", () => json(200, { categoryId: "cat-1" }), UNREADABLE],
    ["an item of an unknown status", () => json(200, { ...EMPTY, items: [{ id: "x", status: "PAUSED" }] }), UNREADABLE],
    ["items that are no list", () => json(200, { ...EMPTY, items: {} }), UNREADABLE],
    ["a 206", () => json(206, EMPTY), UNREADABLE],
    ["a 202", () => json(202, EMPTY), UNREADABLE],
    ["a next page", () => json(200, { ...EMPTY, nextPage: "2" }), UNREADABLE],
    ["a total", () => json(200, { ...EMPTY, total: 3 }), UNREADABLE],
    ["another category's list", () => json(200, { ...EMPTY, categoryId: "cat-OTHER" }), UNREADABLE],
    ["a product with no item", () => json(200, { ...EMPTY, products: [{ id: "product-x" }] }), UNREADABLE],
    ["an option group with no item", () => json(200, { ...EMPTY, optionGroups: [{ id: "group-x" }] }), UNREADABLE],
    ["an option with no item", () => json(200, { ...EMPTY, options: [{ id: "option-x" }] }), UNREADABLE],
    ["one key less", () => json(200, { ...EMPTY, options: undefined }), UNREADABLE],
    ["a 404 for a category iFood still lists", () => json(404, {}), UNREADABLE],
  ];

  it.each(doubts)("takes nothing away on %s, before the move or once it was found empty", async (_name, answer, ended) => {
    const unread: Store["hook"]["answer"] = (request) => (request.url.endsWith(LIST) ? answer() : null);
    const first = await storeWith();
    first.hook.answer = unread;
    await first.archive();
    await first.settle();
    expect(first.calls).toEqual([]);
    expect(await first.view()).toMatchObject(ended);

    const second = await storeWith();
    await second.archive();
    await second.foundEmpty();
    second.hook.answer = unread;
    await second.settle();
    expect(second.calls).toEqual([MOVE]);
    expect(await second.view()).toMatchObject(ended);

    // Unreadable too for a restore: the id is not trusted, and no second category is made.
    await second.restore();
    await second.settle();
    expect(second.calls).toEqual([MOVE]);
    expect(second.held.map(({ name }) => name)).toEqual(["Burgers", "Outros"]);
    expect(await second.view()).toMatchObject({ ...ended, action: "RESTORE" });

    second.hook.answer = null;
    second.tick(11 * 60_000);
    await (ended.state === "FAILED" ? second.h.engine.restoreCategory(second.input) : second.h.engine.sweepOutbound());
    await second.settle();
    expect(second.menu()).toEqual({ Burgers: ["AVAILABLE"], Outros: [] });
  });

  // The category list agrees that the id is gone, so there is nothing to delete; the products are still sent to their new category.
  it("ends on a 404 for a category iFood no longer has, with the products moved and no delete sent", async () => {
    const store = await storeWith();
    store.held.splice(0, 1);

    await store.archive();
    await store.settle();

    expect(store.calls).toEqual(["item into cat-Outros-new"]);
    expect(store.menu()).toEqual({ Outros: ["AVAILABLE"] });
    expect(await store.view()).toMatchObject({ state: "DONE", keptCode: null, removedAt: expect.any(Date) as Date });
  });
});

describe("a category restored", () => {
  const stages: [string, (shop: Store) => Promise<unknown>, string[]][] = [
    ["before the first pass", async () => undefined, []],
    ["after the move", (shop) => shop.settle(() => shop.calls.length > 0), [MOVE, "item into cat-1"]],
    ["once it was found empty", (shop) => shop.foundEmpty(), [MOVE, "item into cat-1"]],
  ];

  it.each(stages)("%s keeps its marketplace category, on sale with its product", async (_name, reach, calls) => {
    const shop = await storeWith();
    await shop.archive();
    await reach(shop);
    shop.tick();

    await shop.restore();
    await shop.settle();

    expect(shop.calls).toEqual(calls);
    expect(shop.menu()).toMatchObject({ Burgers: ["AVAILABLE"] });
    expect(await shop.view()).toMatchObject({ action: "RESTORE", state: "DONE" });
    expect(shop.record()?.emptySince ?? null).toBeNull();
  });

  it("after the delete is created again, with its product", async () => {
    const store = await storeWith();
    await store.archive();
    await store.settle();
    store.tick();

    await store.restore();
    await store.settle();

    expect(store.menu()).toEqual({ Outros: [], Burgers: ["AVAILABLE"] });
    expect(store.rows.find(({ hostCategoryId }) => hostCategoryId === "hc-1")?.externalId).toBe("cat-Burgers-new");
  });

  it("in the host's menu alone is not removed, though nobody asked for the restore", async () => {
    const store = await storeWith();
    await store.archive();
    store.host.push({ id: "hc-1", name: "Burgers" });
    for (const item of Object.values(store.sold)) Object.assign(item, { hostCategoryId: "hc-1", categoryName: "Burgers" });
    await store.settle();

    expect(store.calls).toEqual([]);
    expect(await store.view()).toMatchObject({ action: "RESTORE", state: "DONE" });
  });
});
