import type { WireJobBlueprint } from "@12-apps/wiring";

import type { CategoryRemovalJobPayload } from "../core/category-removal-port";
import { CategorySyncRetryError, type CategorySyncJobPayload } from "../core/category-sync";
import { SWEPT_JOBS } from "../core/retry-wait";
import type { MarketplaceJobDeps } from "./jobs";

/** The category job's attempts; one still owed after them is the outbound sweep's. */
export const MARKETPLACE_CATEGORIES_ATTEMPTS = 3;

/**
 * The store's categories on a marketplace: each renamed in place (FUT-7684), or
 * one pass of a removal (FUT-7685); retried on no answer.
 */
export const categories: WireJobBlueprint<CategorySyncJobPayload | CategoryRemovalJobPayload, MarketplaceJobDeps> = {
  name: "categories",
  attempts: MARKETPLACE_CATEGORIES_ATTEMPTS,
  backoff: { type: "exponential", delayMs: SWEPT_JOBS.categories.backoffMs },
  handle: async (payload, deps, context) => {
    try {
      const attempt = { attempt: context.attempt, maxAttempts: context.maxAttempts };
      const outcome = await ("removalId" in payload ? deps.engine.runCategoryRemoval(payload, attempt) : deps.engine.runCategorySync(payload, attempt));
      if (outcome.kind === "skipped") {
        context.logger.info(`marketplace.categories: ${payload.provider} ${payload.clientId} skipped: ${outcome.reason}`);
      }
    } catch (error) {
      if (error instanceof CategorySyncRetryError) context.logger.warn(`marketplace.categories: ${error.message}`);
      throw error;
    }
  },
};
