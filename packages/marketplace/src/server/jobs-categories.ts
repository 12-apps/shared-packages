import type { WireJobBlueprint } from "@12-apps/wiring";

import { CategorySyncRetryError, type CategorySyncJobPayload } from "../core/category-sync";
import { SWEPT_JOBS } from "../core/retry-wait";
import type { MarketplaceJobDeps } from "./jobs";

/** The category job's attempts; one still owed after them is the outbound sweep's. */
export const MARKETPLACE_CATEGORIES_ATTEMPTS = 3;

/** The store's category names on a marketplace (FUT-7684): each renamed in place, retried on no answer. */
export const categories: WireJobBlueprint<CategorySyncJobPayload, MarketplaceJobDeps> = {
  name: "categories",
  attempts: MARKETPLACE_CATEGORIES_ATTEMPTS,
  backoff: { type: "exponential", delayMs: SWEPT_JOBS.categories.backoffMs },
  handle: async (payload, deps, context) => {
    try {
      const outcome = await deps.engine.runCategorySync(payload, { attempt: context.attempt, maxAttempts: context.maxAttempts });
      if (outcome.kind === "skipped") {
        context.logger.info(`marketplace.categories: ${payload.provider} ${payload.clientId} skipped: ${outcome.reason}`);
      }
    } catch (error) {
      if (error instanceof CategorySyncRetryError) context.logger.warn(`marketplace.categories: ${error.message}`);
      throw error;
    }
  },
};
