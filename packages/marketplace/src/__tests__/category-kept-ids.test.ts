import { describe, expect, it, vi } from "vitest";

import type { CatalogueItem, CatalogueSentItem } from "../core/catalogue-port";
import { BURGER, FIRST, LAST, ask, categoryRows, changes, mount, publish, run, stateOf, stored, type Answer } from "./category-sync-fixture";
import { TENANT, type Harness } from "./harness";

/**
 * FUT-7684, round 3: an item last sent before ids were kept is known to be in
 * a category by its name alone. The sync writes the category's id on it before
 * the first rename, through the store's own path here: publish, renameAndAsk, ask, run.
 */

const publications = (h: Harness) => h.memory.tables.marketplaceCataloguePublication.rows as { id: string; status: string; requestedAt: Date; sentItem: CatalogueSentItem }[];

const idOf = (h: Harness, at = 0) => publications(h)[at]!.sentItem.categoryId;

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
    host[0] = { id: "hc-1", name };
    for (const item of Object.values(items).filter(({ hostCategoryId }) => hostCategoryId === "hc-1")) item.categoryName = name;
    await ask(h);
  };
  /** A new category takes the name the rename freed, and the item moves into it. */
  const moveToFreedName = () => {
    host.push({ id: "hc-3", name: "Burgers" });
    Object.assign(items["p-1"]!, { categoryName: "Burgers", hostCategoryId: "hc-3" });
  };
  return { h, ifood, host, items, during, tick, renameAndAsk, moveToFreedName };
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

describe("the id written before the first rename", () => {
  it("is all that changes on the item, and the rename is all iFood is sent", async () => {
    const { h, ifood, renameAndAsk } = await sentBefore();
    await renameAndAsk("Lanches");
    const before = structuredClone(publications(h));
    const sentSoFar = ifood.http.requests.length;

    await run(h);

    expect(publications(h)).toEqual([{ ...before[0], sentItem: { ...before[0]!.sentItem, categoryId: "cat-1" } }]);
    expect(ifood.http.requests.slice(sentSoFar).filter(({ method, url }) => method !== "GET" && url.includes("/catalog")).map(({ method }) => method)).toEqual(["PATCH"]);
    expect(await changes(h)).toEqual([]);
  });

  it.each([
    ["refused", { kind: "failed", code: "REFUSED" }],
    ["not answered", { kind: "owed" }],
  ])("is there though the first rename was %s, and the next one goes", async (how, first) => {
    const patches = { sent: 0 };
    const { h, renameAndAsk, moveToFreedName } = await sentBefore({}, (request) => {
      if (request.method !== "PATCH" || patches.sent > 0) return null;
      patches.sent += 1;
      if (how === "refused") return { status: 400, body: '{"message":"no"}' };
      throw new Error("timeout");
    });
    await renameAndAsk("Lanches");
    expect(await run(h, LAST)).toMatchObject(first);
    expect(idOf(h)).toBe("cat-1");

    await renameAndAsk("Lanches");
    expect(await run(h, LAST)).toEqual({ kind: "done", renamed: 1 });
    moveToFreedName();

    expect(await changes(h)).toEqual([category("Lanches", "Burgers")]);
  });

  it("harms nothing when the run dies before the rename goes out", async () => {
    const { h, ifood, renameAndAsk } = await sentBefore();
    await renameAndAsk("Lanches");
    const rows = vi.spyOn(h.memory.tables.marketplaceCatalogueCategory, "updateMany").mockRejectedValueOnce(new Error("the worker died"));

    await expect(run(h, FIRST)).rejects.toThrow("the worker died");
    expect(ifood.patches()).toEqual([]);
    expect(idOf(h)).toBe("cat-1");
    expect(categoryRows(h)).toMatchObject([{ name: "Burgers", renameSentAt: null }]);

    rows.mockRestore();
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(await changes(h)).toEqual([]);
  });

  it("never replaces a newer send: one that lands between the read and the write wins", async () => {
    const { h, ifood, renameAndAsk } = await sentBefore();
    await renameAndAsk("Lanches");
    const table = h.memory.tables.marketplaceCataloguePublication;
    const newer = { ...publications(h)[0]!.sentItem, name: "Burger 2" };
    const read = table.findMany.bind(table);
    vi.spyOn(table, "findMany").mockImplementationOnce(async (args) => {
      const found = await read(args);
      Object.assign(publications(h)[0]!, { requestedAt: h.clock.at, sentItem: newer });
      return found;
    });

    await expect(run(h, FIRST)).rejects.toThrow('a publish is sending an item of "Burgers"');
    expect(publications(h)[0]!.sentItem).toEqual(newer);
    expect(ifood.patches()).toEqual([]);

    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(publications(h)[0]!.sentItem).toEqual({ ...newer, categoryId: "cat-1" });
  });

  it("is still there after a price-only publish that was on its way: the rename waits for it", async () => {
    const { h, ifood, items, during, renameAndAsk, tick } = await sentBefore();
    items["p-1"]!.priceCents = 2600;
    const inside = { run: null as Promise<unknown> | null };
    during.itemsRead = async () => {
      await renameAndAsk("Lanches");
      inside.run = run(h, FIRST).catch((error: Error) => error.message);
      await inside.run;
    };
    // The publish read the item before the store renamed its category.
    expect(await publish(h)).toMatchObject({ kind: "done" });
    expect(await inside.run).toBe('a publish is sending an item of "Burgers"');
    expect(ifood.patches().filter(({ url }) => url.includes("/categories/"))).toEqual([]);

    tick();
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(idOf(h)).toBe("cat-1");
  });

  it("does not wait for ever: an item stuck in PUBLISHING gets its id after three minutes, and the rename goes", async () => {
    const { h, renameAndAsk, tick } = await sentBefore();
    await renameAndAsk("Lanches");
    Object.assign(publications(h)[0]!, { status: "PUBLISHING", requestedAt: h.clock.at });

    tick(3 * 60_000);
    expect(await run(h, LAST)).toMatchObject({ kind: "owed" });

    tick(1);
    expect(await run(h, LAST)).toEqual({ kind: "done", renamed: 1 });
    expect(idOf(h)).toBe("cat-1");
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

  it.each([
    ["older", -1, undefined],
    ["created at the same instant", 0, undefined],
    ["newer", 1, "cat-1"],
  ])("with a second category of the name, %s (by %i ms): its id is %s", async (_age, ms, id) => {
    const { h, renameAndAsk } = await sentBefore();
    const createdAt = new Date((categoryRows(h)[0]!.createdAt as Date).getTime() + ms);
    stored(h, { hostCategoryId: "hc-9", name: "Burgers", externalId: "cat-9", createdAt });

    await renameAndAsk("Lanches");
    await run(h);

    expect(idOf(h)).toBe(id);
    expect(await changes(h)).toEqual(id ? [] : [category("Burgers", "Lanches")]);
  });
});

describe("what the ids cost", () => {
  it("is one read and one write per item at the first rename, and nothing at the second", async () => {
    const { h, tick, renameAndAsk } = await sentBefore();
    tick(3_600_000);
    const [first] = publications(h);
    for (let at = 1; at < 500; at += 1) Object.assign(publications(h), { [at]: { ...first!, id: `more-${at}`, productId: `more-${at}` } });
    const table = h.memory.tables.marketplaceCataloguePublication;
    const [read, written] = [vi.spyOn(table, "findMany"), vi.spyOn(table, "updateMany")];

    await renameAndAsk("Lanches");
    await run(h);
    expect(await stateOf(h)).toMatchObject({ state: "SENT" });
    expect([read.mock.calls.length, written.mock.calls.length]).toEqual([1, 500]);
    expect(new Set(publications(h).map(({ sentItem }) => sentItem.categoryId))).toEqual(new Set(["cat-1"]));

    await renameAndAsk("Burgers");
    await run(h);
    expect([read.mock.calls.length, written.mock.calls.length]).toEqual([1, 500]);
  });

  it("is nothing when no name changed", async () => {
    const { h } = await sentBefore();
    const read = vi.spyOn(h.memory.tables.marketplaceCataloguePublication, "findMany");

    await ask(h);
    expect(await run(h)).toEqual({ kind: "done", renamed: 0 });

    expect(read).not.toHaveBeenCalled();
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

  it("has the id of its own category when that one was minutes in the making, whoever takes the name next", async () => {
    const store = await sentBefore();
    const { tick, renameAndAsk } = store;
    const [row] = categoryRows(store.h);
    row!.updatedAt = new Date(store.h.clock.at.getTime() + 4 * 60_000);
    tick(5 * 60_000);
    await renameAndAsk("Lanches");
    await run(store.h);
    await freedNameRenamed(store, "hc-3");

    expect(idOf(store.h)).toBe("cat-1");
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

describe("the store's first ask", () => {
  const askRow = (h: Harness) => h.memory.tables.marketplaceCatalogueCategorySync.rows[0]!;

  it.each([
    ["is not known", null, undefined],
    ["was a millisecond after the category's last write", 1, "cat-1"],
    ["was at that instant", 0, undefined],
    ["was before it", -1, undefined],
  ])("%s (%s ms): the id is %s", async (_when, ms, id) => {
    const { h, renameAndAsk } = await sentBefore();
    await renameAndAsk("Lanches");
    askRow(h).createdAt = ms === null ? undefined : new Date((categoryRows(h)[0]!.updatedAt as Date).getTime() + ms);

    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });

    expect(idOf(h)).toBe(id);
  });

  it("is on record before any rename goes out, and stays the first when it fails, is asked again or the connection is off and on", async () => {
    const seen: unknown[] = [];
    const refs: { h?: Harness } = {};
    const { h, renameAndAsk, tick } = await sentBefore({}, (request) => {
      if (request.method !== "PATCH") return null;
      seen.push(askRow(refs.h!).createdAt);
      return seen.length === 1 ? { status: 400, body: '{"message":"no"}' } : null;
    });
    refs.h = h;
    await renameAndAsk("Lanches");
    const first = h.clock.at;
    expect(await run(h)).toMatchObject({ kind: "failed" });
    for (const enabled of [false, true]) {
      tick();
      await h.engine.saveIntegration({ clientId: TENANT, provider: "IFOOD", enabled, externalMerchantId: "merchant-IFOOD", autoAccept: false });
    }
    await renameAndAsk("Lanches");
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });

    expect(seen).toEqual([first, first]);
    expect(askRow(h).createdAt).toEqual(first);
  });

  it("made while a publish creates the category: that category gives no id", async () => {
    const down = { on: false };
    const { h, items, tick, renameAndAsk } = await sentBefore({}, () => {
      if (!down.on) return null;
      down.on = false;
      return new Promise((resolve) => void ask(h).then(() => tick(1000)).then(() => resolve(null)));
    });
    categoryRows(h).length = 0;
    tick();
    down.on = true;
    expect(await publish(h, "p-2")).toMatchObject({ kind: "done" });
    expect(items["p-2"]!.categoryName).toBe("Burgers");
    await renameAndAsk("Lanches");
    await run(h);

    expect(categoryRows(h)).toMatchObject([{ name: "Lanches", externalId: "cat-1" }]);
    expect(idOf(h)).toBeUndefined();
  });
});
