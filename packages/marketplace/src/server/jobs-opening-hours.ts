import type { WireJobBlueprint } from "@12-apps/wiring";

import { OpeningHoursRetryError, type OpeningHoursJobPayload } from "../core/opening-hours";
import type { MarketplaceJobDeps } from "./jobs";

/** The opening-hours job's attempts: the last one stamps FAILED. */
export const MARKETPLACE_OPENING_HOURS_ATTEMPTS = 3;

/** The store's week on a marketplace (FUT-7394): one send, retried on no answer. */
export const openingHours: WireJobBlueprint<OpeningHoursJobPayload, MarketplaceJobDeps> = {
  name: "opening-hours",
  attempts: MARKETPLACE_OPENING_HOURS_ATTEMPTS,
  // Short: the owner waits on the Horários screen for the line to say it went.
  backoff: { type: "exponential", delayMs: 10_000 },
  handle: async (payload, deps, context) => {
    try {
      const outcome = await deps.engine.runOpeningHours(payload, { attempt: context.attempt, maxAttempts: context.maxAttempts });
      if (outcome.kind === "skipped") {
        context.logger.info(`marketplace.opening-hours: ${payload.provider} ${payload.clientId} skipped: ${outcome.reason}`);
      }
    } catch (error) {
      if (error instanceof OpeningHoursRetryError) context.logger.warn(`marketplace.opening-hours: ${error.message}`);
      throw error;
    }
  },
};
