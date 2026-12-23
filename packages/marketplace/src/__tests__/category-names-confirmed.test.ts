import { describe, expect, it } from "vitest";

import type { CatalogueItem } from "../core/catalogue-port";
import { BURGER, categoryRows, mount, publish, stored } from "./category-sync-fixture";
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
