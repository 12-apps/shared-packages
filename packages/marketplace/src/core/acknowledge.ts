import type { MarketplaceAdapter, OutboundResult } from "./adapter";
import { readOutboundConnection } from "./integration";
import type { EngineContext } from "./ports";
import { isEngineEventId } from "./order-fetch-marks";
import type { MarketplaceProvider } from "./types";

/**
 * Acknowledging recorded events to the marketplace (FUT-5984, iFood's
 * `POST /events/v1.0/events/acknowledgment`).
 *
 * The webhook request only QUEUES it, after the inbox row is written: one
 * `marketplace.acknowledge` job per fresh delivery, keyed by its row. The job
 * sends every event of that store still owed (recorded inside the
 * marketplace's retention, `acknowledged_at` null) in one call, up to the
 * adapter's batch size, and stamps exactly those rows. The stamp is the
 * marker: a second run finds nothing and calls nobody; a failed call leaves
 * the rows owed, and the reconcile pass re-queues a job per store that still
 * owes some. Nothing here ever holds or fails an ingest.
 */

/** The wire name, `<namespace>.<blueprint>`. */
export const MARKETPLACE_ACKNOWLEDGE_JOB = "marketplace.acknowledge";

/** The job's payload: whose events, on which marketplace. Identifiers only. */
export interface AcknowledgeJobPayload {
  clientId: string;
  provider: string;
}

/** What one run did. */
export type AcknowledgeOutcome =
  | { kind: "skipped"; reason: string }
  | { kind: "done"; acknowledged: number }
  | { kind: "failed"; reason: string };

/** Thrown so the queue retries. */
export class AcknowledgeRetryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AcknowledgeRetryError";
  }
}

/** The adapter's acknowledgment, or null when it has none. */
function acknowledgementOf(ctx: EngineContext, provider: string): NonNullable<MarketplaceAdapter["acknowledgement"]> | null {
  return ctx.registry.get(provider)?.acknowledgement ?? null;
}

/** How many stores one pass re-queues, per marketplace. */
const SWEEP_STORES = 500;

/** The oldest instant a still-acknowledgeable event may have been recorded at. */
function windowStart(ctx: EngineContext, retentionMs: number): Date {
  return new Date(ctx.ports.clock.now().getTime() - retentionMs);
}

/**
 * Queue the acknowledgment of a delivery just recorded. A queue call, never a
 * statement; never throws. A lost enqueue is re-queued by the sweep.
 */
export async function enqueueAcknowledge(
  ctx: EngineContext,
  input: { clientId: string | null; provider: MarketplaceProvider; inboxId: string },
): Promise<void> {
  if (!input.clientId || !input.inboxId || !acknowledgementOf(ctx, input.provider)) return;
  const payload: AcknowledgeJobPayload = { clientId: input.clientId, provider: input.provider };
  const outcome = await ctx.ports.enqueue.enqueue(MARKETPLACE_ACKNOWLEDGE_JOB, payload, {
    dedupeKey: `${MARKETPLACE_ACKNOWLEDGE_JOB}:${input.inboxId}`,
  });
  if (!outcome.enqueued) {
    ctx.ports.logger.warn(
      `${MARKETPLACE_ACKNOWLEDGE_JOB}: event ${input.inboxId} was not queued; the reconcile pass re-queues it` +
        (outcome.reason ? ` (${outcome.reason})` : ""),
    );
  }
}

interface OwedRow {
  id: string;
  eventId: string;
}

/** Run one acknowledgment job. Throws {@link AcknowledgeRetryError} for a retryable answer before the last attempt. */
export async function runAcknowledge(
  ctx: EngineContext,
  payload: AcknowledgeJobPayload,
  attempt: { attempt: number; maxAttempts: number },
): Promise<AcknowledgeOutcome> {
  const acknowledgement = acknowledgementOf(ctx, payload.provider);
  if (!acknowledgement) return { kind: "skipped", reason: `${payload.provider} takes no acknowledgment` };
  const db = await ctx.ports.db();
  const owed = (await db.marketplaceInboxEvent.findMany({
    where: {
      clientId: payload.clientId,
      provider: payload.provider,
      acknowledgedAt: null,
      receivedAt: { gte: windowStart(ctx, acknowledgement.retentionMs) },
    },
    orderBy: { receivedAt: "asc" },
    take: acknowledgement.batchSize,
    select: { id: true, eventId: true },
  })) as OwedRow[];
  // The engine's own markers (`engine:cancelled:<id>`) are no marketplace's
  // events: stamped here, never sent. One in the batch made iFood refuse it
  // whole, real events included. A marker written before markers were born
  // acknowledged is settled by this same pass.
  const markers = owed.filter((row) => isEngineEventId(row.eventId));
  if (markers.length > 0) await stampSettled(ctx, markers);
  const events = markers.length === 0 ? owed : owed.filter((row) => !isEngineEventId(row.eventId));
  if (events.length === 0) return { kind: "skipped", reason: "no event is owed an acknowledgment" };
  const connection = await readOutboundConnection(ctx, payload.clientId, payload.provider).catch(() => null);
  if (!connection) return { kind: "skipped", reason: "no credentials on file" };

  const now = ctx.ports.clock.now();
  const result = await acknowledgement.send(
    { http: ctx.ports.http, tokens: ctx.tokens, now, ...connection },
    [...new Set(events.map((row) => row.eventId))],
  );
  return settle(ctx, payload, events, result, attempt);
}

/** Settle rows: acknowledged, or refused for good by the marketplace. Either way never sent again. */
async function stampSettled(ctx: EngineContext, owed: readonly OwedRow[]): Promise<void> {
  const db = await ctx.ports.db();
  await db.marketplaceInboxEvent.updateMany({
    where: { id: { in: owed.map((row) => row.id) }, acknowledgedAt: null },
    data: { acknowledgedAt: ctx.ports.clock.now() },
  });
}

/**
 * Stamp the rows a 2xx acknowledged, or a final 4xx refused for good; retry,
 * or leave them owed for the reconcile pass, otherwise (our own credentials
 * refused included: fixing them sends the rows).
 */
async function settle(
  ctx: EngineContext,
  payload: AcknowledgeJobPayload,
  owed: readonly OwedRow[],
  result: OutboundResult,
  attempt: { attempt: number; maxAttempts: number },
): Promise<AcknowledgeOutcome> {
  if (result.kind === "accepted") {
    await stampSettled(ctx, owed);
    return { kind: "done", acknowledged: owed.length };
  }
  const reason = result.kind === "refused" ? `refused ${result.status}: ${result.message}` : result.reason;
  if (result.kind === "retry" && attempt.attempt < attempt.maxAttempts) {
    throw new AcknowledgeRetryError(`${payload.provider} events of ${payload.clientId}: ${reason}`);
  }
  if (result.kind === "refused" && !result.own) {
    // The marketplace refused this batch for good (a final 4xx): given up on, stamped, never resent,
    // so one bad id cannot make every reconcile pass resend the store's events for the whole retention.
    await stampSettled(ctx, owed);
    ctx.ports.logger.error(`${MARKETPLACE_ACKNOWLEDGE_JOB}: ${payload.provider} refused ${owed.length} event(s) of ${payload.clientId}; given up: ${reason}`);
    return { kind: "failed", reason };
  }
  // Left owed: the reconcile pass re-queues it, inside the marketplace's retention.
  ctx.ports.logger.error(`${MARKETPLACE_ACKNOWLEDGE_JOB}: ${payload.provider} events of ${payload.clientId} not acknowledged: ${reason}`);
  return { kind: "failed", reason };
}

/**
 * The reconcile pass's half: one job per (store, marketplace) that still owes
 * an acknowledgment inside the retention. One read per marketplace that takes
 * acknowledgments.
 */
export async function sweepAcknowledgements(ctx: EngineContext): Promise<{ requeued: number }> {
  const db = await ctx.ports.db();
  let requeued = 0;
  for (const provider of ctx.registry.providers()) {
    const acknowledgement = acknowledgementOf(ctx, provider);
    if (!acknowledgement) continue;
    const rows = (await db.marketplaceInboxEvent.findMany({
      where: { provider, acknowledgedAt: null, clientId: { not: null }, receivedAt: { gte: windowStart(ctx, acknowledgement.retentionMs) } },
      // One row per store, bounded: the next pass takes the rest.
      distinct: ["clientId"],
      take: SWEEP_STORES,
      select: { clientId: true },
    })) as { clientId: string }[];
    requeued += await requeueStores(ctx, provider, new Set(rows.map((row) => row.clientId)));
  }
  return { requeued };
}

/** Queue one job per store, under a key of the sweep's own (a queue keeps a finished job's id). */
async function requeueStores(ctx: EngineContext, provider: string, clientIds: ReadonlySet<string>): Promise<number> {
  const at = ctx.ports.clock.now().getTime();
  let queued = 0;
  for (const clientId of clientIds) {
    const outcome = await ctx.ports.enqueue.enqueue(MARKETPLACE_ACKNOWLEDGE_JOB, { clientId, provider } satisfies AcknowledgeJobPayload, {
      dedupeKey: `${MARKETPLACE_ACKNOWLEDGE_JOB}:sweep:${provider}:${clientId}:${at}`,
    });
    if (outcome.enqueued) queued += 1;
  }
  return queued;
}
