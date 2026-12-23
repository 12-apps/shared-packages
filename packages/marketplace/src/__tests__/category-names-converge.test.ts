import { setImmediate as eventLoopTurn } from "node:timers/promises";

import { describe, expect, it, vi } from "vitest";

import type { MarketplaceHttpRequest } from "../core/adapter";
import type { CatalogueJobPayload } from "../core/catalogue-job";
import type { CatalogueItem, CatalogueSentItem } from "../core/catalogue-port";
import type { CategorySyncJobPayload } from "../core/category-sync";
import type { HostCategory } from "../core/category-sync-port";
import { BURGER, MERCHANT, ask, mount } from "./category-sync-fixture";
import { TENANT, type Harness } from "./harness";

/**
 * FUT-7684: whatever the order, iFood ends with ONE category per category of
 * the store, under the store's name. Every pair of steps (every three too),
 * from a store that never sent, one that did, and one whose last sends kept no
 * category id, one after the other and the second inside the first: as its publish read the product, and in each of
 * its iFood calls. Then the connection is on, the queue is drained and the
 * sweep has passed. A rename iFood refused, or gave no answer to for a day, is
 * left for the next publish: until then the item's list says it, at every
 * moment nothing is on its way.
 */

type Store = Awaited<ReturnType<typeof open>>;
type Step = (store: Store) => Promise<unknown>;
type Job = Harness["enqueued"][number];

const JOBS = new Set(["marketplace.catalogue", "marketplace.categories"]);
const BACKOFF_MS = 5000;
const SWEEP_EVERY_MS = 11 * 60_000;

const isRename = (request: MarketplaceHttpRequest) => request.method === "PATCH" && request.url.includes("/categories/");
const nameIn = (request: MarketplaceHttpRequest) => (JSON.parse(request.body!) as { name: string }).name;

/** One attempt of a queued job, as the host's worker makes it. */
const attemptOf = (h: Harness, job: Job, attempt: number) =>
  job.name === "marketplace.categories"
    ? h.engine.runCategorySync(job.payload as unknown as CategorySyncJobPayload, { attempt, maxAttempts: 3 })
    : h.engine.runCatalogue(job.payload as unknown as CatalogueJobPayload, { attempt, maxAttempts: 3 });

/** The host's queue: `work` makes one attempt of every job waiting, and says whether there was one; `idle`: none waits. */
function workerOf(h: Harness) {
  const tries = new Map<Job, number>();
  const running = new Set<Job>();
  const waiting = () => h.enqueued.filter((job) => JOBS.has(job.name) && (tries.get(job) ?? 0) < 3 && !running.has(job));
  const idle = () => waiting().length === 0;
  const work = async (): Promise<boolean> => {
    const jobs = waiting();
    for (const job of jobs) {
      const attempt = (tries.get(job) ?? 0) + 1;
      tries.set(job, attempt);
      running.add(job);
      const finished = await attemptOf(h, job, attempt).then(() => true, () => false);
      running.delete(job);
      if (finished) tries.set(job, 3);
    }
    return jobs.length > 0;
  };
  return { idle, work };
}

/** How the store stands before the first step. */
type Start = "never sent" | "sent" | "sent before ids were kept";

async function open(start: Start) {
  const host: HostCategory[] = [{ id: "hc-1", name: "Burgers" }, { id: "hc-2", name: "Drinks" }];
  const items: Record<string, CatalogueItem> = {
    "p-1": { ...BURGER },
    "p-2": { ...BURGER, name: "Cheeseburger" },
    "p-3": { ...BURGER, name: "Juice", categoryName: "Drinks", hostCategoryId: "hc-2" },
  };
  /** What becomes of the next rename (of every one, while `all`): refused, or its answer lost after iFood took the name, or before. */
  const lose: { next: "taken" | "not taken" | "refused" | null; all: boolean } = { next: null, all: false };
  /** Another step, fired inside the `at`-th iFood call from now. */
  const inside: { at: number; step: (() => Promise<unknown>) | null } = { at: 0, step: null };
  const created = { count: 0 };
  /** The iFood category each item is in: the one of the last `PUT /items` iFood took. */
  const isIn: Record<string, string> = {};
  const { h, ifood, during } = await mount({
    host,
    items,
    held: [],
    answer: async (request) => {
      const step = inside.at === 0 ? inside.step : null;
      if (step) inside.step = null;
      inside.at -= 1;
      await step?.();
      const held = ifood.merchants[MERCHANT]!;
      if (request.method === "POST" && request.url.endsWith("/categories")) {
        // An id iFood never gives twice, also after a category was deleted.
        created.count += 1;
        held.push({ id: `cat-${created.count}`, name: nameIn(request) });
        return { status: 201, body: JSON.stringify(held.at(-1)) };
      }
      if (request.method === "PUT" && request.url.endsWith("/items")) {
        const { categoryId, externalCode } = (JSON.parse(request.body!) as { item: { categoryId: string; externalCode: string } }).item;
        const known = held.some(({ id }) => id === categoryId);
        if (known) isIn[externalCode] = categoryId;
        return known ? null : { status: 400, body: `{"message":"category ${categoryId} not found"}` };
      }
      if (!isRename(request) || lose.next === null) return null;
      const category = held.find(({ id }) => request.url.endsWith(`/${id}`));
      const fate = lose.next;
      if (category && fate === "taken") category.name = nameIn(request);
      if (!lose.all) lose.next = null;
      if (fate === "refused") return { status: 400, body: '{"message":"no"}' };
      throw new Error("timeout");
    },
  });
  const tick = (ms: number) => {
    h.clock.at = new Date(h.clock.at.getTime() + ms);
  };
  const store = { h, ifood, host, items, isIn, lose, inside, during, tick, ...workerOf(h) };
  if (start !== "never sent") {
    for (const productId of ["p-1", "p-3"]) await send(store, productId);
    await drain(store);
  }
  if (start === "sent before ids were kept") await forgetIds(store);
  return store;
}

/** As an older release left it: no category id on what was sent, and no category row but the one a price-only publish of "p-1" makes. */
async function forgetIds(store: Pick<Store, "h" | "items" | "work" | "tick">) {
  const { marketplaceCataloguePublication: publications, marketplaceCatalogueCategory: categories } = store.h.memory.tables;
  for (const { sentItem } of publications.rows) delete (sentItem as CatalogueSentItem).categoryId;
  categories.rows.length = 0;
  store.items["p-1"] = { ...store.items["p-1"]!, priceCents: 2600 };
  store.tick(1000);
  await send(store, "p-1");
  await drain(store);
}

const send = ({ h }: Pick<Store, "h">, productId: string) => h.engine.publish({ clientId: TENANT, provider: "IFOOD", productId });

async function drain({ work, tick }: Pick<Store, "work" | "tick">) {
  while (await work()) tick(BACKOFF_MS);
}

const isMoved = ({ items }: Pick<Store, "items">) => items["p-1"]!.hostCategoryId === "hc-3";

/** The store saves the category: its products read the new name, and the host asks, as ADOPTING says. A name another category has is not taken. */
const nameIt = (name: string): Step => async ({ h, host, items }) => {
  if (host.some((category) => category.id !== "hc-1" && category.name === name)) return;
  host[0] = { id: "hc-1", name };
  for (const productId of ["p-1", "p-2"].filter((id) => items[id]!.hostCategoryId === "hc-1")) items[productId] = { ...items[productId]!, categoryName: name };
  await ask(h);
};

/** Once "Burgers" is free, a new category takes the name and "p-1" moves into it. */
const moveToFreedName: Step = async (store) => {
  const { host, items } = store;
  if (isMoved(store) || host[0]!.name === "Burgers") return;
  host.push({ id: "hc-3", name: "Burgers" });
  items["p-1"] = { ...items["p-1"]!, categoryName: "Burgers", hostCategoryId: "hc-3" };
};

const save = (enabled: boolean): Step => ({ h }) =>
  h.engine.saveIntegration({ clientId: TENANT, provider: "IFOOD", enabled, externalMerchantId: MERCHANT, autoAccept: false });

/** Sends the product and takes one attempt of whatever waits. */
const publish = (productId: string): Step => async (store) => {
  await send(store, productId);
  await store.work();
};

const syncRun: Step = async (store) => {
  await ask(store.h);
  await store.work();
};

/** A sync whose rename gets no answer; with nothing to rename now, the next one that goes out gets none. */
const answerLost = (next: "taken" | "not taken"): Step => async (store) => {
  store.lose.next = next;
  await syncRun(store);
};

/** The store renames the category and its sync runs: iFood refuses the name. */
const refused = (name: string): Step => async (store) => {
  store.lose.next = "refused";
  await nameIt(name)(store);
  await store.work();
  store.lose.next = null;
};

/** Renamed to the other name, and no answer for a day: iFood took "Lanches" without saying so, or never took "Burgers". */
const givenUp: Step = async (store) => {
  const name = store.host[0]!.name === "Burgers" ? "Lanches" : "Burgers";
  Object.assign(store.lose, { next: name === "Lanches" ? "taken" : "not taken", all: true });
  await nameIt(name)(store);
  await drain(store);
  store.tick(25 * 60 * 60_000);
  await store.h.engine.sweepOutbound();
  Object.assign(store.lose, { next: null, all: false });
};

const STEPS: Record<string, Step> = {
  rename: nameIt("Lanches"),
  "rename back": nameIt("Burgers"),
  publish: publish("p-1"),
  "first publish": publish("p-2"),
  "sync run": syncRun,
  "answer lost, name taken": answerLost("taken"),
  "answer lost, name not taken": answerLost("not taken"),
  "iFood refuses the rename": refused("Lanches"),
  "iFood refuses the rename back": refused("Burgers"),
  "no answer for 24 h, given up": givenUp,
  "a new category takes the freed name and the item moves into it": moveToFreedName,
  "connection off": save(false),
  "connection on": save(true),
  "deleted on iFood": async ({ ifood, h }) => {
    const row = h.memory.tables.marketplaceCatalogueCategory.rows.find(({ hostCategoryId }) => hostCategoryId === "hc-1");
    ifood.merchants[MERCHANT] = ifood.merchants[MERCHANT]!.filter(({ id }) => id !== row?.externalId);
  },
};

/** Steps another step falls into. */
const OUTER: Record<string, Step> = {
  publish: STEPS.publish!,
  "first publish": STEPS["first publish"]!,
  "a rename and its sync": async (store) => {
    await STEPS.rename!(store);
    await store.work();
  },
  "a rename and a publish": async (store) => {
    await STEPS.rename!(store);
    await STEPS.publish!(store);
  },
};

/** What falls into them: a step, or a whole rename and what follows it. */
const INNER = { ...OUTER, ...STEPS };

/** The connection on, every job done, and three passes of the sweep. */
async function settle(store: Store) {
  store.tick(1000);
  await save(true)(store);
  await drain(store);
  for (let pass = 0; pass < 3; pass += 1) {
    store.tick(SWEEP_EVERY_MS);
    await store.h.engine.sweepOutbound();
    await drain(store);
  }
}

const askState = ({ h }: Store) => h.memory.tables.marketplaceCatalogueCategorySync.rows[0]?.state;

/**
 * With nothing on its way, what the lists of the items get wrong: an item whose
 * category has another name on iFood must have it to send, and one whose
 * category is there under the store's name, confirmed, must not. An item whose
 * last send kept no id may have more: the words it was sent under, as a host
 * with no categories port lists them, or a move into a category iFood has as
 * another one. One state the engine cannot know is left
 * out: a category deleted on iFood's portal, which a publish finds.
 */
async function wrongInLists(store: Store): Promise<string[]> {
  const { h, ifood, items, isIn, idle } = store;
  if (!idle() || askState(store) === "SENDING") return [];
  const categories = h.memory.tables.marketplaceCatalogueCategory;
  const publications = h.memory.tables.marketplaceCataloguePublication.rows as { productId: string; sentItem: CatalogueSentItem | null }[];
  const lists = await h.engine.catalogueChanges({ clientId: TENANT, productIds: Object.keys(items) });
  return lists.flatMap(({ productId, changes }) => {
    const there = ifood.merchants[MERCHANT]!.find(({ id }) => id === isIn[productId]);
    if (!there) return [];
    const wanted = items[productId]!.categoryName;
    const unconfirmed = categories.rows.some((row) => row.externalId === there.id && row.renameSentAt !== null);
    const said = changes.some(({ kind }) => kind === "category");
    const sent = publications.find((row) => row.productId === productId)?.sentItem;
    const ownRow = categories.rows.find((row) => row.hostCategoryId === items[productId]!.hostCategoryId);
    const asSent = sent?.categoryId === undefined && (sent?.categoryName !== wanted || ownRow?.externalId !== there.id);
    const wrong = there.name === wanted ? said && !unconfirmed && !asSent : !said;
    return wrong ? [`${productId} is in ${there.name}, the store says ${wanted}, its list ${JSON.stringify(changes)}`] : [];
  });
}

/** Lets everything settle, then publishes once more: what iFood ended with that is wrong, or null. */
async function wrongIn(store: Store): Promise<string | null> {
  const found = await wrongOniFood(store);
  return found ?? (await wrongInLists(store))[0] ?? null;
}

async function wrongOniFood(store: Store): Promise<string | null> {
  const held = () => store.ifood.merchants[MERCHANT]!.map(({ name }) => name).sort();
  const wanted = store.host.map(({ name }) => name).sort();
  await settle(store);
  const settled = held();
  const [unsaid] = await wrongInLists(store);
  if (unsaid) return `settled: ${unsaid}`;
  // What iFood refused, or left unanswered, waits for a publish.
  const waits = askState(store) === "FAILED";
  // A name iFood would not free is there twice until then: the old category's, and the new one's that took it.
  const twice = new Set(settled).size < settled.length && !(waits && isMoved(store));
  if ((!waits && settled.some((name) => !wanted.includes(name))) || twice) return `settled as ${settled.join(", ")}`;
  store.tick(1000);
  // With "p-1" moved, "p-2" is what puts its old category there.
  for (const productId of isMoved(store) ? ["p-1", "p-2", "p-3"] : ["p-1", "p-3"]) await send(store, productId);
  await drain(store);
  return held().join() === wanted.join() ? null : `after a publish: ${held().join(", ")}, not ${wanted.join(", ")}`;
}

async function afterSteps(start: Start, steps: string[]): Promise<string[]> {
  const store = await open(start);
  for (const name of steps) {
    store.tick(1000);
    await STEPS[name]!(store);
    const [unsaid] = await wrongInLists(store);
    if (unsaid) return [`${steps.join(" > ")}: after "${name}", ${unsaid}`];
  }
  const wrong = await wrongIn(store);
  return wrong ? [`${steps.join(" > ")}: ${wrong}`] : [];
}

/**
 * Every sequence of `length` steps, each on a store of its own: what went
 * wrong. On an in-memory store every `await` is a microtask, so without a turn
 * of the event loop after each sequence the process answers nothing until the
 * last one, and past 60 s vitest fails the run with `Timeout calling
 * "onTaskUpdate"` although every test passed (FUT-8581).
 */
async function afterEvery(start: Start, length: number): Promise<string[]> {
  const sequences = Array.from({ length }).reduce<string[][]>((all) => all.flatMap((before) => Object.keys(STEPS).map((name) => [...before, name])), [[]]);
  const wrong: string[] = [];
  for (const steps of sequences) {
    wrong.push(...(await afterSteps(start, steps)));
    await eventLoopTurn();
  }
  return wrong;
}

/** The moment before the first call: the publish has read the product. */
const READ = -1;

/** `second` once `first` read the product, then inside each iFood call it makes: how many there were, and what went wrong. */
async function insideEach(start: Start, first: string, second: string) {
  const wrong: string[] = [];
  for (let call = READ; ; call += 1) {
    const store = await open(start);
    store.tick(1000);
    const step = () => {
      store.tick(1000);
      return INNER[second]!(store);
    };
    if (call === READ) store.during.itemsRead = step;
    else Object.assign(store.inside, { at: call, step });
    await OUTER[first]!(store);
    if (store.inside.step) return { calls: call, wrong };
    store.during.itemsRead = null;
    const found = await wrongIn(store);
    if (found) wrong.push(`${second} inside ${call === READ ? "the read" : `call ${call}`} of ${first}: ${found}`);
  }
}

/** Every step inside `first`, at each of its moments: how many calls it made in all, and what went wrong. */
async function insideOf(start: Start, first: string) {
  const found = { moments: 0, wrong: [] as string[] };
  for (const second of Object.keys(INNER)) {
    const { calls, wrong } = await insideEach(start, first, second);
    found.moments += calls;
    found.wrong.push(...wrong);
  }
  return found;
}

describe.each<Start>(["never sent", "sent", "sent before ids were kept"])("a store's menu, %s, ends with one category per category, under the store's name", (start) => {
  it("after every two steps", async () => {
    expect(await afterEvery(start, 2)).toEqual([]);
  });

  it("after every three steps", async () => {
    const eventLoopTurned = vi.fn();
    setImmediate(eventLoopTurned);

    expect(await afterEvery(start, 3)).toEqual([]);
    expect(eventLoopTurned).toHaveBeenCalled();
  }, 60_000);

  it.each(Object.keys(OUTER))("with a step inside %s, at any moment of it", async (first) => {
    const { moments, wrong } = await insideOf(start, first);

    expect(wrong).toEqual([]);
    // A store with nothing there has no name to send: its sync makes no call.
    expect(moments > 0).toBe(start !== "never sent" || first !== "a rename and its sync");
  });
});
