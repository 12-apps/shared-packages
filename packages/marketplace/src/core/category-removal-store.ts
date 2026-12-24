import type { CategoryRemovalRow, CategoryRemovals, MarketplaceCategoryRemovalDelegate } from "./category-removal-port";
import { categorySyncHost, type CategorySyncHost } from "./category-updates";
import type { EngineContext, MarketplaceDb } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * Whether categories are removed here (FUT-7685), and what a publish asks of
 * the removals on record. Apart from the asks and the run, which import the
 * publish's own files.
 */

export interface RemovalHost extends CategorySyncHost {
  removals: MarketplaceCategoryRemovalDelegate;
}

interface Connection {
  clientId: string;
  provider: MarketplaceProvider;
}

/** The host's half: what the category sync needs, and the removals' model. Null, and everything is as before it. */
export function removalHost(ctx: EngineContext, db: MarketplaceDb): RemovalHost | null {
  const host = categorySyncHost(ctx, db);
  const removals = db.marketplaceCatalogueCategoryRemoval;
  return host && removals ? { ...host, removals } : null;
}

/** The adapter's three calls, or null when the marketplace lacks one. */
export function removalCallsOf(ctx: EngineContext, provider: string): Required<CategoryRemovals> | null {
  const catalogue = ctx.registry.get(provider)?.catalogue;
  if (catalogue?.mode !== "push") return null;
  const { categoryItems, setCategoryAvailable, deleteCategory } = catalogue;
  return categoryItems && setCategoryAvailable && deleteCategory ? { categoryItems, setCategoryAvailable, deleteCategory } : null;
}

/**
 * Whether a publish must wait for this category: it is being removed, was left
 * hidden, or is still hidden while it comes back. Not once it is off the
 * marketplace: then the publish creates it again.
 */
export async function isUnderRemoval(ctx: EngineContext, db: MarketplaceDb, { clientId, provider }: Connection, hostCategoryId: string): Promise<boolean> {
  const where = { clientId, provider, hostCategoryId, removedAt: null, OR: [{ action: "REMOVE" }, { hideSentAt: { not: null } }] };
  return Boolean(await removalHost(ctx, db)?.removals.findFirst({ where }));
}

/** The marketplace ids a find by name must not adopt: categories hidden, or about to go. */
export async function idsUnderRemoval(ctx: EngineContext, db: MarketplaceDb, { clientId, provider }: Connection): Promise<string[]> {
  const where = { clientId, provider, removedAt: null, OR: [{ state: { not: "DONE" } }, { hiddenAt: { not: null } }] };
  const rows = (await removalHost(ctx, db)?.removals.findMany({ where })) as { externalId: string }[] | undefined;
  return (rows ?? []).map(({ externalId }) => externalId);
}

/**
 * Whether the category an item was just sent into is hidden or gone by now: the
 * publish had the id from before the removal, and nobody would ask for the
 * product again. Not while another category of the store holds the id: that one
 * is on sale, and a product sent there is where it belongs.
 */
export async function isLostIn(ctx: EngineContext, { clientId, provider }: Connection, externalId: string | undefined): Promise<boolean> {
  const host = externalId ? removalHost(ctx, await ctx.ports.db()) : null;
  const where = { clientId, provider, externalId, OR: [{ removedAt: { not: null } }, { action: "REMOVE", hideSentAt: { not: null } }] };
  const lost = (await host?.removals.findFirst({ where })) as CategoryRemovalRow | null | undefined;
  if (!host || !lost) return false;
  const holders = (await host.rows.findMany({ where: { clientId, provider, externalId }, select: { hostCategoryId: true } })) as { hostCategoryId: string | null }[];
  return holders.every(({ hostCategoryId }) => !lost.removedAt && hostCategoryId === lost.hostCategoryId);
}
