import { describe, expect, it } from "vitest";

import type { CategoryRemovalJobPayload } from "../core/category-removal-port";
import { storeWith, type Store } from "./category-removal-fixture";
import { TENANT } from "./harness";

/** A category the store archives leaves iFood, and no product is lost on the way (FUT-7685). */

const REMOVED = ["UNAVAILABLE cat-1", "delete cat-1"];
const portalItem = (status: string) => ({ id: `portal-${status}`, categoryId: "cat-1", status });
const paused = (store: Store) => store.h.engine.withdraw({ clientId: TENANT, provider: "IFOOD", productId: "p-2" });

/** Hidden while its product was paused, then the product is put on sale on the portal, and iFood refuses every publish. */
async function hiddenWithStuckProduct(): Promise<Store> {
  const shop = await storeWith();
  shop.onIfood[0]!.status = "UNAVAILABLE";
  await shop.archive();
  await shop.settle(() => shop.calls.includes("UNAVAILABLE cat-1"));
  shop.onIfood[0]!.status = "AVAILABLE";
  shop.hook.answer = ({ method }) => (method === "PUT" ? { status: 400, body: "{}" } : null);
  return shop;
}

describe("a category that leaves the store's menu", () => {
  it("has its products moved first, is hidden next, and is deleted on a later pass", async () => {
    const store = await storeWith({ products: ["p-1", "p-2"] });

    expect(await store.archive()).toEqual({ marketplaces: [{ provider: "IFOOD", outcome: "queued" }] });
    expect(store.calls).toEqual([]);
    await store.settle(() => store.calls.includes("UNAVAILABLE cat-1"));
    const hiddenAt = store.h.clock.at.getTime();
    expect(store.held.map(({ id }) => id)).toContain("cat-1");
    await store.settle();

    expect(store.calls.filter((call) => !call.startsWith("item"))).toEqual(REMOVED);
    expect(store.calls.slice(0, 2).every((call) => call.startsWith("item into cat-Outros"))).toBe(true);
    expect(store.h.clock.at.getTime() - hiddenAt).toBeGreaterThanOrEqual(3 * 60_000);
    expect(store.menu()).toEqual({ Outros: ["AVAILABLE", "AVAILABLE"] });
    expect(store.rows.find(({ hostCategoryId }) => hostCategoryId === "hc-1")).toMatchObject({ externalId: null });
    expect(await store.view()).toMatchObject({ hostCategoryId: "hc-1", externalId: "cat-1", action: "REMOVE", state: "DONE", keptCode: null, failureCode: null });
  });

  it("stays hidden with a product the store paused, which is neither put on sale nor lost", async () => {
    const store = await storeWith({ products: ["p-1", "p-2"] });
    await paused(store);
    await store.settle();
    store.calls.length = 0;

    await store.archive();
    await store.settle();

    expect(store.calls).toEqual(["item into cat-Outros", "UNAVAILABLE cat-1"]);
    expect(store.menu()).toEqual({ Burgers: ["UNAVAILABLE"], Outros: ["AVAILABLE"] });
    expect(await store.view()).toMatchObject({ state: "DONE", keptCode: "ITEMS_LEFT", removedAt: null });
  });

  it("never puts on sale a product paused on iFood's portal", async () => {
    const store = await storeWith();
    store.onIfood[0]!.status = "UNAVAILABLE";

    await store.archive();
    await store.settle();

    expect(store.calls).toEqual(["UNAVAILABLE cat-1"]);
    expect(await store.view()).toMatchObject({ state: "DONE", keptCode: "ITEMS_LEFT" });
  });

  it("is left on sale while it holds an item made on iFood's portal, with the reason", async () => {
    const store = await storeWith();
    store.onIfood.push(portalItem("AVAILABLE"));

    await store.archive();
    await store.settle();

    expect(store.calls).toEqual(["item into cat-Outros"]);
    expect(store.menu()).toEqual({ Burgers: ["AVAILABLE"], Outros: ["AVAILABLE"] });
    expect(await store.view()).toMatchObject({ state: "DONE", keptCode: "ITEMS_ON_SALE", hiddenAt: null });
  });

  it("moves only what is on sale when live, paused and portal-made items are together", async () => {
    const store = await storeWith({ products: ["p-1", "p-2"] });
    await paused(store);
    await store.settle();
    store.onIfood.push(portalItem("AVAILABLE"), portalItem("UNAVAILABLE"));
    store.calls.length = 0;

    await store.archive();
    await store.settle();

    expect(store.calls).toEqual(["item into cat-Outros"]);
    expect(store.menu()).toEqual({ Burgers: ["UNAVAILABLE", "AVAILABLE", "UNAVAILABLE"], Outros: ["AVAILABLE"] });
  });

  it("is shown again when an item is put on sale in it on the portal while it is hidden", async () => {
    const store = await storeWith();
    await store.archive();
    await store.settle(() => store.calls.includes("UNAVAILABLE cat-1"));
    store.onIfood.push(portalItem("AVAILABLE"));
    await store.settle();

    expect(store.calls.slice(1)).toEqual(["UNAVAILABLE cat-1", "AVAILABLE cat-1"]);
    expect(await store.view()).toMatchObject({ keptCode: "ITEMS_ON_SALE", hiddenAt: null });
  });

  it("is shown again when a product put on sale in it while it is hidden cannot be moved, each time it is asked", async () => {
    const store = await hiddenWithStuckProduct();
    const isOnSale = async () => {
      await store.settle();
      expect(await store.view()).toMatchObject({ state: "FAILED", failureCode: "ITEMS_NOT_MOVED", hiddenAt: null });
      expect(store.menu()).toMatchObject({ Burgers: ["AVAILABLE"] });
      expect(store.held).toContainEqual(expect.objectContaining({ id: "cat-1", status: "AVAILABLE" }));
    };
    await isOnSale();
    store.tick();
    await store.h.engine.removeCategory(store.input);
    await isOnSale();
  });

  it("ends as removed when iFood lost it before it was shown again for a product that cannot be moved", async () => {
    const store = await hiddenWithStuckProduct();
    const refuse = store.hook.answer!;
    store.hook.answer = (request) => {
      if (request.method === "PATCH") store.held.length = 0;
      return refuse(request);
    };
    await store.settle();
    expect(await store.view()).toMatchObject({ state: "DONE", keptCode: null, removedAt: expect.any(Date) as Date });
  });

  it("is not deleted by a pass that comes too soon after the hide, however empty the list", async () => {
    const store = await storeWith();
    await store.archive();
    const [job] = store.h.enqueued.slice(-1);
    await store.settle(() => store.calls.includes("UNAVAILABLE cat-1"));

    const early = await store.h.engine.runCategoryRemoval(job?.payload as unknown as CategoryRemovalJobPayload, { attempt: 1, maxAttempts: 3 });

    expect(early).toMatchObject({ kind: "waiting" });
    expect(store.calls).not.toContain("delete cat-1");
  });
});

const json = (status: number, body: unknown) => ({ status, body: JSON.stringify(body) });
const LIST = "/categories/cat-1/items";

describe("an item list that cannot be trusted", () => {
  const doubts: [string, () => ReturnType<typeof json>, object][] = [
    ["a 500", () => json(500, {}), { state: "SENDING" }],
    ["a timeout", () => { throw new Error("timeout"); }, { state: "SENDING" }],
    ["no list in it", () => json(200, { categoryId: "cat-1" }), { state: "FAILED", failureCode: "ITEMS_UNREADABLE" }],
    ["an item of an unknown status", () => json(200, { items: [{ id: "x", status: "PAUSED" }] }), { state: "FAILED", failureCode: "ITEMS_UNREADABLE" }],
    ["a 404 for a category iFood still lists", () => json(404, {}), { state: "FAILED", failureCode: "ITEMS_UNREADABLE" }],
  ];

  it.each(doubts)("takes nothing away on %s, before the hide or after it", async (_name, answer, ended) => {
    const unread: Store["hook"]["answer"] = (request) => (request.url.endsWith(LIST) ? answer() : null);
    const first = await storeWith();
    first.hook.answer = unread;
    await first.archive();
    await first.settle();
    expect(first.calls).toEqual([]);
    expect(await first.view()).toMatchObject(ended);

    const hidden = await storeWith();
    await hidden.archive();
    await hidden.settle(() => hidden.calls.includes("UNAVAILABLE cat-1"));
    hidden.hook.answer = unread;
    await hidden.settle();
    expect(hidden.calls).not.toContain("delete cat-1");
    expect(await hidden.view()).toMatchObject(ended);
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
  const stages: [string, (store: Store) => Promise<unknown>, string[]][] = [
    ["before the first pass", async () => undefined, []],
    ["after the move", (store) => store.settle(() => store.calls.length > 0), ["item into cat-Outros", "item into cat-1"]],
    ["after the hide", (store) => store.settle(() => store.calls.includes("UNAVAILABLE cat-1")), ["item into cat-Outros", "UNAVAILABLE cat-1", "AVAILABLE cat-1", "item into cat-1"]],
  ];

  it.each(stages)("%s keeps its marketplace category, on sale with its product", async (_name, reach, calls) => {
    const shop = await storeWith();
    await shop.archive();
    await reach(shop);
    shop.tick();

    await shop.restore();
    await shop.settle();

    expect(shop.calls).toEqual(calls);
    expect(shop.held.find(({ id }) => id === "cat-1")?.status ?? "AVAILABLE").toBe("AVAILABLE");
    expect(shop.menu()).toMatchObject({ Burgers: ["AVAILABLE"] });
    expect(await shop.view()).toMatchObject({ action: "RESTORE", state: "DONE", hiddenAt: null });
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
