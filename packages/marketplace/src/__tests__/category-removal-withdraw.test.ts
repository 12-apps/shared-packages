import { describe, expect, it } from "vitest";

import { storeWith, type Store } from "./category-removal-fixture";
import { TENANT } from "./harness";

/** A category taken off iFood (FUT-7685) while a withdraw of a product in it waits to be read back (FUT-8497). */

const TARGET = { clientId: TENANT, provider: "IFOOD", productId: "p-1" };
const MOVE = "item into cat-Outros";
const DELETE = "delete cat-1";

const publication = (store: Store) => store.h.memory.tables.marketplaceCataloguePublication.rows[0];
const itemOf = (store: Store) => store.onIfood.find(({ externalCode }) => externalCode === "p-1");

/** iFood answers 200 to the next `times` pauses, and goes on showing the item on sale. */
function pausesNotSeen(store: Store, times: number) {
  const budget = { times };
  store.hook.answer = ({ method, url }) => {
    if (method !== "PATCH" || !url.endsWith("/items/status") || budget.times === 0) return null;
    budget.times -= 1;
    return { status: 200, body: "{}" };
  };
  return budget;
}

/** A store whose withdraw of `p-1` was sent, and is not confirmed yet. */
async function waitingToBeReadBack(times = 1) {
  const burgers = await storeWith();
  const unseen = pausesNotSeen(burgers, times);
  await burgers.h.engine.withdraw(TARGET);
  await burgers.step();
  return { shop: burgers, left: unseen };
}

/** The category deleted on iFood, with the items in it. */
const deletedOnIfood = ({ held, onIfood }: Store) => {
  held.splice(0, held.length);
  onIfood.splice(0, onIfood.length);
};

describe("a category removed while a withdraw waits to be read back", () => {
  it("waits for the withdraw, and then stays with the paused product, which is not published again", async () => {
    const { shop } = await waitingToBeReadBack();
    expect(publication(shop)).toMatchObject({ status: "WITHDRAWING" });

    await shop.archive();
    await shop.step();
    expect(await shop.view()).toMatchObject({ state: "SENDING" });
    await shop.settle();

    expect(publication(shop)).toMatchObject({ status: "WITHDRAWN" });
    expect(await shop.view()).toMatchObject({ state: "DONE", keptCode: "ITEMS_LEFT" });
    expect(shop.menu()).toEqual({ Burgers: ["UNAVAILABLE"] });
    expect(shop.calls).toEqual([]);
  });

  it("is not deleted when the withdraw fails with the product still on sale, until a new try takes it off", async () => {
    const { shop, left } = await waitingToBeReadBack(3);

    await shop.archive();
    await shop.settle();

    expect(publication(shop)).toMatchObject({ status: "FAILED", failedAction: "WITHDRAW", failureCode: "TIMEOUT" });
    expect(await shop.view()).toMatchObject({ state: "FAILED", failureCode: "ITEMS_NOT_MOVED" });
    expect(shop.calls).toEqual([]);
    expect(left.times).toBe(0);

    shop.tick();
    await shop.h.engine.withdraw(TARGET);
    await shop.settle();
    expect(publication(shop)).toMatchObject({ status: "WITHDRAWN" });
    expect(itemOf(shop)?.status).toBe("UNAVAILABLE");
  });

  it("sends a product put back on sale meanwhile to its new category, and is deleted after", async () => {
    const { shop } = await waitingToBeReadBack();
    await shop.archive();
    await shop.h.engine.publish(TARGET);
    await shop.settle();

    expect(publication(shop)).toMatchObject({ status: "PUBLISHED" });
    expect(shop.menu()).toEqual({ Outros: ["AVAILABLE"] });
    expect(shop.calls.filter((call) => call !== MOVE)).toEqual([DELETE]);
    expect(await shop.view()).toMatchObject({ state: "DONE", keptCode: null });
  });
});

describe("a withdraw whose category is gone from iFood", () => {
  it("is done once the whole menu has no such item: the category took it along", async () => {
    const { shop } = await waitingToBeReadBack();
    deletedOnIfood(shop);
    await shop.settle();

    expect(publication(shop)).toMatchObject({ status: "WITHDRAWN", failureCode: null });
    expect(shop.calls).toEqual([]);
  });

  it("is not done while iFood's category list still names the deleted category", async () => {
    const { shop } = await waitingToBeReadBack();
    const before = [...shop.held];
    deletedOnIfood(shop);
    const reads = { behind: 1 };
    shop.hook.answer = ({ method, url }) => {
      if (method !== "GET" || !url.endsWith("/catalogs/cg-default/categories") || reads.behind === 0) return null;
      reads.behind -= 1;
      return { status: 200, body: JSON.stringify(before) };
    };

    await shop.step();
    expect(reads.behind).toBe(0);
    expect(publication(shop)).toMatchObject({ status: "WITHDRAWING" });
    await shop.settle();
    expect(publication(shop)).toMatchObject({ status: "WITHDRAWN" });
  });

  it("is not done while the item is on sale in another category", async () => {
    const { shop } = await waitingToBeReadBack(3);
    shop.held.splice(0, 1, { id: "cat-2", name: "Lanches" });
    Object.assign(itemOf(shop)!, { categoryId: "cat-2" });
    await shop.settle();

    expect(publication(shop)).toMatchObject({ status: "FAILED", failedAction: "WITHDRAW", failureCode: "TIMEOUT" });
  });

  it("reads the category a removal moved the product to, not the one it left", async () => {
    const shop = await storeWith();
    await shop.archive();
    await shop.settle();
    shop.h.http.requests.length = 0;
    await shop.h.engine.withdraw(TARGET);
    await shop.settle();

    expect(publication(shop)).toMatchObject({ status: "WITHDRAWN" });
    expect(shop.h.http.requests.filter(({ method }) => method === "GET").map(({ url }) => url.split("/merchant-IFOOD/")[1])).toEqual(["categories/cat-Outros/items"]);
  });
});
