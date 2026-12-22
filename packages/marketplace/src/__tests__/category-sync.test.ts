import { describe, expect, it } from "vitest";

import type { CatalogueJobPayload } from "../core/catalogue-job";
import type { CatalogueItem, PushCatalogue } from "../core/catalogue-port";
import type { CategorySyncJobPayload } from "../core/category-sync";
import type { HostCategory } from "../core/category-sync-port";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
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
  const ifood = fakeIfood({ [MERCHANT]: input.held }, input.answer);
  const items = input.items ?? { "p-1": { ...BURGER } };
  const h = createHarness({
    http: ifood.http,
    categories: { list: async () => input.host },
    catalogue: {
      items: async (_clientId, ids) => new Map(ids.flatMap((id) => (items[id] ? [[id, items[id]] as const] : []))),
      image: async () => null,
    },
    ...input.options,
  });
  await h.connect("IFOOD");
  return { h, ifood, items };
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
    const down: { answer: Answer | null } = { answer: null };
    const mounted = await mount({
      host: [{ id: "hc-1", name: "Lanches" }],
      held: [{ id: "cat-1", name: "Burgers" }],
      answer: (request) => (request.method === "PATCH" && down.answer ? down.answer(request) : null),
      options,
    });
    stored(mounted.h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    return { ...mounted, down };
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

describe("the ask", () => {
  it("is a skipped run once it was answered", async () => {
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [{ id: "cat-1", name: "Burgers" }] });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);
    await run(h);

    expect(await run(h, FIRST)).toEqual({ kind: "skipped", reason: "already SENT" });

    expect(ifood.patches()).toHaveLength(1);
  });
});
