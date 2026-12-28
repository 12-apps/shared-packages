import type { CategoryUpdates, MarketplaceCategoriesPort, MarketplaceCategorySyncDelegate } from "./category-sync-port";
import type { EngineContext, MarketplaceDb } from "./ports";

/**
 * Whether a connection's categories are renamed in place (FUT-7684), and what
 * that takes. The publish asks it too: only where the sync will do the
 * renaming does a renamed category keep its id at the next publish. Anywhere
 * else (a host that has not bound the port or composed the model, a
 * marketplace that cannot change a category) nothing would ever carry the new
 * name, so the publish finds or creates it, as before.
 */

/** The category rows' delegate, with the read of a connection's rows. */
export type CategoryRowsTable = NonNullable<MarketplaceDb["marketplaceCatalogueCategory"]> & {
  findMany(args: unknown): Promise<unknown[]>;
};

/** What the host has to have for any sync: the port and the two models. */
export interface CategorySyncHost {
  port: MarketplaceCategoriesPort;
  asks: MarketplaceCategorySyncDelegate;
  rows: CategoryRowsTable;
}

export function categorySyncHost(ctx: EngineContext, db: MarketplaceDb): CategorySyncHost | null {
  const port = ctx.ports.categories;
  const asks = db.marketplaceCatalogueCategorySync;
  const rows = db.marketplaceCatalogueCategory;
  if (!port || !asks || !rows || !rows.findMany) return null;
  return { port, asks, rows: rows as CategoryRowsTable };
}

/** The adapter's in-place update of a category, or null when the marketplace offers none. */
export function categoryUpdateOf(ctx: EngineContext, provider: string): NonNullable<CategoryUpdates["updateCategory"]> | null {
  const catalogue = ctx.registry.get(provider)?.catalogue;
  return catalogue?.mode === "push" ? (catalogue.updateCategory ?? null) : null;
}

/** What ordering a marketplace's categories takes (FUT-7686): the host's order and the adapter's two calls. */
export interface CategoryOrder {
  order: NonNullable<MarketplaceCategoriesPort["order"]>;
  positions: NonNullable<CategoryUpdates["categoryPositions"]>;
  move: NonNullable<CategoryUpdates["moveCategory"]>;
}

/** Null when either side states no order: nothing is read or moved there. */
export function categoryOrderOf(ctx: EngineContext, port: MarketplaceCategoriesPort, provider: string): CategoryOrder | null {
  const catalogue = ctx.registry.get(provider)?.catalogue;
  if (!port.order || catalogue?.mode !== "push" || !catalogue.categoryPositions || !catalogue.moveCategory) return null;
  return { order: port.order.bind(port), positions: catalogue.categoryPositions, move: catalogue.moveCategory };
}

/** Whether this marketplace's categories are renamed in place by the sync. */
export const renamesInPlace = (ctx: EngineContext, db: MarketplaceDb, provider: string): boolean =>
  categorySyncHost(ctx, db) !== null && categoryUpdateOf(ctx, provider) !== null;
