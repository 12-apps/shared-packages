import type { WireJobBlueprint } from "@12-apps/wiring";

import { AFTER_LINK_BACKOFF_MS, AfterLinkRetryError, type AfterLinkJobPayload } from "../core/after-link";
import type { MarketplaceJobDeps } from "./jobs";

/** The after-link job's attempts, over about half an hour: the last one is logged, and the store stays connected. */
export const MARKETPLACE_AFTER_LINK_ATTEMPTS = 6;

/** What a marketplace must hear of a store just connected (FUT-7710). */
export const afterLink: WireJobBlueprint<AfterLinkJobPayload, MarketplaceJobDeps> = {
  name: "after-link",
  attempts: MARKETPLACE_AFTER_LINK_ATTEMPTS,
  // A minute at least: 99Food takes its settings call once a minute.
  backoff: { type: "exponential", delayMs: AFTER_LINK_BACKOFF_MS },
  handle: async (payload, deps, context) => {
    try {
      const outcome = await deps.engine.runAfterLink(payload, { attempt: context.attempt, maxAttempts: context.maxAttempts });
      if (outcome.kind === "skipped") context.logger.info(`marketplace.after-link: ${payload.provider} ${payload.clientId} skipped: ${outcome.reason}`);
    } catch (error) {
      if (error instanceof AfterLinkRetryError) context.logger.warn(`marketplace.after-link: ${error.message}`);
      throw error;
    }
  },
};
