import type { JobsContribution, WireJobBlueprint } from "@12-apps/wiring";

import type { MarketplaceEngine } from "../core/engine";
import { CatalogueRetryError, type CatalogueJobPayload } from "../core/catalogue-job";
import { AcknowledgeRetryError, type AcknowledgeJobPayload } from "../core/acknowledge";
import { FetchOrderRetryError, type FetchOrderJobPayload } from "../core/fetch-order";
import { CancellationReasonsRetryError, type CancellationReasonsJobPayload } from "../core/order-reasons";
import { OutboundRetryError } from "../core/outbound";
import type { OutboundJobPayload } from "../core/outbound-queue";
import { AvailabilityRetryError } from "../core/pause-job";
import { DisputeAnswerRetryError, type DisputeAnswerJobPayload } from "../core/dispute-job";
import type { AvailabilityJobPayload } from "../core/pause-store";
import { OpeningHoursRetryError, type OpeningHoursJobPayload } from "../core/opening-hours";

/**
 * The engine's jobs, declared here because every number in them is the
 * engine's knowledge, not a host's:
 *
 * - `expire-acceptances`, every minute: the unit being measured is minutes (a
 *   default window is five), so a coarser tick would make "expired" mean
 *   anywhere from five to twenty.
 * - `reconcile-inbox`, every five minutes: nothing races a deadline here, and
 *   each pass re-runs real ingestion work; the engine's attempt bound retires
 *   a payload that will never succeed.
 * - `outbound`, on demand: one call to a marketplace, three attempts with
 *   backoff. Its idempotency is the ROW's (the engine re-reads it), never the
 *   queue's dedupe alone.
 * - `fetch-order`, on demand: one GET of an order a marketplace's event only
 *   announced (`orderToFetch`), then the one ingest path. Three attempts with
 *   backoff; the reconciliation sweep re-queues a row still owed.
 * - `acknowledge`, on demand: tells the marketplace a store's recorded events
 *   were received (FUT-5984, iFood). Three attempts with backoff; the
 *   reconcile pass re-queues a store still owing some.
 * - `cancellation-reasons`, on demand: reads one order's own cancellation
 *   reasons once, after its ingest (FUT-5984, iFood). Three attempts; the
 *   static list stays the fallback.
 * - `catalogue`, on demand: one publish or withdraw of one product on one
 *   marketplace's catalogue (FUT-4768). Three attempts with backoff; the
 *   last one stamps FAILED with a failure code.
 * - `outbound-sweep`, every five minutes: re-queues every call a row still
 *   owes (a PENDING request, an accept with no confirm stamp, a catalogue
 *   publish or withdraw on its way) once it is older than the job's own retry
 *   span, so a refused enqueue or a dead process loses nothing.
 * - `availability`, on demand: brings one marketplace in line with the host's
 *   last pause or resume ask for one store (FUT-4851). Three attempts with
 *   backoff; the last one stamps FAILED with a failure code.
 * - `dispute-answer`, on demand: sends one store's answer to a buyer's
 *   dispute (FUT-6099). Three attempts with backoff; the last gives the
 *   answer back OPEN, and the outbound sweep re-queues one still owed.
 * - `opening-hours`, on demand: replaces one store's week on one
 *   marketplace with the week the host has at send time (FUT-7394). Three
 *   attempts with backoff; the last one stamps FAILED `UNANSWERED`, and the
 *   host offers to send again (no sweep: a newer save asks again).
 * - `availability-sweep`, every five minutes: resumes a pause past its
 *   `until` (the host stopped renewing it), re-queues an ask still owed, and
 *   gives up on one older than a day.
 *
 * What stays the host's: whether to run them at all, on which runtime, and the
 * lease implementation. A host with no worker declines `jobs` in writing.
 *
 * Bound with `{ engine }`, these arrive at a runner as
 * `marketplace.expire-acceptances`, `marketplace.reconcile-inbox`,
 * `marketplace.outbound`, `marketplace.fetch-order`, `marketplace.acknowledge`,
 * `marketplace.cancellation-reasons`, `marketplace.catalogue`,
 * `marketplace.outbound-sweep`, `marketplace.availability`,
 * `marketplace.availability-sweep`, `marketplace.link-check`,
 * `marketplace.dispute-answer`, `marketplace.opening-hours` and `marketplace.events-poll`.
 */

/** What the host closes over at bind time: the mounted engine. */
export interface MarketplaceJobDeps {
  engine: Pick<
    MarketplaceEngine,
    | "expireLapsed"
    | "retryable"
    | "reprocess"
    | "runOutbound"
    | "runFetchOrder"
    | "runAcknowledge"
    | "sweepAcknowledgements"
    | "pollEvents"
    | "runCancellationReasons"
    | "runCatalogue"
    | "sweepOutbound"
    | "runAvailability"
    | "sweepAvailability"
    | "sweepLinks"
    | "runDisputeAnswer"
    | "runOpeningHours"
  >;
}

/** The single-flight queue name (`@12-apps/jobs`' `SWEEP_QUEUE`), as a literal. */
export const MARKETPLACE_SWEEP_QUEUE = "sweeps";

/** How long one sweep pass may hold its name. */
const SWEEP_LEASE_MS = 5 * 60_000;

/** The outbound job's attempts: the last one stamps the failure. */
export const MARKETPLACE_OUTBOUND_ATTEMPTS = 3;

const expireAcceptances: WireJobBlueprint<void, MarketplaceJobDeps> = {
  name: "expire-acceptances",
  queue: MARKETPLACE_SWEEP_QUEUE,
  concurrency: 1,
  schedule: { pattern: "* * * * *", timezone: "UTC" },
  // Never retried by the queue: the next tick re-finds everything from the rows.
  attempts: 1,
  lease: { ttlMs: SWEEP_LEASE_MS },
  handle: async (_payload, deps, context) => {
    const result = await deps.engine.expireLapsed();
    if (result.expired === 0) return;
    context.logger.info(
      `marketplace.expire-acceptances: expired ${result.expired} order(s) across ${result.tenants} tenant(s).`,
    );
  },
};

const reconcileInbox: WireJobBlueprint<void, MarketplaceJobDeps> = {
  name: "reconcile-inbox",
  queue: MARKETPLACE_SWEEP_QUEUE,
  concurrency: 1,
  schedule: { pattern: "*/5 * * * *", timezone: "UTC" },
  attempts: 1,
  lease: { ttlMs: SWEEP_LEASE_MS },
  handle: async (_payload, deps, context) => {
    const pending = await deps.engine.retryable();
    let ingested = 0;
    // One event's failure never wedges the batch: `reprocess` never throws.
    for (const event of pending) {
      const outcome = await deps.engine.reprocess(event);
      if (outcome.kind === "ingested") ingested += 1;
    }
    // The events still owed an acknowledgment are re-queued, one job per store (FUT-5984).
    const { requeued } = await deps.engine.sweepAcknowledgements();
    if (pending.length === 0 && requeued === 0) return;
    context.logger.info(
      `marketplace.reconcile-inbox: re-ran ${pending.length} stored delivery(ies), ${ingested} became order(s); ` +
        `re-queued the acknowledgment of ${requeued} store(s).`,
    );
  },
};

const outbound: WireJobBlueprint<OutboundJobPayload, MarketplaceJobDeps> = {
  name: "outbound",
  attempts: MARKETPLACE_OUTBOUND_ATTEMPTS,
  backoff: { type: "exponential", delayMs: 30_000 },
  handle: async (payload, deps, context) => {
    try {
      const outcome = await deps.engine.runOutbound(payload, {
        attempt: context.attempt,
        maxAttempts: context.maxAttempts,
      });
      if (outcome.kind === "skipped") {
        context.logger.info(`marketplace.outbound: ${payload.action} ${payload.orderId} skipped: ${outcome.reason}`);
      }
    } catch (error) {
      if (error instanceof OutboundRetryError) context.logger.warn(`marketplace.outbound: ${error.message}`);
      throw error;
    }
  },
};

/** The fetch job's attempts: the last one settles the inbox row FAILED. */
export const MARKETPLACE_FETCH_ORDER_ATTEMPTS = 3;

const fetchOrder: WireJobBlueprint<FetchOrderJobPayload, MarketplaceJobDeps> = {
  name: "fetch-order",
  attempts: MARKETPLACE_FETCH_ORDER_ATTEMPTS,
  // Short: an order waiting for its body is on the store's acceptance clock.
  backoff: { type: "exponential", delayMs: 5_000 },
  handle: async (payload, deps, context) => {
    try {
      const outcome = await deps.engine.runFetchOrder(payload, {
        attempt: context.attempt,
        maxAttempts: context.maxAttempts,
      });
      if (outcome.kind === "skipped") {
        context.logger.info(`marketplace.fetch-order: inbox ${payload.inboxId} skipped: ${outcome.reason}`);
      }
    } catch (error) {
      if (error instanceof FetchOrderRetryError) context.logger.warn(`marketplace.fetch-order: ${error.message}`);
      throw error;
    }
  },
};

/** The acknowledgment's attempts: the last one leaves the events owed, for the reconcile pass. */
const MARKETPLACE_ACKNOWLEDGE_ATTEMPTS = 3;

const acknowledge: WireJobBlueprint<AcknowledgeJobPayload, MarketplaceJobDeps> = {
  name: "acknowledge",
  attempts: MARKETPLACE_ACKNOWLEDGE_ATTEMPTS,
  backoff: { type: "exponential", delayMs: 10_000 },
  handle: async (payload, deps, context) => {
    try {
      const outcome = await deps.engine.runAcknowledge(payload, { attempt: context.attempt, maxAttempts: context.maxAttempts });
      if (outcome.kind === "skipped") context.logger.info(`marketplace.acknowledge: ${payload.provider} ${payload.clientId} skipped: ${outcome.reason}`);
    } catch (error) {
      if (error instanceof AcknowledgeRetryError) context.logger.warn(`marketplace.acknowledge: ${error.message}`);
      throw error;
    }
  },
};

/** The reasons read's attempts: the last one leaves the static list in place. */
const MARKETPLACE_CANCELLATION_REASONS_ATTEMPTS = 3;

const cancellationReasons: WireJobBlueprint<CancellationReasonsJobPayload, MarketplaceJobDeps> = {
  name: "cancellation-reasons",
  attempts: MARKETPLACE_CANCELLATION_REASONS_ATTEMPTS,
  backoff: { type: "exponential", delayMs: 10_000 },
  handle: async (payload, deps, context) => {
    try {
      const outcome = await deps.engine.runCancellationReasons(payload, { attempt: context.attempt, maxAttempts: context.maxAttempts });
      if (outcome.kind === "skipped") context.logger.info(`marketplace.cancellation-reasons: ${payload.orderId} skipped: ${outcome.reason}`);
    } catch (error) {
      if (error instanceof CancellationReasonsRetryError) context.logger.warn(`marketplace.cancellation-reasons: ${error.message}`);
      throw error;
    }
  },
};

/** The catalogue job's attempts: the last one stamps FAILED. */
const MARKETPLACE_CATALOGUE_ATTEMPTS = 3;

const catalogue: WireJobBlueprint<CatalogueJobPayload, MarketplaceJobDeps> = {
  name: "catalogue",
  attempts: MARKETPLACE_CATALOGUE_ATTEMPTS,
  // Short: a person is watching the switch say "sending".
  backoff: { type: "exponential", delayMs: 10_000 },
  handle: async (payload, deps, context) => {
    try {
      const outcome = await deps.engine.runCatalogue(payload, {
        attempt: context.attempt,
        maxAttempts: context.maxAttempts,
      });
      if (outcome.kind === "skipped") {
        context.logger.info(`marketplace.catalogue: ${payload.action} ${payload.publicationId} skipped: ${outcome.reason}`);
      }
    } catch (error) {
      if (error instanceof CatalogueRetryError) context.logger.warn(`marketplace.catalogue: ${error.message}`);
      throw error;
    }
  },
};

const outboundSweep: WireJobBlueprint<void, MarketplaceJobDeps> = {
  name: "outbound-sweep",
  queue: MARKETPLACE_SWEEP_QUEUE,
  concurrency: 1,
  schedule: { pattern: "*/5 * * * *", timezone: "UTC" },
  attempts: 1,
  lease: { ttlMs: SWEEP_LEASE_MS },
  handle: async (_payload, deps, context) => {
    const result = await deps.engine.sweepOutbound();
    const idle = result.requeued + result.givenUp + result.timedOut + result.catalogueRequeued === 0;
    if (idle) return;
    context.logger.info(
      `marketplace.outbound-sweep: re-queued ${result.requeued} call(s) and ${result.catalogueRequeued} catalogue ` +
        `call(s), timed out ${result.timedOut} cancellation request(s), gave up on ${result.givenUp}.`,
    );
  },
};

/** The availability job's attempts: the last one stamps FAILED. */
export const MARKETPLACE_AVAILABILITY_ATTEMPTS = 3;

const availability: WireJobBlueprint<AvailabilityJobPayload, MarketplaceJobDeps> = {
  name: "availability",
  attempts: MARKETPLACE_AVAILABILITY_ATTEMPTS,
  // Short: a store is open on the marketplace while the kitchen is paused.
  backoff: { type: "exponential", delayMs: 10_000 },
  handle: async (payload, deps, context) => {
    try {
      const outcome = await deps.engine.runAvailability(payload, {
        attempt: context.attempt,
        maxAttempts: context.maxAttempts,
      });
      if (outcome.kind === "skipped") {
        context.logger.info(`marketplace.availability: ${payload.provider} ${payload.clientId} skipped: ${outcome.reason}`);
      }
    } catch (error) {
      if (error instanceof AvailabilityRetryError) context.logger.warn(`marketplace.availability: ${error.message}`);
      throw error;
    }
  },
};

const availabilitySweep: WireJobBlueprint<void, MarketplaceJobDeps> = {
  name: "availability-sweep",
  queue: MARKETPLACE_SWEEP_QUEUE,
  concurrency: 1,
  schedule: { pattern: "*/5 * * * *", timezone: "UTC" },
  attempts: 1,
  lease: { ttlMs: SWEEP_LEASE_MS },
  handle: async (_payload, deps, context) => {
    const result = await deps.engine.sweepAvailability();
    if (result.expired + result.requeued + result.givenUp === 0) return;
    context.logger.info(
      `marketplace.availability-sweep: resumed ${result.expired} expired pause(s), re-queued ${result.requeued}, ` +
        `gave up on ${result.givenUp}.`,
    );
  },
};

/**
 * `link-check` (FUT-5798), each minute and once more half a minute later
 * (queued by the tick, only while a store waits): every centralized link
 * attempt still waiting asks the app's list, and a store whose authorization
 * arrived is hinted. Never retried: the next pass re-finds it from the rows.
 */
const linkCheck: WireJobBlueprint<{ half?: boolean } | undefined, MarketplaceJobDeps> = {
  name: "link-check",
  queue: MARKETPLACE_SWEEP_QUEUE,
  concurrency: 1,
  schedule: { pattern: "* * * * *", timezone: "UTC" },
  attempts: 1,
  lease: { ttlMs: SWEEP_LEASE_MS },
  handle: async (payload, deps, context) => {
    const result = await deps.engine.sweepLinks({ half: payload?.half === true });
    if (result.seen.length === 0) return;
    context.logger.info(`marketplace.link-check: saw the authorization of ${result.seen.length} store(s); ${result.waiting} still waiting.`);
  },
};

/** How often the events are polled: iFood's polling cadence (FUT-7392, "a cada 30 segundos"). */
export const MARKETPLACE_EVENTS_POLL_EVERY_MS = 30_000;

/**
 * `events-poll` (FUT-7392), every 30 s: the pending events of every store
 * linked through the app, read beside the webhook, recorded through the same
 * inbox (a copy the webhook brought is dropped there), and every polled id
 * acknowledged. A host turns it off by not installing it. Never retried: the
 * marketplace serves again whatever was not acknowledged.
 */
const eventsPoll: WireJobBlueprint<void, MarketplaceJobDeps> = {
  name: "events-poll",
  queue: MARKETPLACE_SWEEP_QUEUE,
  concurrency: 1,
  interval: { everyMs: MARKETPLACE_EVENTS_POLL_EVERY_MS },
  attempts: 1,
  lease: { ttlMs: 2 * 60_000 },
  handle: async (_payload, deps, context) => {
    const result = await deps.engine.pollEvents();
    if (result.polled === 0 && result.failed === 0) return;
    context.logger.info(
      `marketplace.events-poll: ${result.polled} event(s) polled, ${result.acknowledged} acknowledged, ${result.failed} call(s) failed.`,
    );
  },
};

/** The dispute answer's attempts: the last one gives the answer back for a person to send again. */
const MARKETPLACE_DISPUTE_ANSWER_ATTEMPTS = 3;

const disputeAnswer: WireJobBlueprint<DisputeAnswerJobPayload, MarketplaceJobDeps> = {
  name: "dispute-answer",
  attempts: MARKETPLACE_DISPUTE_ANSWER_ATTEMPTS,
  // Short: the marketplace's deadline is minutes, and a person waits on the card.
  backoff: { type: "exponential", delayMs: 10_000 },
  handle: async (payload, deps, context) => {
    try {
      const outcome = await deps.engine.runDisputeAnswer(payload, { attempt: context.attempt, maxAttempts: context.maxAttempts });
      if (outcome.kind === "skipped") context.logger.info(`marketplace.dispute-answer: ${payload.disputeId} skipped: ${outcome.reason}`);
    } catch (error) {
      if (error instanceof DisputeAnswerRetryError) context.logger.warn(`marketplace.dispute-answer: ${error.message}`);
      throw error;
    }
  },
};

/** The opening-hours job's attempts: the last one stamps FAILED. */
export const MARKETPLACE_OPENING_HOURS_ATTEMPTS = 3;

const openingHours: WireJobBlueprint<OpeningHoursJobPayload, MarketplaceJobDeps> = {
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

/** The jobs contribution. */
export const MARKETPLACE_JOBS = {
  namespace: "marketplace",
  blueprints: {
    "expire-acceptances": expireAcceptances,
    "reconcile-inbox": reconcileInbox,
    outbound,
    "fetch-order": fetchOrder,
    acknowledge,
    "cancellation-reasons": cancellationReasons,
    catalogue,
    "outbound-sweep": outboundSweep,
    availability,
    "availability-sweep": availabilitySweep,
    "link-check": linkCheck,
    "events-poll": eventsPoll,
    "dispute-answer": disputeAnswer,
    "opening-hours": openingHours,
  },
} as const satisfies JobsContribution<MarketplaceJobDeps>;
