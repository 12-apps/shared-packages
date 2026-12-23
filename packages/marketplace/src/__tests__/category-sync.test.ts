import { describe, expect, it, vi } from "vitest";

import type { MarketplaceAdapter } from "../core/adapter";
import type { CatalogueJobPayload } from "../core/catalogue-job";
import type { CatalogueItem, CatalogueSentItem, PushCatalogue } from "../core/catalogue-port";
import { CategorySyncRetryError, type CategorySyncJobPayload } from "../core/category-sync";
import type { HostCategory } from "../core/category-sync-port";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { MARKETPLACE_JOBS } from "../server/jobs";
import { fakeIfood, type FakeCategory } from "./fake-ifood-categories";
import { NOW, TENANT, createHarness, type Harness } from "./harness";

/**
 * The category sync (FUT-7684): the host renamed a category, and iFood's own
 * is renamed in place, never created a second time. Driven through the engine
 * and iFood's adapter against a stateful fake merchant.
 */

const FIRST = { attempt: 1, maxAttempts: 3 };
const LAST = { attempt: 3, maxAttempts: 3 };
const MERCHANT = "merchant-IFOOD";

const BURGER: CatalogueItem = {
  name: "Burger",
  description: null,
  imageUrl: null,
  categoryName: "Burgers",
  hostCategoryId: "hc-1",
  priceCents: 2500,
};

type Answer = NonNullable<Parameters<typeof fakeIfood>[1]>;

/** One store connected to iFood; `host` and `items` are read live, so a test renames in place. */
async function mount(input: {
  host: HostCategory[];
  held: FakeCategory[];
  answer?: Answer;
  items?: Record<string, CatalogueItem>;
  options?: Parameters<typeof createHarness>[0];
}) {
  const fake = fakeIfood({ [MERCHANT]: input.held }, input.answer);
  const sold = input.items ?? { "p-1": { ...BURGER } };
  const harness = createHarness({
    http: fake.http,
    categories: { list: async () => input.host },
    catalogue: {
      items: async (_clientId, ids) => new Map(ids.flatMap((id) => (sold[id] ? [[id, sold[id]] as const] : []))),
      image: async () => null,
    },
    ...input.options,
  });
  await harness.connect("IFOOD");
  return { h: harness, ifood: fake, items: sold };
}

/** What the engine stored about a category in an earlier publish. */
function stored(h: Harness, row: Record<string, unknown>) {
  h.memory.tables.marketplaceCatalogueCategory.rows.push({
    id: `cat-row-${h.memory.tables.marketplaceCatalogueCategory.rows.length}`,
    clientId: TENANT,
    provider: "IFOOD",
    hostCategoryId: null,
    externalId: null,
    claimedAt: null,
    ...row,
  });
}

const categoryRows = (h: Harness) => h.memory.tables.marketplaceCatalogueCategory.rows;

const asks = (h: Harness) =>
  h.enqueued.filter((job) => job.name === "marketplace.categories").map((job) => job.payload as unknown as CategorySyncJobPayload);

const latest = <T>(list: readonly T[]): T => {
  const last = list.at(-1);
  if (last === undefined) throw new Error("no job queued");
  return last;
};

const ask = (h: Harness) => h.engine.syncCategories({ clientId: TENANT });
const run = (h: Harness, attempt = LAST) => h.engine.runCategorySync(latest(asks(h)), attempt);

/** Publish one product and run its job. */
async function publish(h: Harness, productId = "p-1", attempt = LAST) {
  await h.engine.publish({ clientId: TENANT, provider: "IFOOD", productId });
  const jobs = h.enqueued.filter((job) => job.name === "marketplace.catalogue");
  return h.engine.runCatalogue(latest(jobs).payload as unknown as CatalogueJobPayload, attempt);
}

const stateOf = async (h: Harness) => (await h.engine.categorySyncState(TENANT))[0];

describe("a renamed category", () => {
  it("is renamed in place: one PATCH, no POST, the stored id kept, the name stored", async () => {
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: " Lanches " }], held: [{ id: "cat-1", name: "Burgers" }] });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });

    expect(await ask(h)).toEqual({ marketplaces: [{ provider: "IFOOD", outcome: "queued" }] });
    expect(await stateOf(h)).toEqual({ provider: "IFOOD", state: "SENDING", failureCode: null, failureDetail: null, requestedAt: NOW, sentAt: null, failedAt: null });
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });

    expect(ifood.patches()).toEqual([{ url: `${MERCHANT}/catalogs/cg-default/categories/cat-1`, body: { name: "Lanches" } }]);
    expect(ifood.posts()).toEqual([]);
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Lanches" }]);
    expect(categoryRows(h)).toHaveLength(1);
    expect(categoryRows(h)[0]).toMatchObject({ hostCategoryId: "hc-1", name: "Lanches", externalId: "cat-1" });
    expect(await stateOf(h)).toMatchObject({ state: "SENT", sentAt: NOW, failureCode: null });
    expect(h.published).toEqual([TENANT, TENANT]);
  });

  it("keeps the old name on the row until iFood accepts the new one", async () => {
    const names: unknown[] = [];
    const seen: { h?: Harness } = {};
    const { h } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }],
      held: [{ id: "cat-1", name: "Burgers" }],
      answer: (request) => {
        if (request.method === "PATCH" && seen.h) names.push(categoryRows(seen.h)[0]?.name);
        return null;
      },
    });
    seen.h = h;
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);

    await run(h);

    expect(names).toEqual(["Burgers"]);
  });

  it("calls nothing when the marketplace's names are already the host's, and leaves unknown categories alone", async () => {
    const { h, ifood } = await mount({
      host: [{ id: "hc-1", name: "Burgers" }, { id: "hc-new", name: "Never sent" }],
      held: [{ id: "cat-1", name: "Burgers" }, { id: "cat-2", name: "Drinks" }],
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    stored(h, { hostCategoryId: "hc-off-the-list", name: "Drinks", externalId: "cat-2" });
    stored(h, { hostCategoryId: null, name: "Outros", externalId: "cat-3" });
    await ask(h);

    expect(await run(h)).toEqual({ kind: "done", renamed: 0 });

    expect(ifood.http.requests).toEqual([]);
    expect(await stateOf(h)).toMatchObject({ state: "SENT" });
  });

  it("keeps its id in a publish that runs before the sync: the item goes into the same category, none is created", async () => {
    const { h, ifood, items } = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [{ id: "cat-1", name: "Burgers" }] });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    items["p-1"] = { ...BURGER, categoryName: "Lanches" };
    await ask(h);

    expect(await publish(h)).toMatchObject({ kind: "done" });

    expect(ifood.posts()).toEqual([]);
    expect(categoryRows(h)[0]).toMatchObject({ name: "Burgers", externalId: "cat-1" });
    await run(h);
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Lanches" }]);
  });
});

/** What iFood answers a category PATCH with, the rest of the merchant answering as it holds. */
const refusing = (id: string, status = 400): Answer => (request) =>
  request.method === "PATCH" && request.url.endsWith(`/${id}`) ? { status, body: '{"message":"name is not valid"}' } : null;

describe("a rename iFood refuses", () => {
  it("is FAILED with iFood's words, keeps the id while iFood still lists it, and creates nothing", async () => {
    const { h, ifood } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }, { id: "hc-2", name: "Bebidas" }],
      held: [{ id: "cat-1", name: "Burgers" }, { id: "cat-2", name: "Drinks" }],
      answer: refusing("cat-1"),
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    stored(h, { hostCategoryId: "hc-2", name: "Drinks", externalId: "cat-2" });
    await ask(h);

    expect(await run(h, FIRST)).toEqual({ kind: "failed", code: "REFUSED" });

    expect(await stateOf(h)).toMatchObject({ state: "FAILED", failureCode: "REFUSED", failureDetail: expect.stringContaining("name is not valid"), failedAt: NOW });
    expect(ifood.posts()).toEqual([]);
    // The refused one is left as it was; the other is still renamed.
    expect(categoryRows(h)).toMatchObject([{ name: "Burgers", externalId: "cat-1" }, { name: "Bebidas", externalId: "cat-2" }]);
  });

  it("forgets the id when iFood no longer lists the category, and creates nothing", async () => {
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [{ id: "cat-9", name: "Other" }] });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);

    expect(await run(h)).toEqual({ kind: "done", renamed: 0 });

    expect(categoryRows(h)).toMatchObject([{ name: "Burgers", externalId: null }]);
    expect(ifood.posts()).toEqual([]);
    expect(await stateOf(h)).toMatchObject({ state: "SENT" });
  });

  it.each([
    ["is not a list", 200, "{}"],
    ["is refused", 403, "{}"],
  ])("keeps the id and the first refusal when the list %s", async (_case, status, body) => {
    const { h } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }],
      held: [],
      answer: (request) => refusing("cat-1")(request) ?? (request.url.endsWith("/categories") ? { status, body } : null),
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);

    expect(await run(h)).toEqual({ kind: "failed", code: "REFUSED" });

    expect(categoryRows(h)).toMatchObject([{ externalId: "cat-1" }]);
    expect(await stateOf(h)).toMatchObject({ failureDetail: expect.stringContaining("name is not valid") });
  });
});

describe("a rename iFood does not answer", () => {
  const MINUTE = 60_000;
  const minutesLater = (minutes: number) => new Date(NOW.getTime() + minutes * MINUTE);

  /** One category behind; `down` is what iFood does to a PATCH, read live. */
  async function behind(options?: Parameters<typeof mount>[0]["options"]) {
    const outage: { answer: Answer | null } = { answer: null };
    const mounted = await mount({
      host: [{ id: "hc-1", name: "Lanches" }],
      held: [{ id: "cat-1", name: "Burgers" }],
      answer: (request) => (request.method === "PATCH" && outage.answer ? outage.answer(request) : null),
      options,
    });
    stored(mounted.h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    return { ...mounted, down: outage };
  }

  const timeout: Answer = () => {
    throw new Error("socket timeout");
  };

  it("is retried by the queue, and the retry renames it", async () => {
    const { h, ifood, down } = await behind();
    await ask(h);
    down.answer = timeout;

    await expect(run(h, FIRST)).rejects.toThrow("socket timeout");
    expect(categoryRows(h)[0]).toMatchObject({ name: "Burgers", externalId: "cat-1" });
    expect(await stateOf(h)).toMatchObject({ state: "SENDING" });

    down.answer = null;
    expect(await run(h, { attempt: 2, maxAttempts: 3 })).toEqual({ kind: "done", renamed: 1 });
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Lanches" }]);
  });

  it("waits as long as the marketplace says when that ends before the sweep", async () => {
    const wait = { ms: MINUTE };
    const ifood = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
    const catalogue = { ...(ifood.catalogue as PushCatalogue), updateCategory: async () => ({ kind: "retry" as const, reason: "later", retryAfterMs: wait.ms }) };
    const { h } = await behind({ adapters: [{ ...ifood, catalogue }] });
    await ask(h);

    await expect(run(h, FIRST)).rejects.toMatchObject({ name: "CategorySyncRetryError", retryAfterMs: MINUTE });
    wait.ms = 15 * MINUTE;
    await expect(run(h, FIRST)).rejects.toMatchObject({ name: "CategorySyncRetryError", retryAfterMs: undefined });
  });

  it("is a retry too when it refused and its list is down: whether the category is gone is not known", async () => {
    const { h } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }],
      held: [],
      answer: (request) => refusing("cat-1")(request) ?? (request.url.endsWith("/categories") ? { status: 503, body: "" } : null),
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);

    await expect(run(h, FIRST)).rejects.toMatchObject({ name: "CategorySyncRetryError" });

    expect(categoryRows(h)[0]).toMatchObject({ externalId: "cat-1" });
  });

  it.each([
    ["the rename", "/categories/cat-1", 429],
    ["the rename's token", "/categories/cat-1", 401],
    ["the read of its catalogs", "/catalogs", 503],
    ["the read of its list after a refusal", "/categories", 401],
  ])("is a retry when iFood holds back %s, and the row stays as it was", async (_case, path, status) => {
    const { h, ifood } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }],
      held: [{ id: "cat-1", name: "Burgers" }],
      answer: (request) => (request.url.endsWith(path) ? { status, body: "{}" } : path === "/categories" ? refusing("cat-1")(request) : null),
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);

    await expect(run(h, FIRST)).rejects.toBeInstanceOf(CategorySyncRetryError);

    expect(categoryRows(h)).toMatchObject([{ name: "Burgers", externalId: "cat-1" }]);
    expect(ifood.posts()).toEqual([]);
    expect(await stateOf(h)).toMatchObject({ state: "SENDING" });
  });

  it("stays owed after the last attempt, and the sweep queues it again once it is 10 minutes old", async () => {
    const { h, down } = await behind({ dedupeQueue: true });
    await ask(h);
    down.answer = timeout;
    expect(await run(h, LAST)).toEqual({ kind: "owed", reason: "socket timeout" });
    expect(await stateOf(h)).toMatchObject({ state: "SENDING" });

    h.clock.at = minutesLater(10);
    expect(await h.engine.sweepOutbound()).toMatchObject({ requeued: 0 });
    h.clock.at = minutesLater(11);
    expect(await h.engine.sweepOutbound()).toMatchObject({ requeued: 1, givenUp: 0 });

    expect(h.queued.filter((job) => job.name === "marketplace.categories")).toHaveLength(2);
    down.answer = null;
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    h.clock.at = minutesLater(30);
    expect(await h.engine.sweepOutbound()).toMatchObject({ requeued: 0 });
  });

  it("is FAILED once a day has passed, and a run that comes after does nothing", async () => {
    const { h, ifood } = await behind();
    await ask(h);

    h.clock.at = minutesLater(24 * 60 + 1);
    expect(await h.engine.sweepOutbound()).toMatchObject({ requeued: 0, givenUp: 1 });

    expect(await stateOf(h)).toMatchObject({ state: "FAILED", failureCode: "UNANSWERED", failedAt: h.clock.at });
    expect(await run(h)).toEqual({ kind: "skipped", reason: "already FAILED" });
    expect(ifood.patches()).toEqual([]);
  });

  it("is the sweep's too when the queue refused the ask", async () => {
    const { h } = await behind({ queueDown: true });

    expect(await ask(h)).toEqual({ marketplaces: [{ provider: "IFOOD", outcome: "not-queued" }] });
    expect(h.logged).toContainEqual({ level: "warn", message: expect.stringContaining("queue down") });

    h.clock.at = minutesLater(11);
    expect(await h.engine.sweepOutbound()).toMatchObject({ requeued: 1 });
  });
});

describe("two runs at once", () => {
  /** Two categories behind; `during` runs once, inside the first PATCH. */
  async function racing() {
    const gate: { during: (() => Promise<void>) | null } = { during: null };
    const host = [{ id: "hc-1", name: "Lanches" }, { id: "hc-2", name: "Bebidas" }];
    const mounted = await mount({
      host,
      held: [{ id: "cat-1", name: "Burgers" }, { id: "cat-2", name: "Drinks" }],
      answer: async (request) => {
        const { during } = gate;
        if (request.method === "PATCH") gate.during = null;
        if (request.method === "PATCH" && during) await during();
        return null;
      },
    });
    stored(mounted.h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    stored(mounted.h, { hostCategoryId: "hc-2", name: "Drinks", externalId: "cat-2" });
    return { ...mounted, host, race: gate };
  }

  it("the second waits for the first, and finds nothing left to do", async () => {
    const { h, ifood, race } = await racing();
    await ask(h);
    race.during = async () => {
      await expect(run(h, FIRST)).rejects.toThrow("another run is renaming");
      expect(await run(h, LAST)).toMatchObject({ kind: "owed" });
    };

    expect(await run(h, FIRST)).toEqual({ kind: "done", renamed: 2 });

    expect(ifood.patches()).toHaveLength(2);
    expect(await run(h, FIRST)).toEqual({ kind: "skipped", reason: "already SENT" });
  });

  it("the last name wins when the older ask finishes last", async () => {
    const { h, ifood, host, race } = await racing();
    await ask(h);
    const older = latest(asks(h));
    race.during = async () => {
      h.clock.at = new Date(NOW.getTime() + 1_000);
      host[0]!.name = "Sanduíches";
      await ask(h);
      await expect(run(h, FIRST)).rejects.toThrow("another run is renaming");
    };

    expect(await h.engine.runCategorySync(older, FIRST)).toEqual({ kind: "skipped", reason: "a newer ask replaced this one" });
    // The older run stopped at the next category, and its answer is not the newer ask's.
    expect(ifood.patches()).toHaveLength(1);
    expect(await stateOf(h)).toMatchObject({ state: "SENDING", requestedAt: h.clock.at });

    expect(await run(h, FIRST)).toEqual({ kind: "done", renamed: 2 });
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Sanduíches" }, { id: "cat-2", name: "Bebidas" }]);
    expect(categoryRows(h)).toMatchObject([{ name: "Sanduíches" }, { name: "Bebidas" }]);
  });

  it("a run that died is taken over after three minutes, not before", async () => {
    const { h } = await racing();
    await ask(h);
    h.memory.tables.marketplaceCatalogueCategorySync.rows[0]!.claimedAt = NOW;

    h.clock.at = new Date(NOW.getTime() + 3 * 60_000);
    await expect(run(h, FIRST)).rejects.toThrow("another run is renaming");
    h.clock.at = new Date(NOW.getTime() + 3 * 60_000 + 1);
    expect(await run(h, FIRST)).toEqual({ kind: "done", renamed: 2 });
  });

  it("a run whose claim was taken over stops, and leaves the ask to the one that has it", async () => {
    const { h, ifood, race } = await racing();
    await ask(h);
    const taken = new Date(NOW.getTime() + 1);
    race.during = async () => {
      h.memory.tables.marketplaceCatalogueCategorySync.rows[0]!.claimedAt = taken;
    };

    await expect(run(h, FIRST)).rejects.toThrow("another run is renaming");

    expect(ifood.patches()).toHaveLength(1);
    expect(h.memory.tables.marketplaceCatalogueCategorySync.rows[0]).toMatchObject({ state: "SENDING", claimedAt: taken });
  });

  it("waits for a publish that is creating the category under its old name, then renames it", async () => {
    const { h, ifood } = await racing();
    const row = categoryRows(h)[0]!;
    Object.assign(row, { externalId: null, claimedAt: NOW });
    await ask(h);

    await expect(run(h, FIRST)).rejects.toThrow('a publish is creating the category "Burgers"');

    Object.assign(row, { externalId: "cat-1", claimedAt: null });
    expect(await run(h, FIRST)).toEqual({ kind: "done", renamed: 2 });
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Lanches" }, { id: "cat-2", name: "Bebidas" }]);
  });
});

describe("one iFood category held by two of the host's", () => {
  it("is never renamed: the renamed one lets go of it, and its next publish gives it its own", async () => {
    const { h, ifood, items } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }, { id: "hc-2", name: "Burgers" }],
      held: [{ id: "cat-1", name: "Burgers" }],
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    stored(h, { hostCategoryId: "hc-2", name: "Burgers", externalId: "cat-1" });
    await ask(h);

    expect(await run(h)).toEqual({ kind: "done", renamed: 0 });

    expect(ifood.patches()).toEqual([]);
    expect(ifood.posts()).toEqual([]);
    expect(categoryRows(h)).toMatchObject([{ hostCategoryId: "hc-1", externalId: null }, { hostCategoryId: "hc-2", name: "Burgers", externalId: "cat-1" }]);

    items["p-1"] = { ...BURGER, categoryName: "Lanches" };
    expect(await publish(h)).toMatchObject({ kind: "done" });
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Burgers" }, { id: "cat-created-2", name: "Lanches" }]);
  });

  it("is never renamed either when the other holder is the category of the items in none", async () => {
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Diversos" }], held: [{ id: "cat-1", name: "Outros" }] });
    stored(h, { hostCategoryId: "hc-1", name: "Outros", externalId: "cat-1" });
    stored(h, { hostCategoryId: null, name: "Outros", externalId: "cat-1" });
    await ask(h);

    await run(h);

    expect(ifood.patches()).toEqual([]);
    expect(categoryRows(h)).toMatchObject([{ externalId: null }, { externalId: "cat-1" }]);
  });
});

describe("a new category under a name another one is leaving", () => {
  /** "Burgers" became "Lanches" and is not sent yet; the store made a new "Burgers". */
  async function leaving(items: Record<string, CatalogueItem>) {
    const mounted = await mount({
      host: [{ id: "hc-1", name: "Lanches" }, { id: "hc-2", name: "Burgers" }],
      held: [{ id: "cat-1", name: "Burgers" }],
      items,
    });
    stored(mounted.h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    return mounted;
  }

  it("gets an iFood category of its own, never the other one's", async () => {
    const { h, ifood } = await leaving({ "p-2": { ...BURGER, hostCategoryId: "hc-2" } });

    expect(await publish(h, "p-2")).toMatchObject({ kind: "done" });

    expect(categoryRows(h)).toMatchObject([{ externalId: "cat-1" }, { hostCategoryId: "hc-2", externalId: "cat-created-2" }]);
    await ask(h);
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Lanches" }, { id: "cat-created-2", name: "Burgers" }]);
  });

  it("does so too when an item already sent moves into it with a change of price", async () => {
    const items = { "p-1": { ...BURGER } };
    const { h, ifood } = await leaving(items);
    await publish(h);
    items["p-1"] = { ...BURGER, hostCategoryId: "hc-2", priceCents: 2600 };

    expect(await publish(h)).toMatchObject({ kind: "done" });

    expect(ifood.posts()).toHaveLength(1);
    expect(categoryRows(h)).toMatchObject([{ externalId: "cat-1" }, { hostCategoryId: "hc-2", externalId: "cat-created-2" }]);
  });
});

describe("an item iFood refuses while its category's rename is pending", () => {
  const refusedItem: Answer = (request) => (request.method === "PUT" ? { status: 400, body: '{"message":"price is not valid"}' } : null);

  it("keeps the category's id: it is still on iFood, under the old name", async () => {
    const { h, ifood } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }],
      held: [{ id: "cat-1", name: "Burgers" }],
      answer: refusedItem,
      items: { "p-1": { ...BURGER, categoryName: "Lanches" } },
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });

    expect(await publish(h)).toMatchObject({ kind: "failed", reason: "REFUSED" });

    expect(ifood.posts()).toEqual([]);
    expect(categoryRows(h)).toMatchObject([{ name: "Burgers", externalId: "cat-1" }]);
  });

  it("still lets go of an id iFood no longer has, and creates the category once", async () => {
    const { h, ifood } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }],
      held: [],
      answer: (request) => (request.body?.includes("cat-1") ? refusedItem(request) : null),
      items: { "p-1": { ...BURGER, categoryName: "Lanches" } },
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });

    expect(await publish(h)).toMatchObject({ kind: "done" });

    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-created-1", name: "Lanches" }]);
    expect(categoryRows(h)).toMatchObject([{ name: "Lanches", externalId: "cat-created-1" }]);
  });

  it("keeps the id when the list it reads is not a list", async () => {
    const { h, ifood } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }],
      held: [],
      answer: (request) => refusedItem(request) ?? (request.url.endsWith("/categories") ? { status: 200, body: "{}" } : null),
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });

    await publish(h);

    expect(ifood.posts()).toEqual([]);
    expect(categoryRows(h)).toMatchObject([{ externalId: "cat-1" }]);
  });
});

describe("an item already sent, its category renamed", () => {
  const changes = async (h: Harness) => (await h.engine.catalogueChanges({ clientId: TENANT, productIds: ["p-1"] }))[0]?.changes;
  const itemCalls = (ifood: Awaited<ReturnType<typeof mount>>["ifood"]) =>
    ifood.http.requests.filter(({ url }) => url.includes("/items")).map(({ method }) => method);

  /** Sent as "Burgers", into cat-1; then the store renamed the category. */
  async function sent(rename: Partial<CatalogueItem>) {
    const mounted = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [{ id: "cat-1", name: "Burgers" }] });
    stored(mounted.h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await publish(mounted.h);
    mounted.items["p-1"] = { ...BURGER, ...rename };
    return mounted;
  }

  it("has nothing to send, before and after the sync", async () => {
    const { h } = await sent({ categoryName: "Lanches" });
    // The same host category elsewhere: another store's row, and this store's on another marketplace.
    for (const owner of [{ clientId: "tenant-2" }, { provider: "OTHER" }]) stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-9", ...owner });

    expect(await changes(h)).toEqual([]);
    await ask(h);
    await run(h);
    expect(await changes(h)).toEqual([]);
  });

  it("goes out as its new price alone, and still has nothing to send after it", async () => {
    const { h, ifood } = await sent({ categoryName: "Lanches", priceCents: 2600 });
    expect(await changes(h)).toEqual([{ kind: "price", from: 2500, to: 2600 }]);

    expect(await publish(h)).toMatchObject({ kind: "done" });

    expect(itemCalls(ifood)).toEqual(["PUT", "PATCH"]);
    expect(h.memory.tables.marketplaceCataloguePublication.rows[0]).toMatchObject({ sentItem: { categoryName: "Lanches", categoryId: "cat-1" } });
    expect(await changes(h)).toEqual([]);
  });

  it("has its category to send when it moved to another one", async () => {
    const { h } = await sent({ categoryName: "Drinks", hostCategoryId: "hc-2" });
    stored(h, { hostCategoryId: "hc-2", name: "Drinks", externalId: "cat-2" });

    expect(await changes(h)).toEqual([{ kind: "category", from: "Burgers", to: "Drinks" }]);
  });

  it("has its category to send when the last send kept no category id", async () => {
    const { h } = await sent({ categoryName: "Lanches" });
    delete (h.memory.tables.marketplaceCataloguePublication.rows[0]!.sentItem as CatalogueSentItem).categoryId;

    expect(await changes(h)).toEqual([{ kind: "category", from: "Burgers", to: "Lanches" }]);
  });

  it("reads no category row while no category's name changed", async () => {
    const { h } = await sent({ priceCents: 2600 });
    const read = vi.spyOn(h.memory.tables.marketplaceCatalogueCategory, "findMany");

    await changes(h);

    expect(read).not.toHaveBeenCalled();
  });
});

const ifoodAdapter = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });

/** iFood's adapter under another provider's name, with the catalogue half given. */
const marketplace = (provider: string, catalogue: MarketplaceAdapter["catalogue"]): MarketplaceAdapter => ({ ...ifoodAdapter, provider, catalogue });

describe("a marketplace that cannot rename a category", () => {
  it("answers unsupported, whether it takes pushes or reads the menu, and nothing is asked of it", async () => {
    const adapters = [
      marketplace("PULLY", { mode: "pull", menuDocument: () => ({}), notifyMenuChanged: async () => ({ kind: "accepted" }) }),
      marketplace("PUSHY", { ...(ifoodAdapter.catalogue as PushCatalogue), updateCategory: undefined }),
      marketplace("NO_CATALOGUE", undefined),
      ifoodAdapter,
    ];
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [], options: { adapters } });
    for (const provider of ["PULLY", "PUSHY", "NO_CATALOGUE"]) await h.connect(provider);

    expect(await ask(h)).toEqual({
      marketplaces: [
        { provider: "IFOOD", outcome: "queued" },
        { provider: "NO_CATALOGUE", outcome: "unsupported" },
        { provider: "PULLY", outcome: "unsupported" },
        { provider: "PUSHY", outcome: "unsupported" },
      ],
    });

    expect(asks(h)).toMatchObject([{ provider: "IFOOD" }]);
    expect(await h.engine.categorySyncState(TENANT)).toMatchObject([{ provider: "IFOOD" }]);
    expect(ifood.http.requests).toEqual([]);
  });

  it("fails an ask left from when it could, and calls nothing", async () => {
    const adapters = [marketplace("PUSHY", { ...(ifoodAdapter.catalogue as PushCatalogue), updateCategory: undefined })];
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [], options: { adapters: [ifoodAdapter, ...adapters] } });
    await h.connect("PUSHY");
    h.memory.tables.marketplaceCatalogueCategorySync.rows.push({ id: "left", clientId: TENANT, provider: "PUSHY", state: "SENDING", requestedAt: NOW, claimedAt: null });

    const outcome = await h.engine.runCategorySync({ clientId: TENANT, provider: "PUSHY", requestedAt: NOW.toISOString() }, LAST);

    expect(outcome).toEqual({ kind: "failed", code: "NOT_CONNECTED" });
    expect(ifood.http.requests).toEqual([]);
  });
});

describe("a host that has not bound the port", () => {
  it("asks for nothing, and a renamed category is found or created by its new name, as before", async () => {
    const { h, ifood, items } = await mount({ host: [], held: [{ id: "cat-1", name: "Burgers" }], options: { categories: undefined } });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });

    expect(await ask(h)).toEqual({ marketplaces: [] });
    expect(await h.engine.categorySyncState(TENANT)).toEqual([]);
    const left: CategorySyncJobPayload = { clientId: TENANT, provider: "IFOOD", requestedAt: NOW.toISOString() };
    expect(await h.engine.runCategorySync(left, LAST)).toMatchObject({ kind: "skipped" });
    items["p-1"] = { ...BURGER, categoryName: "Lanches" };
    await publish(h);

    expect(asks(h)).toEqual([]);
    expect(ifood.posts()).toHaveLength(1);
    expect(categoryRows(h)).toMatchObject([{ name: "Lanches", externalId: "cat-created-2" }]);
  });
});

describe("another store's categories, and another marketplace's of the same store", () => {
  it("are never touched, whatever ids they share", async () => {
    const adapters = [ifoodAdapter, marketplace("OTHER", ifoodAdapter.catalogue)];
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [{ id: "cat-1", name: "Burgers" }], options: { adapters } });
    await h.connect("OTHER");
    await h.engine.saveIntegration({
      clientId: "tenant-2",
      provider: "IFOOD",
      enabled: true,
      externalMerchantId: "merchant-2",
      autoAccept: false,
      credentials: { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null },
    });
    for (const other of ["merchant-OTHER", "merchant-2"]) ifood.merchants[other] = [{ id: "cat-1", name: "Burgers" }];
    const row = { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" };
    for (const owner of [{}, { provider: "OTHER" }, { clientId: "tenant-2" }]) stored(h, { ...row, ...owner });
    await ask(h);
    await h.engine.syncCategories({ clientId: "tenant-2" });
    const mine = asks(h).find((job) => job.clientId === TENANT && job.provider === "IFOOD")!;

    expect(await h.engine.runCategorySync(mine, LAST)).toEqual({ kind: "done", renamed: 1 });

    expect(ifood.patches().map(({ url }) => url)).toEqual([`${MERCHANT}/catalogs/cg-default/categories/cat-1`]);
    expect(categoryRows(h).map(({ name }) => name)).toEqual(["Lanches", "Burgers", "Burgers"]);
    const states = [...(await h.engine.categorySyncState(TENANT)), ...(await h.engine.categorySyncState("tenant-2"))];
    expect(states.map(({ provider, state }) => [provider, state])).toEqual([["IFOOD", "SENT"], ["OTHER", "SENDING"], ["IFOOD", "SENDING"]]);
  });

  it("asks only the marketplace named, when one is", async () => {
    const { h } = await mount({ host: [], held: [], options: { adapters: [ifoodAdapter, marketplace("OTHER", ifoodAdapter.catalogue)] } });
    await h.connect("OTHER");

    expect(await h.engine.syncCategories({ clientId: TENANT, provider: "OTHER" })).toEqual({ marketplaces: [{ provider: "OTHER", outcome: "queued" }] });
  });
});

describe("the ask", () => {
  it("is a skipped run once it was answered", async () => {
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [{ id: "cat-1", name: "Burgers" }] });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);
    await run(h);

    expect(await run(h, FIRST)).toEqual({ kind: "skipped", reason: "already SENT" });

    expect(ifood.patches()).toHaveLength(1);
  });

  const integration = (h: Harness) => h.memory.tables.marketplaceIntegration.rows[0]!;

  it.each([
    ["with no merchant", { externalMerchantId: null }],
    ["with no credentials", { credentials: "" }],
  ])("is not recorded on a connection %s", async (_case, broken) => {
    const { h } = await mount({ host: [], held: [] });
    Object.assign(integration(h), broken);

    expect(await ask(h)).toEqual({ marketplaces: [{ provider: "IFOOD", outcome: "not-connected" }] });

    expect(await h.engine.categorySyncState(TENANT)).toEqual([]);
    expect(asks(h)).toEqual([]);
  });

  it.each([
    ["NOT_CONNECTED", "was disconnected", { archivedAt: NOW }],
    ["CREDENTIALS", "lost its credentials", { credentials: "" }],
  ])("is FAILED as %s when the store %s before the run", async (code, _case, broken) => {
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [{ id: "cat-1", name: "Burgers" }] });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);
    Object.assign(integration(h), broken);

    expect(await run(h)).toEqual({ kind: "failed", code });

    expect(await stateOf(h)).toMatchObject({ state: "FAILED", failureCode: code, failureDetail: null, failedAt: NOW });
    expect(ifood.patches()).toEqual([]);
    expect(categoryRows(h)).toMatchObject([{ name: "Burgers", externalId: "cat-1" }]);
  });

  it("is retried with what was thrown when that is not an Error", async () => {
    const { h } = await mount({ host: [], held: [], options: { categories: { list: () => Promise.reject("host is down") } } });
    await ask(h);

    expect(await run(h, LAST)).toEqual({ kind: "owed", reason: "host is down" });
  });

  it("is not recorded, and has no state, on a host that has not run the migration", async () => {
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [] });
    delete (h.memory.db as { marketplaceCatalogueCategorySync?: unknown }).marketplaceCatalogueCategorySync;

    expect(await ask(h)).toEqual({ marketplaces: [] });
    expect(await h.engine.categorySyncState(TENANT)).toEqual([]);
    expect(ifood.http.requests).toEqual([]);
  });

  it("leaves a category iFood never had to its next publish, and one with a blank name as it is", async () => {
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Lanches" }, { id: "hc-2", name: " " }], held: [{ id: "cat-2", name: "Drinks" }] });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: null });
    stored(h, { hostCategoryId: "hc-2", name: "Drinks", externalId: "cat-2" });
    await ask(h);

    expect(await run(h)).toEqual({ kind: "done", renamed: 0 });

    expect([...ifood.patches(), ...ifood.posts()]).toEqual([]);
    expect(categoryRows(h)).toMatchObject([{ name: "Burgers", externalId: null }, { name: "Drinks", externalId: "cat-2" }]);
  });
});

describe("the categories job", () => {
  const payload: CategorySyncJobPayload = { clientId: TENANT, provider: "IFOOD", requestedAt: NOW.toISOString() };
  const logger = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });

  it("has three attempts, and hands the engine the ask and the attempt it is on", async () => {
    expect(MARKETPLACE_JOBS.blueprints.categories).toMatchObject({ name: "categories", attempts: 3, backoff: { type: "exponential" } });
    const engine = { runCategorySync: vi.fn(async () => ({ kind: "skipped", reason: "already SENT" })) };
    const log = logger();

    await MARKETPLACE_JOBS.blueprints.categories.handle(payload, { engine } as never, { runId: "r", attempt: 2, maxAttempts: 3, logger: log });

    expect(engine.runCategorySync.mock.calls).toEqual([[payload, { attempt: 2, maxAttempts: 3 }]]);
    const line = `marketplace.categories: IFOOD ${TENANT} skipped: already SENT`;
    expect(log.info).toHaveBeenCalledWith(line);
  });

  it("throws what the engine throws, so the queue retries with the wait iFood named", async () => {
    const owed = new CategorySyncRetryError("Burgers: 429", 20_000);
    const log = logger();

    await expect(
      MARKETPLACE_JOBS.blueprints.categories.handle(payload, { engine: { runCategorySync: () => Promise.reject(owed) } } as never, { runId: "r", attempt: 1, maxAttempts: 3, logger: log }),
    ).rejects.toBe(owed);
    expect(log.warn).toHaveBeenCalledWith("marketplace.categories: Burgers: 429");
  });
});
