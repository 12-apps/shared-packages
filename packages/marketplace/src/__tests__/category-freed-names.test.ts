import { describe, expect, it, vi } from "vitest";

import type { CatalogueItem, CatalogueSentItem } from "../core/catalogue-port";
import { BURGER, FIRST, LAST, ask, categoryRows, changes, mount, publish, run, stored, type Answer } from "./category-sync-fixture";
import type { Harness } from "./harness";

/**
 * FUT-7684, round 5: an item last sent before ids were kept is known to be in
 * a category by its name alone. The sync writes nothing on it; it records each
 * name a rename takes off a category before the rename leaves, so the item is
 * still to send once another category has the name. Through the store's own
 * path here: publish, renameAndAsk, ask, run.
 */

const publications = (h: Harness) => h.memory.tables.marketplaceCataloguePublication.rows as { id: string; status: string; requestedAt: Date; sentItem: CatalogueSentItem }[];

const idOf = (h: Harness, at = 0) => publications(h)[at]!.sentItem.categoryId;

/** The names on record as taken off a category by a rename. */
const freed = (h: Harness) => h.memory.tables.marketplaceCatalogueCategorySync.rows[0]?.freedNames;

/** "Burgers" published, its item left as an older release's send: `sent` over what was kept, and no id unless it says one. */
async function sentBefore(sent: Partial<CatalogueSentItem> | null = {}, answer?: Answer) {
  const items: Record<string, CatalogueItem> = { "p-1": { ...BURGER }, "p-2": { ...BURGER } };
  const host = [{ id: "hc-1", name: "Burgers" }, { id: "hc-2", name: "Drinks" }];
  const { h, ifood, during } = await mount({ host, items, held: [{ id: "cat-1", name: "Burgers" }, { id: "cat-2", name: "Drinks" }], answer });
  await publish(h);
  const [publication] = publications(h);
  const kept = { ...publication!.sentItem };
  delete kept.categoryId;
  publication!.sentItem = (sent && { ...kept, ...sent }) as CatalogueSentItem;
  const tick = (ms = 60_000) => {
    h.clock.at = new Date(h.clock.at.getTime() + ms);
  };
  /** The store renames the category and asks; the run is the test's. */
  const renameAndAsk = async (name: string) => {
    tick();
    nameIt("hc-1", name);
    await ask(h);
  };
  const addCategories = (...more: typeof host) => host.push(...more);
  const deleteFirst = () => host.shift();
  /** The store renames any of its categories; nobody asks yet. */
  const nameIt = (id: string, name: string) => {
    host.find((entry) => entry.id === id)!.name = name;
    for (const item of Object.values(items).filter(({ hostCategoryId }) => hostCategoryId === id)) item.categoryName = name;
  };
  const addItem = (productId: string, hostCategoryId: string) => {
    items[productId] = { ...BURGER, hostCategoryId };
  };
  /** A new category takes the name the rename freed, and the item moves into it. */
  const moveToFreedName = () => {
    addCategories({ id: "hc-3", name: "Burgers" });
    Object.assign(items["p-1"]!, { categoryName: "Burgers", hostCategoryId: "hc-3" });
  };
  return { h, ifood, host, items, during, tick, renameAndAsk, nameIt, addItem, addCategories, deleteFirst, moveToFreedName };
}

const category = (from: string, to: string) => ({ kind: "category", from, to });

describe("an item moved into a new category that took the name a rename freed", () => {
  it.each([
    ["with its id kept", { categoryId: "cat-1" }, [category("Lanches", "Burgers")]],
    ["with no id kept", {}, [category("Lanches", "Burgers")]],
    ["with no id kept and spaces around the name", { categoryName: " Burgers " }, [category("Lanches", "Burgers")]],
    ["with no id kept, under another name", { categoryName: "Drinks" }, [category("Drinks", "Burgers")]],
    ["into another category", { categoryName: "Drinks", categoryId: "cat-2" }, [category("Drinks", "Burgers")]],
    // Older than what a publish keeps: only prices are compared, as on main.
    ["with nothing kept", null, []],
  ])("has what the store must send, last sent %s", async (_kind, sent, listed) => {
    const { h, renameAndAsk, moveToFreedName } = await sentBefore(sent);
    await renameAndAsk("Lanches");
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });

    moveToFreedName();

    expect(await changes(h)).toEqual(listed);
  });
});

describe("the name a rename frees", () => {
  it("is on record before the rename leaves, and nothing is written on the item", async () => {
    const seen: unknown[] = [];
    const refs: { h?: Harness } = {};
    const { h, renameAndAsk } = await sentBefore({}, ({ method }) => {
      if (method === "PATCH") seen.push(structuredClone(freed(refs.h!)));
      return null;
    });
    refs.h = h;
    await renameAndAsk("Lanches");
    const before = structuredClone(publications(h));

    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });

    expect(seen).toEqual([[{ name: "Burgers", externalId: "cat-1" }]]);
    expect(publications(h)).toEqual(before);
    expect(await changes(h)).toEqual([category("Burgers", "Lanches")]);
  });

  it.each([
    ["refused", { kind: "failed", code: "REFUSED" }],
    ["not answered", { kind: "owed" }],
  ])("is on record once though the first rename was %s, and the next one goes", async (how, first) => {
    const patches = { sent: 0 };
    const { h, renameAndAsk, moveToFreedName } = await sentBefore({}, (request) => {
      if (request.method !== "PATCH" || patches.sent > 0) return null;
      patches.sent += 1;
      if (how === "refused") return { status: 400, body: '{"message":"no"}' };
      throw new Error("timeout");
    });
    await renameAndAsk("Lanches");
    expect(await run(h, LAST)).toMatchObject(first);
    expect(freed(h)).toEqual([{ name: "Burgers", externalId: "cat-1" }]);

    await renameAndAsk("Lanches");
    expect(await run(h, LAST)).toEqual({ kind: "done", renamed: 1 });
    expect(freed(h)).toEqual([{ name: "Burgers", externalId: "cat-1" }]);
    moveToFreedName();

    expect(await changes(h)).toEqual([category("Lanches", "Burgers")]);
  });

  it("still has the item to send, from no known name, while iFood refuses the rename", async () => {
    const { h, renameAndAsk, moveToFreedName } = await sentBefore({}, ({ method }) => (method === "PATCH" ? { status: 400, body: '{"message":"no"}' } : null));
    await renameAndAsk("Lanches");
    expect(await run(h, LAST)).toMatchObject({ kind: "failed" });
    moveToFreedName();

    expect(await changes(h)).toEqual([category("", "Burgers")]);
  });

  it("harms nothing when the run dies before the rename goes out, and the next attempt sends it", async () => {
    const { h, ifood, renameAndAsk } = await sentBefore();
    await renameAndAsk("Lanches");
    const rows = vi.spyOn(h.memory.tables.marketplaceCatalogueCategory, "updateMany").mockRejectedValueOnce(new Error("the worker died"));

    await expect(run(h, FIRST)).rejects.toThrow("the worker died");
    expect(ifood.patches()).toEqual([]);
    expect(categoryRows(h)).toMatchObject([{ name: "Burgers", renameSentAt: null }]);
    expect(await changes(h)).toEqual([category("Burgers", "Lanches")]);

    rows.mockRestore();
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(freed(h)).toEqual([{ name: "Burgers", externalId: "cat-1" }]);
  });

  it("is kept for each category renamed in one run", async () => {
    const { h, items, renameAndAsk, nameIt, addCategories } = await sentBefore();
    Object.assign(items["p-2"]!, { categoryName: "Drinks", hostCategoryId: "hc-2" });
    await publish(h, "p-2");
    delete publications(h)[1]!.sentItem.categoryId;
    nameIt("hc-2", "Bebidas");
    await renameAndAsk("Lanches");
    expect(await run(h)).toEqual({ kind: "done", renamed: 2 });
    expect(freed(h)).toEqual([{ name: "Burgers", externalId: "cat-1" }, { name: "Drinks", externalId: "cat-2" }]);

    // Each of two new categories takes one of the names, and an item moves into it.
    addCategories({ id: "hc-3", name: "Burgers" }, { id: "hc-4", name: "Drinks" });
    Object.assign(items["p-1"]!, { categoryName: "Burgers", hostCategoryId: "hc-3" });
    Object.assign(items["p-2"]!, { categoryName: "Drinks", hostCategoryId: "hc-4" });

    expect(await changes(h)).toEqual([category("Lanches", "Burgers")]);
    expect(await changes(h, "p-2")).toEqual([category("Bebidas", "Drinks")]);
  });

  it.each(["Burgers", "Lanches"])("is each one the category had, renamed twice: an item sent as %s is to send once that name is another's", async (sentName) => {
    const { h, items, renameAndAsk, addCategories } = await sentBefore({ categoryName: sentName });
    for (const name of ["Lanches", "Snacks"]) {
      await renameAndAsk(name);
      expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    }
    addCategories({ id: "hc-3", name: sentName });
    Object.assign(items["p-1"]!, { categoryName: sentName, hostCategoryId: "hc-3" });

    expect(await changes(h)).toEqual([category("Snacks", sentName)]);
  });

  it("has the item to send from no known name once the renamed category is deleted in the store, its row with it", async () => {
    const { h, renameAndAsk, deleteFirst, moveToFreedName } = await sentBefore();
    await renameAndAsk("Lanches");
    await run(h);
    moveToFreedName();
    deleteFirst();
    categoryRows(h).length = 0;

    expect(await changes(h)).toEqual([category("", "Burgers")]);
  });

  it("lists nothing on the category's own items once it has the name again", async () => {
    const { h, renameAndAsk } = await sentBefore();
    for (const name of ["Lanches", "Burgers"]) {
      await renameAndAsk(name);
      expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    }

    expect(await changes(h)).toEqual([]);
  });

  it("lists one change too many when a second category had the name in between, until the item's next publish", async () => {
    const { h, tick, renameAndAsk, nameIt, addItem, addCategories } = await sentBefore();
    await renameAndAsk("Lanches");
    await run(h);
    addCategories({ id: "hc-3", name: "Burgers" });
    addItem("p-3", "hc-3");
    await publish(h, "p-3");
    nameIt("hc-3", "Snacks");
    await renameAndAsk("Lanches");
    await run(h);
    await renameAndAsk("Burgers");
    await run(h);
    expect(await changes(h)).toEqual([category("Snacks", "Burgers")]);

    tick();
    await publish(h);

    expect(idOf(h)).toBe("cat-1");
    expect(await changes(h)).toEqual([]);
  });

  it("counts under any case and spaces, as iFood finds a category by its name", async () => {
    const { h, items, renameAndAsk, addCategories } = await sentBefore({ categoryName: "burgers" });
    await renameAndAsk("Lanches");
    await run(h);
    addCategories({ id: "hc-3", name: "burgers" });
    Object.assign(items["p-1"]!, { categoryName: "burgers", hostCategoryId: "hc-3" });

    expect(await changes(h)).toEqual([category("Lanches", "burgers")]);
  });

  it("counts on its own marketplace only", async () => {
    const { h } = await sentBefore();
    await ask(h);
    await run(h);
    const { rows } = h.memory.tables.marketplaceCatalogueCategorySync;
    rows.push({ ...rows[0]!, id: "ask-other", provider: "RAPPI", freedNames: [{ name: "Burgers", externalId: "cat-8" }] });

    expect(await changes(h)).toEqual([]);
  });

  it("is not recorded for a category with no id on iFood", async () => {
    const { h, renameAndAsk } = await sentBefore();
    categoryRows(h)[0]!.externalId = null;
    await renameAndAsk("Lanches");
    await run(h);

    expect(freed(h)).toEqual([]);
  });
});

describe("an item whose category is not certain", () => {
  it("keeps no id and stays to send: an older release's rename left it in another category of the name", async () => {
    const { h, renameAndAsk, tick } = await sentBefore();
    // That release created "Lanches" beside "Burgers", which "p-1" never left, and wrote it on a row of its own.
    categoryRows(h).length = 0;
    tick();
    stored(h, { hostCategoryId: "hc-1", name: "Lanches", externalId: "cat-9" });
    await renameAndAsk("Burgers");
    await run(h);
    await renameAndAsk("Lanches");
    await run(h);

    expect(idOf(h)).toBeUndefined();
    expect(await changes(h)).toEqual([category("Burgers", "Lanches")]);
  });

  it("keeps no id and stays to send with a second category of the name", async () => {
    const { h, renameAndAsk } = await sentBefore();
    stored(h, { hostCategoryId: "hc-9", name: "Burgers", externalId: "cat-9" });

    await renameAndAsk("Lanches");
    await run(h);

    expect(idOf(h)).toBeUndefined();
    expect(await changes(h)).toEqual([category("Burgers", "Lanches")]);
  });
});

describe("what the record costs", () => {
  it("is one read of the ask for each rename, and no item read or written", async () => {
    const { h, renameAndAsk } = await sentBefore();
    await renameAndAsk("Lanches");
    const { marketplaceCataloguePublication: items, marketplaceCatalogueCategorySync: syncs } = h.memory.tables;
    const [read, written, asked] = [vi.spyOn(items, "findMany"), vi.spyOn(items, "updateMany"), vi.spyOn(syncs, "findFirst")];

    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });

    expect(asked.mock.calls.filter(([args]) => "freedNames" in ((args as { select?: object }).select ?? {}))).toHaveLength(1);
    expect(read).not.toHaveBeenCalled();
    expect(written).not.toHaveBeenCalled();
  });

  it("is nothing when no name changed", async () => {
    const { h } = await sentBefore();

    await ask(h);
    expect(await run(h)).toEqual({ kind: "done", renamed: 0 });

    expect(freed(h)).toEqual([]);
    expect(idOf(h)).toBeUndefined();
  });
});

describe("an item sent before ids were kept, once another category has the freed name and is renamed too", () => {
  /** "Burgers" is "Lanches" now; `taker` has the freed name, "p-1" moved there unsent, and it is renamed too. */
  const freedNameRenamed = async ({ h, host, items, tick }: Awaited<ReturnType<typeof sentBefore>>, taker: "hc-2" | "hc-3") => {
    tick();
    if (taker === "hc-3") {
      host.push({ id: "hc-3", name: "Burgers" });
      items["p-3"] = { ...BURGER, hostCategoryId: "hc-3" };
      await publish(h, "p-3");
    }
    for (const name of ["Burgers", "Snacks"]) {
      host.find(({ id }) => id === taker)!.name = name;
      Object.assign(items["p-1"]!, { categoryName: name, hostCategoryId: taker });
      await ask(h);
      expect(await run(h)).toMatchObject({ kind: "done" });
      tick(1000);
    }
  };

  /** A price-only publish, four minutes on its way, that lands once "Burgers" is "Lanches" on iFood. */
  const priceLandsLate = async () => {
    const late: { step: (() => Promise<unknown>) | null } = { step: null };
    const store = await sentBefore({}, async (request) => {
      const step = request.method === "PATCH" && !request.url.includes("/categories/") ? late.step : null;
      if (step) late.step = null;
      await step?.();
      return null;
    });
    store.items["p-1"]!.priceCents = 2600;
    late.step = async () => {
      store.tick(4 * 60_000);
      await store.renameAndAsk("Lanches");
      expect(await run(store.h)).toEqual({ kind: "done", renamed: 1 });
    };
    await publish(store.h);
    expect(idOf(store.h)).toBeUndefined();
    return store;
  };

  it.each([
    ["a new category", "hc-3"],
    ["another category renamed to it", "hc-2"],
  ] as const)("gets no id from %s that took the freed name, when its price landed after the rename", async (_who, taker) => {
    const store = await priceLandsLate();
    await freedNameRenamed(store, taker);

    expect(idOf(store.h)).toBeUndefined();
    expect(await changes(store.h)).toEqual([category("Burgers", "Snacks")]);
  });

  it("gets none either once the renamed category is deleted in the store, its row with it", async () => {
    const store = await priceLandsLate();
    store.host.shift();
    categoryRows(store.h).splice(0, 1);
    await freedNameRenamed(store, "hc-3");

    expect(idOf(store.h)).toBeUndefined();
    expect(await changes(store.h)).toEqual([category("Burgers", "Snacks")]);
  });

  it("gets none when an older release renamed its category on the same row, however often the name comes back", async () => {
    const { h, renameAndAsk, tick } = await sentBefore();
    // That release created "Lanches" and wrote it over the row; "p-1" never left "Burgers".
    Object.assign(categoryRows(h)[0]!, { name: "Lanches", externalId: "cat-9" });
    for (const name of ["Burgers", "Lanches", "Burgers", "Snacks"]) {
      tick();
      await renameAndAsk(name);
      await run(h);
    }

    expect(idOf(h)).toBeUndefined();
    expect(await changes(h)).toEqual([category("Burgers", "Snacks")]);
  });
});
