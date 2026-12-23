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
