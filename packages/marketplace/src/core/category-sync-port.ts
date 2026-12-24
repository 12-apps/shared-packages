import type { AdapterCallContext, OutboundResult } from "./adapter";
import type { CategoryRemovals, MarketplaceCategoryRemovalDelegate } from "./category-removal-port";

/**
 * The seams of the category sync (FUT-7684, `./category-sync.ts`): what the
 * host answers, what an adapter may offer, and the engine's own table.
 */

/** One of the store's categories, as the host has it now. */
export interface HostCategory {
  /** The host's id: the `hostCategoryId` its items state. */
  id: string;
  name: string;
}

/** The host's half: its live categories (archived and deleted ones left out), in the menu's order. */
export interface MarketplaceCategoriesPort {
  list(clientId: string): Promise<readonly HostCategory[]>;
}

/** Part of `MarketplacePorts`. */
export interface MarketplaceCategoryPorts {
  /**
   * OPTIONAL (FUT-7684): the store's categories, read when the sync runs.
   * Bound, a category the host renames keeps its marketplace id and is renamed
   * in place by `syncCategories`; the host must then call it on every rename.
   * Absent, a renamed category is found or created under its new name at the
   * next publish, as before this port.
   */
  categories?: MarketplaceCategoriesPort;
}

/** What one category call is handed: the outbound context and the store's merchant id. */
export interface CategoryCallContext extends AdapterCallContext {
  externalMerchantId: string;
}

/**
 * A category update's answer. `gone`: the marketplace no longer has the
 * category (the store deleted it there), so its id is worth nothing.
 */
export type CategoryUpdateResult = OutboundResult | { kind: "gone" };

/** What a push marketplace that can change a category offers, part of `PushCatalogue`. */
export interface CategoryUpdates extends CategoryRemovals {
  /** OPTIONAL. Change ONE category in place, by its marketplace id. Never creates one. */
  updateCategory?(ctx: CategoryCallContext, externalId: string, change: { name: string }): Promise<CategoryUpdateResult>;
}

/** The host's `marketplace_catalogue_category_syncs` delegate (migration `20261222120000_marketplace_catalogue_category_syncs`). */
export interface MarketplaceCategorySyncDelegate {
  findFirst(args: unknown): Promise<unknown>;
  findMany(args: unknown): Promise<unknown[]>;
  upsert(args: unknown): Promise<unknown>;
  updateMany(args: unknown): Promise<{ count: number }>;
}

/** The category half of `MarketplaceDb`. */
export interface MarketplaceCategoryDb {
  /** OPTIONAL: the marketplace's category ids, found or created once per host category. */
  marketplaceCatalogueCategory?: {
    findFirst(args: unknown): Promise<unknown>;
    /** OPTIONAL in the type (FUT-7684): the sync reads a connection's rows; absent, no category is renamed in place. */
    findMany?(args: unknown): Promise<unknown[]>;
    create(args: unknown): Promise<unknown>;
    updateMany(args: unknown): Promise<{ count: number }>;
  };
  /** OPTIONAL (FUT-7684): the last ask's state per marketplace. */
  marketplaceCatalogueCategorySync?: MarketplaceCategorySyncDelegate;
  /** OPTIONAL (FUT-7685): the categories leaving a marketplace. Absent, none is ever hidden or deleted there. */
  marketplaceCatalogueCategoryRemoval?: MarketplaceCategoryRemovalDelegate;
}
