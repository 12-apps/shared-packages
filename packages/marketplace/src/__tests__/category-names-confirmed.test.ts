import { describe, expect, it } from "vitest";

import type { CatalogueItem } from "../core/catalogue-port";
import { BURGER, FIRST, LAST, MERCHANT, ask, asks, categoryRows, mount, publish, run, stored } from "./category-sync-fixture";
import { NOW } from "./harness";

/**
 * What the engine believes iFood calls a category (FUT-7684, round 1): a name
 * is iFood's only once iFood answered it, and a name that differs from the
 * host's is asked for again, whoever finds it.
 */

const LANCHES: CatalogueItem = { ...BURGER, categoryName: "Lanches" };

describe("a publish holding an older name than the row", () => {
  it("never drops the id another publish stored between its read of the row and its reset", async () => {
    const { h, ifood, items } = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [{ id: "cat-1", name: "Burgers" }] });
    items["p-1"] = LANCHES;
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", claimedAt: NOW });
    const table = h.memory.tables.marketplaceCatalogueCategory;
    const findFirst = table.findFirst.bind(table);
    let reads = 0;
    table.findFirst = async (args: unknown) => {
      const row = await findFirst(args);
      const seen = row && { ...(row as object) };
      reads += 1;
      // The publish that held the claim stores its id right after this one read the row.
      if (reads === 1) Object.assign(categoryRows(h)[0]!, { externalId: "cat-1", claimedAt: null });
      return seen;
    };

    expect(await publish(h)).toMatchObject({ kind: "done" });

    expect(ifood.posts()).toEqual([]);
    expect(categoryRows(h)).toMatchObject([{ externalId: "cat-1" }]);
  });
});

describe("a rename whose answer was lost", () => {
  it("leaves the old name unconfirmed: renamed back, the next sync still sends it", async () => {
    let lost = 0;
    const host = [{ id: "hc-1", name: "Lanches" }];
    const { h, ifood } = await mount({
      host,
      held: [{ id: "cat-1", name: "Burgers" }],
      answer: (request) => {
        if (request.method !== "PATCH" || lost > 0) return null;
        lost += 1;
        // iFood took the name, and its answer never came.
        ifood.merchants[MERCHANT]![0]!.name = "Lanches";
        throw new Error("timeout");
      },
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);
    expect(await run(h, LAST)).toMatchObject({ kind: "owed" });

    h.clock.at = new Date(NOW.getTime() + 60_000);
    host[0] = { id: "hc-1", name: "Burgers" };
    await ask(h);

    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Burgers" }]);
    // Confirmed now: one more sync has nothing to send.
    h.clock.at = new Date(NOW.getTime() + 120_000);
    await ask(h);
    expect(await run(h)).toEqual({ kind: "done", renamed: 0 });
  });

  it("stays unconfirmed through a refusal of the next name", async () => {
    let patches = 0;
    const host = [{ id: "hc-1", name: "Lanches" }];
    const { h, ifood } = await mount({
      host,
      held: [{ id: "cat-1", name: "Burgers" }],
      answer: (request) => {
        if (request.method !== "PATCH") return null;
        patches += 1;
        if (patches === 1) throw new Error("timeout");
        return patches === 2 ? { status: 400, body: '{"message":"no"}' } : null;
      },
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);
    expect(await run(h, LAST)).toMatchObject({ kind: "owed" });
    expect(await run(h, LAST)).toMatchObject({ kind: "failed", code: "REFUSED" });

    host[0] = { id: "hc-1", name: "Burgers" };
    h.clock.at = new Date(NOW.getTime() + 60_000);
    await ask(h);
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(ifood.patches()).toHaveLength(3);
  });
});

describe("a publish that ends up holding a name the host no longer has", () => {
  it.each([
    ["creates the category", false],
    ["finds the row there with no id", true],
  ])("asks for the sync when it %s and the store renamed it meanwhile", async (_label, rowThere) => {
    const host = [{ id: "hc-1", name: "Burgers" }];
    const { h, ifood, items, during } = await mount({ host, held: [] });
    if (rowThere) stored(h, { hostCategoryId: "hc-1", name: "Burgers" });
    during.itemsRead = async () => {
      host[0] = { id: "hc-1", name: "Lanches" };
      items["p-1"] = LANCHES;
      await ask(h);
      await run(h);
      h.clock.at = new Date(NOW.getTime() + 1000);
    };

    expect(await publish(h)).toMatchObject({ kind: "done" });
    expect(ifood.merchants[MERCHANT]).toMatchObject([{ name: "Burgers" }]);
    expect(asks(h)).toHaveLength(2);

    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(ifood.merchants[MERCHANT]).toMatchObject([{ name: "Lanches" }]);
    expect(ifood.posts()).toHaveLength(1);
  });

  it("asks once while the ask is still in the queue", async () => {
    const host = [{ id: "hc-1", name: "Lanches" }];
    const { h, items } = await mount({ host, held: [{ id: "cat-1", name: "Burgers" }] });
    items["p-1"] = LANCHES;
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });

    await publish(h);
    h.clock.at = new Date(NOW.getTime() + 1000);
    await publish(h);

    expect(asks(h)).toHaveLength(1);
  });

  it("is published all the same when the host's categories cannot be read", async () => {
    const host = { list: () => Promise.reject(new Error("the host is down")) };
    const { h, items } = await mount({ host: [], held: [{ id: "cat-1", name: "Burgers" }], options: { categories: host } });
    items["p-1"] = LANCHES;
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });

    expect(await publish(h)).toEqual({ kind: "done", action: "publish" });
    expect(asks(h)).toEqual([]);
  });
});

describe("a category whose id was dropped while the sync was on its way to it", () => {
  it("is not renamed by the id that was read: the job retries", async () => {
    const { h, ifood } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }, { id: "hc-2", name: "Bebidas" }],
      held: [{ id: "cat-1", name: "Burgers" }, { id: "cat-2", name: "Drinks" }],
      answer: (request) => {
        // A publish finds the second category gone while the first is renamed.
        if (request.method === "PATCH") categoryRows(h)[1]!.externalId = null;
        return null;
      },
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    stored(h, { hostCategoryId: "hc-2", name: "Drinks", externalId: "cat-2" });
    await ask(h);

    await expect(run(h, FIRST)).rejects.toThrow('"Drinks" changed meanwhile');
    expect(ifood.patches()).toHaveLength(1);

    expect(await run(h, LAST)).toEqual({ kind: "done", renamed: 0 });
  });
});

describe("a category stored by name, from before the host stated ids", () => {
  it("is adopted by the host category of that name: no second one on iFood", async () => {
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Burgers" }], held: [{ id: "cat-1", name: "Burgers" }] });
    stored(h, { hostCategoryId: null, name: "Burgers", externalId: "cat-1" });

    await publish(h);

    expect(ifood.posts()).toEqual([]);
    expect(categoryRows(h)[1]).toMatchObject({ hostCategoryId: "hc-1", externalId: "cat-1" });
  });

  it("is adopted once: a second host category of the same name gets its own", async () => {
    const items = { "p-1": BURGER, "p-2": { ...BURGER, hostCategoryId: "hc-2" } };
    const host = [{ id: "hc-1", name: "Burgers" }, { id: "hc-2", name: "Burgers" }];
    const { h, ifood } = await mount({ host, held: [{ id: "cat-1", name: "Burgers" }], items });
    stored(h, { hostCategoryId: null, name: "Burgers", externalId: "cat-1" });

    await publish(h, "p-1");
    h.clock.at = new Date(NOW.getTime() + 1000);
    await publish(h, "p-2");

    expect(ifood.posts()).toHaveLength(1);
    expect(categoryRows(h).slice(1).map(({ externalId }) => externalId)).toEqual(["cat-1", "cat-created-2"]);
  });

  it("is not adopted under a name another category has now", async () => {
    // hc-1 held the legacy category as "Burgers" and is "Lanches" here; hc-2 is a new "Burgers".
    const { h, ifood } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }, { id: "hc-2", name: "Burgers" }],
      held: [{ id: "cat-1", name: "Burgers" }],
      items: { "p-1": { ...BURGER, hostCategoryId: "hc-2" } },
    });
    stored(h, { hostCategoryId: null, name: "Burgers", externalId: "cat-1" });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });

    await publish(h);

    expect(ifood.posts()).toHaveLength(1);
    expect(categoryRows(h)[2]).toMatchObject({ hostCategoryId: "hc-2", externalId: "cat-created-2" });
  });
});
