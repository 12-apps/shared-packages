import type { OutboundResult } from "./adapter";
import type { CategoryCallContext, CategoryUpdateResult } from "./category-sync-port";
import type { CategorySyncFailureCode, CategorySyncJobPayload, CategorySyncRunOutcome } from "./category-sync";
import type { OutboundAttempt } from "./outbound";
import type { MarketplaceProvider } from "./types";

/**
 * The vocabulary of a category's removal (FUT-7685, `./category-removal.ts`):
 * what an adapter may offer, the engine's own table, and what a host asks and
 * reads. Codes, never a sentence: the host renders them.
 */

/** One item a marketplace category holds. */
export interface CategoryItem {
  /** The marketplace's id: a publication's `externalId` when the engine sent it. */
  id: string;
  /** On sale there now; false for a paused one. */
  available: boolean;
}

/** `listed` only for an answer that was understood whole; `gone` when the marketplace no longer has the category. */
export type CategoryItemsResult = { kind: "listed"; items: CategoryItem[] } | { kind: "gone" } | Exclude<OutboundResult, { kind: "accepted" }>;

/** What a push marketplace that can lose a category offers, part of `PushCatalogue`: all three, or no category is removed there. */
export interface CategoryRemovals {
  /** OPTIONAL. Every item in ONE category, paused ones included. An answer not understood is `refused`, never an empty list. */
  categoryItems?(ctx: CategoryCallContext, externalId: string): Promise<CategoryItemsResult>;
  /** OPTIONAL. Hide ONE category from buyers, or show it again. */
  setCategoryAvailable?(ctx: CategoryCallContext, externalId: string, available: boolean): Promise<CategoryUpdateResult>;
  /** OPTIONAL. Delete ONE category, for good. Called only after its item list was read empty. */
  deleteCategory?(ctx: CategoryCallContext, externalId: string): Promise<CategoryUpdateResult>;
}

/** The host's `marketplace_catalogue_category_removals` delegate (migration `20261224120000_marketplace_catalogue_category_removals`). */
export interface MarketplaceCategoryRemovalDelegate {
  findFirst(args: unknown): Promise<unknown>;
  findMany(args: unknown): Promise<unknown[]>;
  create(args: unknown): Promise<unknown>;
  updateMany(args: unknown): Promise<{ count: number }>;
}

/** What the store last asked for: the category off the marketplace, or back. */
export type CategoryRemovalAction = "REMOVE" | "RESTORE";

/**
 * Why a REMOVE that is DONE left the category there.
 * - `SHARED`: another of the store's categories holds the same marketplace category.
 * - `ITEMS_ON_SALE`: it holds an item on sale that the engine did not send (made on the marketplace's portal), so it is as it was.
 * - `ITEMS_LEFT`: it is hidden, and holds paused items, which a delete would lose.
 */
export type CategoryKeptCode = "SHARED" | "ITEMS_ON_SALE" | "ITEMS_LEFT";

/**
 * Why an ask is FAILED: the category sync's codes, and
 * - `ITEMS_NOT_MOVED`: a product still on sale there could not be sent to its new category (its publication says why).
 * - `ITEMS_UNREADABLE`: the category's item list was refused or not understood, so nothing was hidden or deleted.
 */
export type CategoryRemovalFailureCode = CategorySyncFailureCode | "ITEMS_NOT_MOVED" | "ITEMS_UNREADABLE";

export interface CategoryRemovalRow {
  id: string;
  clientId: string;
  provider: MarketplaceProvider;
  hostCategoryId: string;
  externalId: string;
  /** The category's name when its removal was asked. */
  name: string;
  action: CategoryRemovalAction;
  state: "SENDING" | "DONE" | "FAILED";
  keptCode: CategoryKeptCode | null;
  failureCode: CategoryRemovalFailureCode | null;
  failureDetail: string | null;
  requestedAt: Date;
  claimedAt: Date | null;
  hideSentAt: Date | null;
  hiddenAt: Date | null;
  removedAt: Date | null;
  failedAt: Date | null;
}

/** Where one category's removal stands on one marketplace, for the screen. */
export type CategoryRemovalView = Omit<CategoryRemovalRow, "id" | "clientId" | "claimedAt" | "hideSentAt">;

export interface CategoryRemovalInput {
  clientId: string;
  hostCategoryId: string;
  /** Only this marketplace; absent, every one that holds the category. */
  provider?: string;
}

/** `not-queued`: recorded, and the sweep queues it. `unsupported`: the marketplace cannot lose a category. */
export interface CategoryRemovalResult {
  marketplaces: { provider: MarketplaceProvider; outcome: "queued" | "not-queued" | "unsupported" }[];
}

/** The removal's payload on the `marketplace.categories` job. */
export interface CategoryRemovalJobPayload extends CategorySyncJobPayload {
  removalId: string;
  action: CategoryRemovalAction;
}

/** What one run did. */
export type CategoryRemovalRunOutcome =
  | Extract<CategorySyncRunOutcome, { kind: "skipped" | "owed" }>
  /** A step is on its way (products moving, a hide just sent): a later run goes on. */
  | { kind: "waiting"; reason: string }
  | { kind: "done"; ended: "REMOVED" | "RESTORED" | CategoryKeptCode }
  | { kind: "failed"; code: CategoryRemovalFailureCode };

/** The engine's removal half (`MarketplaceEngine` extends it). */
export interface MarketplaceCategoryRemovalEngine {
  /**
   * A category left the store's menu (archived or deleted): take it off each
   * marketplace that has it. Call it once the host's change is committed, and
   * again before a purge deletes the category's row. A host without the port
   * or the models gets an empty list.
   */
  removeCategory(input: CategoryRemovalInput): Promise<CategoryRemovalResult>;
  /** The category is back in the store's menu: cancel its removal, or undo it. */
  restoreCategory(input: CategoryRemovalInput): Promise<CategoryRemovalResult>;
  /** Where each removal stands, newest first, as recorded: no call goes out. */
  categoryRemovals(clientId: string): Promise<CategoryRemovalView[]>;
  /** One pass of a removal or a restore (the `marketplace.categories` job's body when the payload has a `removalId`). */
  runCategoryRemoval(payload: CategoryRemovalJobPayload, attempt: OutboundAttempt): Promise<CategoryRemovalRunOutcome>;
}
