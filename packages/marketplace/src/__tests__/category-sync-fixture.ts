import type { CatalogueJobPayload } from "../core/catalogue-job";
import type { CatalogueItem } from "../core/catalogue-port";
import type { CategorySyncJobPayload } from "../core/category-sync";
import type { HostCategory, HostCategoryPlace } from "../core/category-sync-port";
import { fakeIfood, type FakeCategory } from "./fake-ifood-categories";
import { TENANT, createHarness, type Harness } from "./harness";

/** One store on a stateful fake iFood, and the steps the category sync's tests take. */

export const FIRST = { attempt: 1, maxAttempts: 3 };
export const LAST = { attempt: 3, maxAttempts: 3 };
export const MERCHANT = "merchant-IFOOD";

export const BURGER: CatalogueItem = {
  name: "Burger",
  description: null,
  imageUrl: null,
  categoryName: "Burgers",
  hostCategoryId: "hc-1",
  priceCents: 2500,
};

export type Answer = NonNullable<Parameters<typeof fakeIfood>[1]>;

/** One store connected to iFood; `host` and `items` are read live, so a test renames in place. */
export async function mount(input: {
  host: HostCategory[];
  /** The menu's order; absent, the port does not state one. Read live, so a test reorders in place. */
  order?: HostCategoryPlace[];
  held: FakeCategory[];
  answer?: Answer;
  items?: Record<string, CatalogueItem>;
  options?: Parameters<typeof createHarness>[0];
  /** How long a write takes to show in iFood's category list; 0 by default. */
  lagMs?: number;
}) {
  const time: { now: () => number } = { now: () => 0 };
  const fake = fakeIfood({ [MERCHANT]: input.held }, input.answer, input.lagMs ? { ms: input.lagMs, now: () => time.now() } : undefined);
  const sold = input.items ?? { "p-1": { ...BURGER } };
  /** What happens once, right after the publish job read the item: what a store does while a publish is on its way. */
  const during: { itemsRead: (() => Promise<unknown>) | null } = { itemsRead: null };
  const harness = createHarness({
    http: fake.http,
    categories: { list: async () => input.host, ...(input.order ? { order: async () => [...input.order!] } : {}) },
    catalogue: {
      items: async (_clientId, ids, read) => {
        const answered = new Map(ids.flatMap((id) => (sold[id] ? [[id, { ...sold[id] }] as const] : [])));
        // Only the job reads the option groups too.
        const then = read?.optionGroups ? during.itemsRead : null;
        if (then) during.itemsRead = null;
        await then?.();
        return answered;
      },
      image: async () => null,
    },
    ...input.options,
  });
  time.now = () => harness.clock.at.getTime();
  await harness.connect("IFOOD");
  return { h: harness, ifood: fake, items: sold, during };
}

/** What the engine stored about a category in an earlier publish. */
export function stored(h: Harness, row: Record<string, unknown>) {
  h.memory.tables.marketplaceCatalogueCategory.rows.push({
    id: `cat-row-${h.memory.tables.marketplaceCatalogueCategory.rows.length}`,
    clientId: TENANT,
    provider: "IFOOD",
    hostCategoryId: null,
    externalId: null,
    claimedAt: null,
    renameSentAt: null,
    ...row,
  });
}

export const categoryRows = (h: Harness) => h.memory.tables.marketplaceCatalogueCategory.rows;

export const asks = (h: Harness) =>
  h.enqueued.filter((job) => job.name === "marketplace.categories").map((job) => job.payload as unknown as CategorySyncJobPayload);

export const latest = <T>(list: readonly T[]): T => {
  const last = list.at(-1);
  if (last === undefined) throw new Error("no job queued");
  return last;
};

export const ask = (h: Harness) => h.engine.syncCategories({ clientId: TENANT });
export const run = (h: Harness, attempt = LAST) => h.engine.runCategorySync(latest(asks(h)), attempt);

/** Publish one product and run its job. */
export async function publish(h: Harness, productId = "p-1", attempt = LAST) {
  await h.engine.publish({ clientId: TENANT, provider: "IFOOD", productId });
  const jobs = h.enqueued.filter((job) => job.name === "marketplace.catalogue");
  return h.engine.runCatalogue(latest(jobs).payload as unknown as CatalogueJobPayload, attempt);
}

/** What the store's list says a product has that iFood does not. */
export const changes = async (h: Harness, productId = "p-1") => (await h.engine.catalogueChanges({ clientId: TENANT, productIds: [productId] }))[0]?.changes;

export const stateOf = async (h: Harness) => (await h.engine.categorySyncState(TENANT))[0];
