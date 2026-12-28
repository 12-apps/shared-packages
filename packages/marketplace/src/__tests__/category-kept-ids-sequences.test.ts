import { setImmediate as eventLoopTurn } from "node:timers/promises";

import { describe, expect, it, vi } from "vitest";

import type { MarketplaceHttpRequest } from "../core/adapter";
import type { CatalogueItem, CatalogueSentItem } from "../core/catalogue-port";
import type { HostCategory } from "../core/category-sync-port";
import { BURGER, LAST, MERCHANT, ask, categoryRows, mount, publish, run } from "./category-sync-fixture";
import { TENANT, createHarness } from "./harness";

/**
 * FUT-7684, round 5: "p-2" was last sent with no category id. Whatever the
 * store does next, the sync writes no id on an item, and while "p-2" has none
 * all that a host without the port lists is listed with it. Once a publish kept
 * its id, the same holds unless the item is settled: in its own category,
 * under the store's name or with the sync about to send it. A category deleted
 * on the portal with nobody publishing is found by that sync: right after it,
 * the change of an item with an id is listed.
 */

type Store = Awaited<ReturnType<typeof open>>;
type Step = (store: Store) => Promise<unknown>;

const NAMES = ["Burgers", "Lanches", "Snacks", "Combos"];
const MINUTE = 60_000;

const STARTS = ["found at once", "renamed and renamed back since", "renamed under an older release, the item left behind"] as const;

async function open(start: (typeof STARTS)[number]) {
  const host: HostCategory[] = [{ id: "hc-1", name: "Burgers" }, { id: "hc-2", name: "Drinks" }];
  const items: Record<string, CatalogueItem> = { "p-1": { ...BURGER }, "p-2": { ...BURGER }, "p-3": { ...BURGER, categoryName: "Drinks", hostCategoryId: "hc-2" } };
  /** The iFood category each item is in, by the last `PUT /items`. */
  const isIn: Record<string, string> = {};
  /** What happens inside the next call that is a price's or a category's name. */
  const inside: { price: (() => Promise<unknown>) | null; refuse: boolean } = { price: null, refuse: false };
  const created = { count: 0 };
  const { h, ifood } = await mount({
    host,
    items,
    held: [{ id: "cat-1", name: "Burgers" }, { id: "cat-2", name: "Drinks" }],
    answer: async (request: MarketplaceHttpRequest) => {
      if (request.method === "PUT" && request.url.endsWith("/items")) {
        const { categoryId, externalCode } = (JSON.parse(request.body!) as { item: { categoryId: string; externalCode: string } }).item;
        if (!ifood.merchants[MERCHANT]!.some(({ id }) => id === categoryId)) return { status: 400, body: `{"message":"category ${categoryId} not found"}` };
        isIn[externalCode] = categoryId;
      }
      if (request.method === "POST" && request.url.endsWith("/categories")) {
        // An id iFood never gives twice, also after a category was deleted.
        created.count += 1;
        const made = { id: `cat-new-${created.count}`, name: (JSON.parse(request.body!) as { name: string }).name };
        ifood.merchants[MERCHANT]!.push(made);
        return { status: 201, body: JSON.stringify(made) };
      }
      if (request.method !== "PATCH") return null;
      if (request.url.includes("/categories/")) return inside.refuse ? { status: 400, body: '{"message":"no"}' } : null;
      const late = inside.price;
      inside.price = null;
      await late?.();
      return null;
    },
  });
  const tick = (ms: number) => {
    h.clock.at = new Date(h.clock.at.getTime() + ms);
  };
  for (const productId of Object.keys(items)) await publish(h, productId);
  const sent = () => (h.memory.tables.marketplaceCataloguePublication.rows as { productId: string; sentItem: CatalogueSentItem }[]).find(({ productId }) => productId === "p-2")!.sentItem;
  delete sent().categoryId;
  const [row] = categoryRows(h);
  if (start === STARTS[1]) {
    // "Burgers" is on record as a freed name, of the category that has it again.
    for (const name of ["Lanches", "Burgers"]) {
      tick(MINUTE);
      host[0]!.name = name;
      await ask(h);
      await run(h);
    }
  }
  if (start === STARTS[2]) {
    // That release made "Lanches" for the row, and "p-2" stayed in "Burgers".
    ifood.merchants[MERCHANT]!.push({ id: "cat-3", name: "Lanches" });
    Object.assign(row!, { name: "Lanches", externalId: "cat-3" });
    host[0]!.name = "Lanches";
    for (const id of ["p-1", "p-2"]) items[id]!.categoryName = "Lanches";
  }
  tick(10 * MINUTE);
  // The same store and the same rows, on a host that binds no categories port: what main shows.
  const unbound = createHarness({ store: h.memory, catalogue: { items: async (_client, ids) => new Map(ids.map((id) => [id, { ...items[id]! }])), image: async () => null } });
  /** The ids kept on every item, and the first time a sync changed one. */
  const ids = () => JSON.stringify((h.memory.tables.marketplaceCataloguePublication.rows as { productId: string; sentItem: CatalogueSentItem }[]).map(({ productId, sentItem }) => [productId, sentItem.categoryId]));
  const synced: { wrote: string | null } = { wrote: null };
  const runSync = async () => {
    const before = ids();
    await run(h, LAST);
    if (ids() !== before) synced.wrote ??= `${before} became ${ids()}`;
  };
  return { h, ifood, host, items, isIn, inside, sent, tick, unbound, runSync, synced };
}

const freeName = (host: HostCategory[], names = NAMES) => names.find((name) => host.every((category) => category.name !== name));

/** The store renames the category and its sync runs; `ends` false: the run is left for the next one. */
async function renameTo(store: Store, id: string, name: string | undefined, ends = true) {
  const category = store.host.find((entry) => entry.id === id);
  if (!category || name === undefined) return;
  category.name = name;
  for (const item of Object.values(store.items)) if (item.hostCategoryId === id) item.categoryName = name;
  await ask(store.h);
  if (ends) await store.runSync();
}

const putIn = ({ items }: Store, productId: string, { id, name }: HostCategory) => Object.assign(items[productId]!, { hostCategoryId: id, categoryName: name });
const own = ({ items }: Store) => items["p-2"]!.hostCategoryId!;

const STEPS: Record<string, Step> = {
  rename: (store) => renameTo(store, own(store), freeName(store.host, NAMES.slice(1))),
  "rename back": (store) => renameTo(store, own(store), freeName(store.host, ["Burgers"])),
  "rename, the sync still to run": (store) => renameTo(store, own(store), freeName(store.host, NAMES.slice(1)), false),
  "rename refused": async (store) => {
    store.inside.refuse = true;
    await renameTo(store, own(store), freeName(store.host, NAMES.slice(1)));
    store.inside.refuse = false;
  },
  "another category takes the freed name": (store) => renameTo(store, "hc-2", freeName(store.host, ["Burgers"])),
  "a new category takes the freed name, and the item moves into it unsent": async (store) => {
    const name = freeName(store.host, ["Burgers"]);
    if (name === undefined) return;
    const category = { id: `hc-${Object.keys(store.items).length}`, name };
    store.host.push(category);
    store.items[category.id] = { ...BURGER, hostCategoryId: category.id };
    await publish(store.h, category.id);
    putIn(store, "p-2", category);
  },
  "moved to another category, unsent": async (store) => putIn(store, "p-2", store.host.find(({ id }) => id !== own(store)) ?? store.host[0]!),
  "a price that lands after a rename": async (store) => {
    store.items["p-2"]!.priceCents += 100;
    store.inside.price = async () => {
      store.tick(4 * MINUTE);
      await STEPS.rename!(store);
    };
    await publish(store.h, "p-2");
    store.inside.price = null;
  },
  publish: (store) => publish(store.h, "p-2"),
  "the category is deleted on the portal, and another item of it is published": async (store) => {
    const { h, ifood, items } = store;
    const held = ifood.merchants[MERCHANT]!;
    const at = held.findIndex(({ id }) => id === categoryRows(h).find(({ hostCategoryId }) => hostCategoryId === "hc-1")?.externalId);
    if (at < 0) return;
    held.splice(at, 1);
    items["p-1"]!.priceCents += 100;
    await publish(h, "p-1");
  },
  "the first category is deleted in the store": async (store) => {
    if (own(store) === "hc-1" || !store.host.some(({ id }) => id === "hc-1")) return;
    store.host.splice(0, 1);
    putIn(store, "p-1", store.host[0]!);
    // The host's foreign key takes the row with it.
    const rows = categoryRows(store.h);
    rows.splice(rows.findIndex(({ hostCategoryId }) => hostCategoryId === "hc-1"), 1);
  },
};

const saysMoved = async (h: Store["h"]) => (await h.engine.catalogueChanges({ clientId: TENANT, productIds: ["p-2"] })).some(({ changes }) => changes.some(({ kind }) => kind === "category"));

/** What is wrong right now, or null. */
async function wrongIn(store: Store): Promise<string | null> {
  const { h, ifood, items, isIn, sent, synced, unbound } = store;
  if (synced.wrote) return `the sync changed a kept id: ${synced.wrote}`;
  const kept = sent().categoryId;
  const row = categoryRows(h).find(({ hostCategoryId }) => hostCategoryId === own(store));
  const there = ifood.merchants[MERCHANT]!.find(({ id }) => id === isIn["p-2"]);
  const named = there?.name === items["p-2"]!.categoryName || h.memory.tables.marketplaceCatalogueCategorySync.rows[0]?.state === "SENDING";
  const settled = kept !== undefined && row?.externalId === there?.id && named;
  return !settled && (await saysMoved(unbound)) && !(await saysMoved(h)) ? `main shows the change, the list does not (kept ${kept}, in ${isIn["p-2"]})` : null;
}

async function afterSteps(start: (typeof STARTS)[number], steps: readonly string[]): Promise<string | null> {
  const store = await open(start);
  for (const name of steps) {
    store.tick(1000);
    await STEPS[name]!(store);
    const wrong = await wrongIn(store);
    if (wrong) return `${steps.join(" > ")}: after "${name}", ${wrong}`;
  }
  return null;
}

/**
 * After these steps "p-2" is published, so its id is kept; the store renames
 * its category, which is gone from the portal before the sync runs. Null when
 * the change is listed once it ran.
 */
async function afterTheSync(start: (typeof STARTS)[number], steps: readonly string[], found: { waited: number }): Promise<string | null> {
  const store = await open(start);
  const { h, ifood, isIn, unbound } = store;
  for (const name of [...steps, "publish", "rename, the sync still to run"]) {
    store.tick(1000);
    await STEPS[name]!(store);
  }
  const held = ifood.merchants[MERCHANT]!;
  held.splice(held.findIndex(({ id }) => id === isIn["p-2"]), 1);
  // The new name may be the one iFood had: main shows nothing either.
  if (!(await saysMoved(unbound))) return null;
  if (!(await saysMoved(h))) found.waited += 1;
  store.tick(1000);
  await store.runSync();
  return (await saysMoved(h)) ? null : `${steps.join(" > ")}: the sync ran, and the change is not listed`;
}

const NAMED = Object.keys(STEPS);
const PAIRS = NAMED.flatMap((a) => NAMED.map((b) => [a, b]));
const TRIPLES = PAIRS.flatMap((pair) => NAMED.map((c) => [...pair, c]));

/** The same 1,000 sequences of five steps on every run: a fixed linear congruential draw. */
function sampleOfFive(): string[][] {
  const drawn: number[] = [7684];
  while (drawn.length <= 5000) drawn.push((drawn.at(-1)! * 1_103_515_245 + 12_345) % 2_147_483_648);
  const names = drawn.slice(1).map((value) => NAMED[Math.floor((value / 2_147_483_648) * NAMED.length)]!);
  return Array.from({ length: 1000 }, (_, at) => names.slice(at * 5, at * 5 + 5));
}

describe.each(STARTS)("an item sent with no category id, its category %s", (start) => {
  it.each([["every three steps", TRIPLES], ["a sample of five steps", sampleOfFive()]])("has no id from the sync, and hides nothing main shows, after %s", async (_which, sequences) => {
    const eventLoopTurned = vi.fn();
    setImmediate(eventLoopTurned);
    const wrong: string[] = [];
    for (const steps of sequences) {
      wrong.push(...[await afterSteps(start, steps)].filter((found) => found !== null));
      // In memory every `await` is a microtask: without this the process answers vitest nothing for the whole file (FUT-8581).
      await eventLoopTurn();
    }

    expect(wrong).toEqual([]);
    expect(eventLoopTurned).toHaveBeenCalled();
  }, 60_000);

  it("is listed after the sync that finds its category deleted on the portal, its id kept by then, after every two steps", async () => {
    const found: { waited: number; unlisted: (string | null)[] } = { waited: 0, unlisted: [] };
    for (const steps of PAIRS) found.unlisted.push(await afterTheSync(start, steps, found));

    expect(found.unlisted.filter((line) => line !== null)).toEqual([]);
    // Until that sync ran, a change about to be sent is not listed.
    expect(found.waited).toBeGreaterThan(0);
  }, 60_000);
});
