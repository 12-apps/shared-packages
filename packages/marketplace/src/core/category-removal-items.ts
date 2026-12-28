import type { CategoryItem } from "./category-removal-port";
import { CLAIM_STALE_MS } from "./catalogue-category";
import { catalogueDedupeKey, enqueueCatalogue, type CatalogueJobPayload } from "./catalogue-job";
import type { CatalogueItem } from "./catalogue-port";
import { CATALOGUE_ROW_SELECT, NO_FAILURE, catalogueTable, isLive, type CatalogueRow } from "./catalogue-store";
import type { StoredCategory } from "./category-behind";
import type { EngineContext } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * The store's own products in a category that leaves (FUT-7685): which of
 * them to send to their new category, and the send itself, which is the
 * ordinary publish of a product whose category changed.
 */

/** How long a publish that already had the category's id may take to land: the time its claim would be good for. */
export const LANDING_MS = CLAIM_STALE_MS;

export async function publicationsOf(ctx: EngineContext, { clientId, provider }: { clientId: string; provider: MarketplaceProvider }): Promise<CatalogueRow[]> {
  const table = await catalogueTable(ctx);
  return ((await table?.findMany({ where: { clientId, provider }, select: CATALOGUE_ROW_SELECT })) ?? []) as CatalogueRow[];
}

/** What the host says of these products now, by product id. */
export async function hostItemsOf(ctx: EngineContext, clientId: string, rows: readonly CatalogueRow[]): Promise<ReadonlyMap<string, CatalogueItem>> {
  if (rows.length === 0) return new Map();
  return (await ctx.ports.catalogue?.items(clientId, rows.map(({ productId }) => productId))) ?? new Map();
}

/** Publish the product again, as it is now; only while its row is still the one that was read. */
export async function publishAgain(ctx: EngineContext, row: CatalogueRow): Promise<void> {
  const requestedAt = ctx.ports.clock.now();
  const table = await catalogueTable(ctx);
  const where = { id: row.id, status: row.status, requestedAt: row.requestedAt };
  const moved = await table?.updateMany({ where, data: { status: "PUBLISHING", requestedAt, ...NO_FAILURE } });
  if (!moved?.count) return;
  const payload: CatalogueJobPayload = { clientId: row.clientId, publicationId: row.id, action: "publish" };
  await enqueueCatalogue(ctx, payload, catalogueDedupeKey(payload, requestedAt));
}

/** The category being emptied, and when it was asked. */
interface Leaving {
  externalId: string;
  hostCategoryId: string;
  requestedAt: Date;
}

/** The marketplace category the product's next publish goes into, from the rows of the store's OTHER categories; undefined when none is stored. */
function homeOf(item: CatalogueItem | undefined, stored: readonly StoredCategory[], leaving: Leaving): string | null | undefined {
  if (!item || item.hostCategoryId === leaving.hostCategoryId) return undefined;
  const isHome = (row: StoredCategory) =>
    item.hostCategoryId ? row.hostCategoryId === item.hostCategoryId : row.hostCategoryId === null && row.name === item.categoryName.trim();
  return stored.find(isHome)?.externalId;
}

/** `stuck`: on sale there, and its last send says it cannot be moved. */
type Verdict = "leave" | "wait" | "move" | "stuck";

function publishedVerdict(row: CatalogueRow, leaving: Leaving, now: Date): Verdict {
  if (row.sentItem?.categoryId === leaving.externalId || row.requestedAt < leaving.requestedAt) return "move";
  // Sent elsewhere since the ask and still listed here: the list may be behind for a while, not for good.
  return row.publishedAt !== null && now.getTime() - row.publishedAt.getTime() < LANDING_MS ? "wait" : "leave";
}

function verdictOf(row: CatalogueRow, listed: CategoryItem | undefined, leaving: Leaving, now: Date): Verdict {
  if (row.status === "PUBLISHING" || row.status === "WITHDRAWING") return "wait";
  // A publish puts an item on sale, so one the store paused, here or on the marketplace's portal, is never sent.
  if (!isLive(row) || listed?.available === false) return "leave";
  if (row.status === "PUBLISHED") return publishedVerdict(row, leaving, now);
  if (!listed) return "leave";
  return row.failedAction === "PUBLISH" && row.requestedAt < leaving.requestedAt ? "move" : "stuck";
}

/** Each of the store's publications in the category (by the last send, or by the marketplace's list), and what is due on it. */
export async function dueOn(
  ctx: EngineContext,
  { items, stored, leaving, provider, clientId }: { items: readonly CategoryItem[]; stored: readonly StoredCategory[]; leaving: Leaving; provider: MarketplaceProvider; clientId: string },
): Promise<{ row: CatalogueRow; due: Verdict }[]> {
  const listed = new Map(items.map((item) => [item.id, item]));
  const there = (row: CatalogueRow) => (row.externalId === null ? undefined : listed.get(row.externalId));
  const mine = (await publicationsOf(ctx, { clientId, provider })).filter((row) => row.sentItem?.categoryId === leaving.externalId || there(row));
  const hostItems = await hostItemsOf(ctx, clientId, mine);
  const now = ctx.ports.clock.now();
  return mine.map((row) => {
    const staysHome = homeOf(hostItems.get(row.productId), stored, leaving) === leaving.externalId;
    return { row, due: staysHome ? "leave" : verdictOf(row, there(row), leaving, now) };
  });
}
