import { describe, expect, it, vi } from "vitest";

import type { MarketplaceAdapter } from "../core/adapter";
import type { PushCatalogue } from "../core/catalogue-port";
import type { HostCategory, HostCategoryPlace } from "../core/category-sync-port";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { BURGER, FIRST, LAST, MERCHANT, ask, asks, categoryRows, latest, mount, publish, run, stateOf, stored, type Answer } from "./category-sync-fixture";
import type { FakeCategory } from "./fake-ifood-categories";
import { NOW, TENANT, type Harness } from "./harness";

/**
 * The menu's category order on iFood (FUT-7686): the store's categories are
 * dealt the positions they already hold, in the host's order, and only the ones
 * that differ are sent. Driven through the engine and iFood's adapter against a
 * stateful fake merchant that, as measured, makes no room for a moved category.
 */

const NAMES = { a: "Burgers", b: "Drinks", c: "Desserts" } as const;
type Key = keyof typeof NAMES;
const HOST: HostCategory[] = Object.entries(NAMES).map(([id, name]) => ({ id: `hc-${id}`, name }));
const places = (...keys: Key[]): HostCategoryPlace[] => keys.map((key) => `hc-${key}`);
const category = (key: Key, index?: number): FakeCategory => ({ id: `cat-${key}`, name: NAMES[key], ...(index === undefined ? {} : { index }) });
const portal = (id: string, index: number): FakeCategory => ({ id, name: `Portal ${id}`, index });

/** A store whose categories a, b and c are on iFood, at the positions given. */
async function store(input: { order: HostCategoryPlace[]; held: FakeCategory[]; answer?: Answer; options?: Parameters<typeof mount>[0]["options"]; lagMs?: number }) {
  const mounted = await mount({ host: HOST, ...input });
  for (const key of Object.keys(NAMES) as Key[]) {
    if (input.held.some(({ id }) => id === `cat-${key}`)) stored(mounted.h, { hostCategoryId: `hc-${key}`, name: NAMES[key], externalId: `cat-${key}` });
  }
  return mounted;
}

/** The wait between a pass's writes, or its first read, and the read that believes them. */
const SETTLE_MS = 3_000;

const THREE = () => [category("a", 2), category("b", 3), category("c", 4)];

/** Every category's position on the fake merchant, by id. */
const positions = (held: readonly FakeCategory[]) => Object.fromEntries(held.map(({ id, index }) => [id, index]));

const sent = (patches: { url: string; body: unknown }[]) => patches.map(({ url, body }) => [url.split("/").at(-1), body]);

const listReads = (ifood: { http: { requests: { method: string; url: string }[] } }) =>
  ifood.http.requests.filter(({ method, url }) => method === "GET" && url.endsWith("/categories")).length;

const refuse = (status: number, message: string) => ({ status, body: JSON.stringify({ message }) });

const isList = (request: { method: string; url: string }) => request.method === "GET" && request.url.endsWith("/categories");

async function reorder(h: Harness) {
  await ask(h);
  return run(h);
}

describe("a reorder of the menu's categories", () => {
  it("sends only the categories whose position changed, and reads the list again before it is SENT", async () => {
    const { h, ifood } = await store({ order: places("a", "c", "b"), held: THREE() });

    expect(await reorder(h)).toEqual({ kind: "done", renamed: 0, moved: 2 });

    expect(sent(ifood.patches())).toEqual([["cat-c", { index: 3 }], ["cat-b", { index: 4 }]]);
    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 2, "cat-b": 4, "cat-c": 3 });
    expect(listReads(ifood)).toBe(2);
    expect(h.waits).toEqual([SETTLE_MS]);
    expect(ifood.posts()).toEqual([]);
    expect(ifood.http.requests.some(({ url }) => url.includes("/items"))).toBe(false);
    expect(await stateOf(h)).toMatchObject({ state: "SENT", failureCode: null });
  });

  it("reverses them all, leaving the middle one where it is", async () => {
    const { h, ifood } = await store({ order: places("c", "b", "a"), held: THREE() });

    expect(await reorder(h)).toMatchObject({ moved: 2 });

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 4, "cat-b": 3, "cat-c": 2 });
  });

  it("writes nothing when iFood already has the order, whatever its ranks", async () => {
    const { h, ifood } = await store({ order: places("a", "b", "c"), held: [category("c", 40), category("a", 7), category("b", 9)] });

    expect(await reorder(h)).toEqual({ kind: "done", renamed: 0, moved: 0 });

    expect(ifood.patches()).toEqual([]);
    expect([listReads(ifood), h.waits]).toEqual([2, [SETTLE_MS]]);
    expect(await stateOf(h)).toMatchObject({ state: "SENT" });
  });

  it("renames and moves in one run", async () => {
    const { h, ifood } = await store({ order: places("b", "a"), held: [{ id: "cat-a", name: "Old", index: 2 }, category("b", 3)] });
    categoryRows(h)[0]!.name = "Old";

    expect(await reorder(h)).toEqual({ kind: "done", renamed: 1, moved: 2 });

    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-a", name: "Burgers", index: 3 }, { id: "cat-b", name: "Drinks", index: 2 }]);
  });

  it("puts the category of the items in none where the host says, by the name they go under", async () => {
    const { h, ifood } = await store({
      order: [...places("a", "b"), { uncategorised: "Outros" }],
      held: [{ id: "cat-none", name: "Outros", index: 2 }, category("a", 3), category("b", 4)],
    });
    stored(h, { hostCategoryId: null, name: "Outros", externalId: "cat-none" });

    await reorder(h);

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 2, "cat-b": 3, "cat-none": 4 });
  });

  it("leaves out what the host does not list and what iFood does not have", async () => {
    const { h, ifood } = await store({ order: places("c", "b", "a"), held: [category("a", 2), category("b", 3), portal("cat-combo", 4)] });
    stored(h, { hostCategoryId: "hc-c", name: "Desserts", externalId: "cat-deleted-on-the-portal" });
    stored(h, { hostCategoryId: "hc-combos", name: "Combos", externalId: "cat-combo" });

    await reorder(h);

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 3, "cat-b": 2, "cat-combo": 4 });
  });
});

describe("categories made on iFood's portal", () => {
  it("keep their positions, between the store's own", async () => {
    const { h, ifood } = await store({ order: places("c", "b", "a"), held: [category("a", 2), portal("p-1", 3), category("b", 4), portal("p-2", 5), category("c", 6)] });

    await reorder(h);

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 6, "p-1": 3, "cat-b": 4, "p-2": 5, "cat-c": 2 });
    expect(sent(ifood.patches()).map(([id]) => id)).toEqual(["cat-c", "cat-a"]);
  });
});

describe("positions that are equal or missing", () => {
  it("are repaired among the store's own, skipping the ones others hold", async () => {
    const { h, ifood } = await store({ order: places("a", "b", "c"), held: [category("a", 2), category("b", 2), portal("p-1", 3), category("c")] });

    await reorder(h);

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 2, "cat-b": 4, "p-1": 3, "cat-c": 5 });
  });

  it("move the store's category off a position a portal one holds", async () => {
    const { h, ifood } = await store({ order: places("a", "b"), held: [category("a", 3), portal("p-1", 3), category("b", 6)] });

    await reorder(h);

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 6, "p-1": 3, "cat-b": 7 });
  });

  it.each([
    ["from 1 when the list states none", [], { "cat-a": 2, "cat-b": 1 }],
    ["after the others' when it states none of the store's", [portal("p-1", 5)], { "p-1": 5, "cat-a": 7, "cat-b": 6 }],
  ])("are numbered %s", async (_when, others, expected) => {
    const { h, ifood } = await store({ order: places("b", "a"), held: [...others, category("a"), category("b")] });

    await reorder(h);

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual(expected);
  });
});

describe("a list iFood does not give", () => {
  it.each([
    ["is down", refuse(500, "down")],
    ["is only a part", { status: 206, body: JSON.stringify(THREE()) }],
    ["has a next page", { status: 200, body: JSON.stringify({ data: THREE(), next: "p2" }) }],
    ["has a row with no id", { status: 200, body: JSON.stringify([...THREE(), { name: "?" }]) }],
    ["has a position that is no whole number", { status: 200, body: JSON.stringify([{ id: "cat-a", index: "1" }]) }],
    ["is not JSON", { status: 200, body: "<html>" }],
  ])("when it %s, sends nothing and leaves the ask to be retried", async (_how, answered) => {
    const { h, ifood } = await store({ order: places("c", "b", "a"), held: THREE(), answer: (request) => (isList(request) ? answered : null) });
    await ask(h);

    await expect(run(h, FIRST)).rejects.toThrow(/category order/);

    expect(ifood.patches()).toEqual([]);
    expect(await stateOf(h)).toMatchObject({ state: "SENDING" });
  });

  it("when it refuses, is FAILED with its words", async () => {
    const { h, ifood } = await store({ order: places("c", "b", "a"), held: THREE(), answer: (request) => (isList(request) ? refuse(403, "no access") : null) });

    expect(await reorder(h)).toEqual({ kind: "failed", code: "REFUSED" });

    expect(ifood.patches()).toEqual([]);
    expect(await stateOf(h)).toMatchObject({ state: "FAILED", failureDetail: expect.stringContaining("no access") });
  });
});

describe("a move iFood refuses", () => {
  it("does not hold back the others, shows iFood's words, and goes through when asked again", async () => {
    let refusing = true;
    const { h, ifood } = await store({
      order: places("c", "a", "b"),
      held: THREE(),
      answer: (request) => (refusing && request.method === "PATCH" && request.url.endsWith("/cat-a") ? refuse(400, "index not allowed") : null),
    });

    expect(await reorder(h)).toEqual({ kind: "failed", code: "REFUSED" });
    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 2, "cat-b": 4, "cat-c": 2 });
    expect(await stateOf(h)).toMatchObject({ state: "FAILED", failureDetail: expect.stringContaining("index not allowed") });

    refusing = false;
    expect(await reorder(h)).toMatchObject({ kind: "done" });
    const after = positions(ifood.merchants[MERCHANT]!);
    expect([after["cat-c"]! < after["cat-a"]!, after["cat-a"]! < after["cat-b"]!]).toEqual([true, true]);
  });

  it("of a category iFood no longer has forgets its id and goes on", async () => {
    const held = THREE();
    const { h, ifood } = await store({
      order: places("c", "b", "a"),
      held,
      answer: (request) => {
        if (request.method !== "PATCH" || !request.url.endsWith("/cat-c")) return null;
        held.splice(held.findIndex(({ id }) => id === "cat-c"), 1);
        return refuse(404, "category not found");
      },
    });

    expect(await reorder(h)).toMatchObject({ kind: "done", moved: 1 });

    expect(categoryRows(h).find((row) => row.hostCategoryId === "hc-c")).toMatchObject({ externalId: null });
    expect(ifood.merchants[MERCHANT]!.map(({ id }) => id)).toEqual(["cat-a", "cat-b"]);
  });
});

describe("a move iFood does not answer", () => {
  /** The `PATCH` of category a gets no answer while the test says iFood is down. */
  const silentWhile =
    (outage: { down: boolean }): Answer =>
    (request) => {
      if (outage.down && request.method === "PATCH" && request.url.endsWith("/cat-a")) throw new Error("socket timeout");
      return null;
    };

  it("is retried by the queue, and the retry converges on the order", async () => {
    const outage = { down: true };
    const { h, ifood } = await store({ order: places("c", "b", "a"), held: THREE(), answer: silentWhile(outage) });
    await ask(h);
    await expect(run(h, FIRST)).rejects.toThrow("socket timeout");

    outage.down = false;
    expect(await run(h, FIRST)).toMatchObject({ kind: "done" });

    const after = positions(ifood.merchants[MERCHANT]!);
    expect([after["cat-c"]! < after["cat-b"]!, after["cat-b"]! < after["cat-a"]!]).toEqual([true, true]);
  });

  it("is the sweep's after the last attempt", async () => {
    const outage = { down: true };
    const { h, ifood } = await store({ order: places("c", "b", "a"), held: THREE(), answer: silentWhile(outage), options: { dedupeQueue: true } });
    await ask(h);
    expect(await run(h, LAST)).toMatchObject({ kind: "owed" });

    outage.down = false;
    h.clock.at = new Date(NOW.getTime() + 11 * 60_000);
    expect(await h.engine.sweepOutbound()).toMatchObject({ requeued: 1 });
    expect(await run(h)).toMatchObject({ kind: "done" });

    expect(positions(ifood.merchants[MERCHANT]!)).toMatchObject({ "cat-c": 2, "cat-b": 3 });
  });
});

describe("a category that comes later", () => {
  const newItem = { "p-1": { ...BURGER, categoryName: "Desserts", hostCategoryId: "hc-c" } };

  it("takes its place: the publish that creates it asks", async () => {
    const { h, ifood } = await mount({ host: HOST, order: places("a", "c", "b"), held: [category("a", 2), category("b", 3)], items: newItem });
    stored(h, { hostCategoryId: "hc-a", name: "Burgers", externalId: "cat-a" });
    stored(h, { hostCategoryId: "hc-b", name: "Drinks", externalId: "cat-b" });

    await publish(h);
    expect(asks(h)).toHaveLength(1);
    expect(await run(h)).toMatchObject({ kind: "done" });

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 2, "cat-b": 4, "cat-created-3": 3 });
  });

  it("asks nothing on a host that states no order", async () => {
    const { h } = await mount({ host: HOST, held: [], items: newItem });

    await publish(h);

    expect(asks(h)).toEqual([]);
  });

  const removal = { id: "r-1", clientId: TENANT, provider: "IFOOD", hostCategoryId: "hc-b", externalId: "cat-b", action: "REMOVE", state: "SENDING", removedAt: null, emptySince: null };

  it("is skipped while it is under removal, and ordered again once restored", async () => {
    const { h, ifood } = await store({ order: places("b", "c", "a"), held: THREE(), options: { categoryRemoval: true } });
    h.memory.tables.marketplaceCatalogueCategoryRemoval.rows.push({ ...removal });

    await reorder(h);
    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 4, "cat-b": 3, "cat-c": 2 });

    // Restored: its removal is gone, and the next pass puts it back in its place.
    ifood.merchants[MERCHANT]!.find(({ id }) => id === "cat-b")!.index = 9;
    h.memory.tables.marketplaceCatalogueCategoryRemoval.rows.length = 0;
    h.clock.at = new Date(h.clock.at.getTime() + 1_000);
    await reorder(h);
    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 9, "cat-b": 2, "cat-c": 4 });
    expect(await stateOf(h)).toMatchObject({ state: "SENT" });
  });
});

describe("a category list that is behind the writes", () => {
  const after = (h: Harness, ms: number) => {
    h.clock.at = new Date(h.clock.at.getTime() + ms);
  };

  it("does not lose an order undone two seconds later", async () => {
    const order = places("c", "b", "a");
    const { h, ifood } = await store({ order, held: THREE(), lagMs: 1_400 });
    await reorder(h);

    after(h, 1_000);
    order.splice(0, order.length, ...places("a", "b", "c"));
    await reorder(h);

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 2, "cat-b": 3, "cat-c": 4 });
  });

  it("is read again when nothing differs: an undo that stopped a run mid-way", async () => {
    const order = places("c", "b", "a");
    const race: { during?: () => Promise<unknown> } = {};
    const { h, ifood } = await store({
      order,
      held: THREE(),
      lagMs: 1_400,
      answer: async (request) => {
        const during = request.method === "PATCH" ? race.during : undefined;
        if (during) {
          race.during = undefined;
          await during();
        }
        return null;
      },
    });
    await ask(h);
    const older = latest(asks(h));
    race.during = async () => {
      order.splice(0, order.length, ...places("a", "b", "c"));
      after(h, 100);
      await ask(h);
    };

    expect(await h.engine.runCategorySync(older, FIRST)).toMatchObject({ kind: "skipped" });
    expect(await run(h)).toMatchObject({ kind: "done" });

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 2, "cat-b": 3, "cat-c": 4 });
    expect(await stateOf(h)).toMatchObject({ state: "SENT" });
  });

  /** A publish has just created the category wanted first; the list does not show it yet. */
  async function justCreated(lagMs: number) {
    const items = { "p-1": { ...BURGER, categoryName: "Desserts", hostCategoryId: "hc-c" } };
    const mounted = await mount({ host: HOST, order: places("c", "a", "b"), held: [category("a", 2), category("b", 3)], items, lagMs });
    stored(mounted.h, { hostCategoryId: "hc-a", name: "Burgers", externalId: "cat-a" });
    stored(mounted.h, { hostCategoryId: "hc-b", name: "Drinks", externalId: "cat-b" });
    await publish(mounted.h);
    return mounted;
  }

  const ORDERED = { "cat-a": 3, "cat-b": 4, "cat-created-3": 2 };

  it("orders a category just created, though the list does not show it yet", async () => {
    const { h, ifood } = await justCreated(1_400);

    expect(await run(h)).toMatchObject({ kind: "done" });

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual(ORDERED);
  });

  it("keeps the id of one the list shows later than the wait, and the retry ends the send", async () => {
    const { h, ifood } = await justCreated(5_000);

    await expect(run(h, FIRST)).rejects.toThrow("iFood still shows another order");
    expect(categoryRows(h).find((row) => row.hostCategoryId === "hc-c")).toMatchObject({ externalId: "cat-created-3" });

    expect(await run(h, FIRST)).toMatchObject({ kind: "done" });
    expect(positions(ifood.merchants[MERCHANT]!)).toEqual(ORDERED);
  });

  it("forgets a category no read shows after every wait, and orders the rest: it was deleted on the portal", async () => {
    const { h, ifood } = await store({ order: places("c", "b", "a"), held: [category("a", 2), category("b", 3)] });
    stored(h, { hostCategoryId: "hc-c", name: "Desserts", externalId: "cat-c" });

    expect(await reorder(h)).toEqual({ kind: "done", renamed: 0, moved: 2 });

    expect(h.waits).toEqual([SETTLE_MS, SETTLE_MS, SETTLE_MS]);
    expect(listReads(ifood)).toBe(4);
    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 3, "cat-b": 2 });
    expect(categoryRows(h).find((row) => row.hostCategoryId === "hc-c")).toMatchObject({ externalId: null });
    expect(await stateOf(h)).toMatchObject({ state: "SENT" });

    await reorder(h);
    expect([listReads(ifood), h.waits.length]).toEqual([6, 4]);
  });

  it("waits on the process's own timer where the host's clock states no sleep", async () => {
    const { h } = await store({ order: places("a", "b", "c"), held: THREE(), options: { processSleep: true } });
    await ask(h);
    vi.useFakeTimers();
    try {
      const ended = run(h);
      const done = vi.fn();
      void ended.then(done);
      await vi.advanceTimersByTimeAsync(SETTLE_MS - 1);
      expect(done).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(await ended).toMatchObject({ kind: "done" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("is never SENT while iFood still shows another order, after three rounds of writes", async () => {
    const taken = { status: 200, body: "{}" };
    const { h, ifood } = await store({ order: places("c", "b", "a"), held: THREE(), answer: (request) => (request.method === "PATCH" ? taken : null) });
    await ask(h);

    await expect(run(h, FIRST)).rejects.toThrow("category order: iFood still shows another order");

    expect([ifood.patches().length, listReads(ifood), h.waits.length]).toEqual([6, 4, 3]);
    expect(await stateOf(h)).toMatchObject({ state: "SENDING" });
  });
});

describe("two asks and two runs", () => {
  it("the order saved while a run is sending wins: that run stops", async () => {
    const order = places("c", "b", "a");
    const race: { during?: () => Promise<unknown> } = {};
    const { h, ifood } = await store({
      order,
      held: THREE(),
      answer: async (request) => {
        const during = request.method === "PATCH" ? race.during : undefined;
        if (during) {
          race.during = undefined;
          await during();
        }
        return null;
      },
    });
    await ask(h);
    const older = latest(asks(h));
    race.during = async () => {
      order.splice(0, order.length, ...places("b", "a", "c"));
      h.clock.at = new Date(NOW.getTime() + 1_000);
      await ask(h);
    };

    expect(await h.engine.runCategorySync(older, FIRST)).toMatchObject({ kind: "skipped" });
    expect(ifood.patches()).toHaveLength(1);

    await run(h);
    const after = positions(ifood.merchants[MERCHANT]!);
    expect([after["cat-b"]! < after["cat-a"]!, after["cat-a"]! < after["cat-c"]!]).toEqual([true, true]);
  });

  it("an ask that comes with the last move ends the run before its wait", async () => {
    const race: { during?: () => Promise<unknown> } = {};
    const { h } = await store({
      order: places("c", "b", "a"),
      held: THREE(),
      answer: async (request) => {
        if (request.method === "PATCH" && request.url.endsWith("/cat-a")) await race.during?.();
        return null;
      },
    });
    await ask(h);
    const older = latest(asks(h));
    race.during = async () => {
      h.clock.at = new Date(NOW.getTime() + 1_000);
      await ask(h);
    };

    expect(await h.engine.runCategorySync(older, FIRST)).toMatchObject({ kind: "skipped" });
    expect(h.waits).toEqual([]);
  });

  it("the second run waits for the first", async () => {
    const { h, ifood } = await store({ order: places("c", "b", "a"), held: THREE() });
    await ask(h);

    const ended = await Promise.allSettled([run(h, FIRST), run(h, FIRST)]);

    expect(ended.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(ifood.patches()).toHaveLength(2);
  });
});

const ifoodAdapter = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
const catalogue = ifoodAdapter.catalogue as PushCatalogue;
const marketplace = (provider: string, over: Partial<PushCatalogue>): MarketplaceAdapter => ({ ...ifoodAdapter, provider, catalogue: { ...catalogue, ...over } });

describe("what a marketplace asks, and what iFood lacks", () => {
  const limited = async () => ({ kind: "retry" as const, reason: "asked again too soon", retryAfterMs: 30_000 });

  it.each([["categoryPositions"], ["moveCategory"]] as const)("waits as long as %s asks", async (call) => {
    const adapters = [marketplace("IFOOD", { [call]: limited })];
    const { h } = await store({ order: places("c", "b", "a"), held: THREE(), options: { adapters } });
    await ask(h);

    await expect(run(h, FIRST)).rejects.toMatchObject({ retryAfterMs: 30_000 });
  });

  it("is FAILED for a merchant with no delivery catalog", async () => {
    const { h, ifood } = await store({ order: places("c", "b", "a"), held: THREE(), answer: (request) => (request.url.endsWith("/catalogs") ? { status: 200, body: "[]" } : null) });

    expect(await reorder(h)).toEqual({ kind: "failed", code: "REFUSED" });

    expect(ifood.patches()).toEqual([]);
  });

  it("does not take a category called Outros for the items in none", async () => {
    const { h, ifood } = await store({ order: [{ uncategorised: " Outros " }, "hc-a"], held: [category("a", 2), { id: "cat-none", name: "Outros", index: 3 }, portal("cat-named", 4)] });
    stored(h, { hostCategoryId: "hc-z", name: "Outros", externalId: "cat-named" });
    stored(h, { hostCategoryId: null, name: "Outros", externalId: "cat-none" });

    await reorder(h);

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 3, "cat-none": 2, "cat-named": 4 });
  });
});

describe("another store, and another connection of the same store", () => {
  it("are not read into this one's order", async () => {
    const adapters = [ifoodAdapter, marketplace("OTHER", {})];
    const { h, ifood } = await store({ order: places("b", "a"), held: [category("a", 2), category("b", 3)], options: { adapters } });
    await h.connect("OTHER");
    const other = [category("a", 2), category("b", 3)];
    ifood.merchants["merchant-OTHER"] = other;
    for (const owner of [{ provider: "OTHER" }, { clientId: "tenant-2" }]) stored(h, { hostCategoryId: "hc-a", name: "Burgers", externalId: "cat-b", ...owner });

    await h.engine.syncCategories({ clientId: TENANT, provider: "IFOOD" });
    await run(h);

    expect(positions(ifood.merchants[MERCHANT]!)).toEqual({ "cat-a": 3, "cat-b": 2 });
    expect(positions(other)).toEqual({ "cat-a": 2, "cat-b": 3 });
    expect(ifood.patches().every(({ url }) => url.startsWith(`${MERCHANT}/`))).toBe(true);
  });
});

describe("where no order can be sent", () => {
  it("a host with no order in its port calls nothing for a reorder", async () => {
    const { h, ifood } = await mount({ host: HOST, held: THREE() });
    stored(h, { hostCategoryId: "hc-a", name: "Burgers", externalId: "cat-a" });

    expect(await reorder(h)).toEqual({ kind: "done", renamed: 0 });

    expect(ifood.http.requests).toEqual([]);
  });

  it.each([["categoryPositions"], ["moveCategory"]] as const)("an adapter with no %s only renames", async (missing) => {
    const adapters = [marketplace("IFOOD", { [missing]: undefined })];
    const { h, ifood } = await store({ order: places("c", "b", "a"), held: THREE(), options: { adapters } });

    expect(await reorder(h)).toEqual({ kind: "done", renamed: 0 });

    expect(ifood.http.requests).toEqual([]);
  });
});
