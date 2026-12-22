import type { CancellationReason, OrderCancellationReason } from "./adapter";
import { readOutboundConnection, type OutboundConnection } from "./integration";
import { applyDeferredConfirmations } from "./marketplace-confirmed";
import type { EngineContext, MarketplaceDb } from "./ports";
import { reasonsForOrder, storedReasons } from "./registry";
import type { MarketplaceProvider } from "./types";

/**
 * An order's own cancellation reasons (FUT-5984, iFood's
 * `GET /order/v1.0/orders/{id}/cancellationReasons`): read once, in the
 * `marketplace.cancellation-reasons` job queued after the ingest's commit, and
 * kept on the acceptance row (`cancellation_reasons`). The list changes once
 * the order is confirmed (iFood's codes before and after confirmation), so it
 * is read again: by the same job a while after the confirm is accepted
 * (`refresh`), and right before a cancellation request is sent. The adapter's
 * static list is the fallback while, or when, no read landed: a refusal is
 * never held on the marketplace.
 *
 * The same job, for an order the store did not auto-accept, first applies a
 * confirmation on the marketplace that arrived before the order (FUT-5653's
 * C5). It runs here, a few seconds after the ingest, rather than inside it, so
 * the ingest pays no inbox read that almost always finds nothing (FUT-5984).
 * A job that is late or lost loses nothing: the expiry sweep applies a deferred
 * confirmation before it expires the order (`applyOwedConfirmations`).
 */

/** The wire name, `<namespace>.<blueprint>`. */
export const MARKETPLACE_CANCELLATION_REASONS_JOB = "marketplace.cancellation-reasons";

/** The job's payload: identifiers only. */
export interface CancellationReasonsJobPayload {
  clientId: string;
  orderId: string;
  /** Set for an order not auto-accepted: apply a confirmation that outran it first. */
  deferredConfirmations?: true;
  /** Read again even when a list is kept: the order was confirmed since. */
  refresh?: true;
}

/** How long after an accepted confirm the list is read again: the marketplace's own state settles first. */
export const REASONS_REFRESH_DELAY_MS = 30_000;

/** What one run did. */
export type CancellationReasonsOutcome =
  | { kind: "skipped"; reason: string }
  | { kind: "done"; count: number }
  | { kind: "failed"; reason: string };

/** Thrown so the queue retries. */
export class CancellationReasonsRetryError extends Error {
  constructor(message: string, readonly retryAfterMs?: number) {
    super(message);
    this.name = "CancellationReasonsRetryError";
  }
}

/**
 * Queue the job after a new order's commit, when its marketplace lists reasons per
 * order or (for an order not auto-accepted) confirms on its own side. Never throws.
 */
export async function enqueueOrderReasons(
  ctx: EngineContext,
  input: { clientId: string; orderId: string; provider: MarketplaceProvider; deferredConfirmations?: boolean },
): Promise<void> {
  const adapter = ctx.registry.get(input.provider);
  const deferred = input.deferredConfirmations === true && adapter?.capabilities.marketplaceConfirms === true;
  if (!adapter?.orderCancellationReasons && !deferred) return;
  const payload: CancellationReasonsJobPayload = {
    clientId: input.clientId,
    orderId: input.orderId,
    ...(deferred ? { deferredConfirmations: true as const } : {}),
  };
  const outcome = await ctx.ports.enqueue.enqueue(MARKETPLACE_CANCELLATION_REASONS_JOB, payload, {
    dedupeKey: `${MARKETPLACE_CANCELLATION_REASONS_JOB}:${input.orderId}`,
  });
  if (!outcome.enqueued) {
    ctx.ports.logger.warn(
      `${MARKETPLACE_CANCELLATION_REASONS_JOB}: order ${input.orderId} was not queued; its reasons stay the static list` +
        (outcome.reason ? ` (${outcome.reason})` : ""),
    );
  }
}

/**
 * Queue a fresh read of a confirmed order's reasons, for a marketplace that
 * lists them per order. Never throws.
 */
export async function enqueueReasonsRefresh(
  ctx: EngineContext,
  input: { clientId: string; orderId: string; provider: MarketplaceProvider },
): Promise<void> {
  if (!ctx.registry.get(input.provider)?.orderCancellationReasons) return;
  const payload: CancellationReasonsJobPayload = { clientId: input.clientId, orderId: input.orderId, refresh: true };
  const outcome = await ctx.ports.enqueue.enqueue(MARKETPLACE_CANCELLATION_REASONS_JOB, payload, {
    dedupeKey: `${MARKETPLACE_CANCELLATION_REASONS_JOB}:${input.orderId}:refresh`,
    delayMs: REASONS_REFRESH_DELAY_MS,
  });
  if (!outcome.enqueued) {
    ctx.ports.logger.warn(
      `${MARKETPLACE_CANCELLATION_REASONS_JOB}: order ${input.orderId}'s reasons were not queued for a refresh` +
        (outcome.reason ? ` (${outcome.reason})` : ""),
    );
  }
}

/**
 * Read an order's reasons now and keep a list that came back, right before a
 * cancellation request. One attempt, never throws: whatever goes wrong, the
 * list kept stays and the request goes on.
 */
export async function refreshOrderReasons(
  ctx: EngineContext,
  clientId: string,
  row: { orderId: string; provider: string; externalOrderId: string },
  connection: OutboundConnection,
): Promise<void> {
  const read = ctx.registry.get(row.provider)?.orderCancellationReasons;
  if (!read) return;
  try {
    const db = await ctx.ports.db();
    const result = await read({ http: ctx.ports.http, tokens: ctx.tokens, now: ctx.ports.clock.now(), ...connection }, row);
    if (result.kind === "reasons") {
      await keep(ctx, db, clientId, row.orderId, result.reasons);
      return;
    }
    const reason = result.kind === "refused" ? `refused ${result.status}: ${result.message}` : result.reason;
    ctx.ports.logger.warn(`${MARKETPLACE_CANCELLATION_REASONS_JOB}: order ${row.orderId}'s reasons were not read again: ${reason}`);
  } catch (error) {
    ctx.ports.logger.warn(`${MARKETPLACE_CANCELLATION_REASONS_JOB}: order ${row.orderId}'s reasons were not read again`, error);
  }
}

interface ReasonsRow {
  orderId: string;
  provider: string;
  externalOrderId: string;
  cancellationReasons: unknown;
}

/** Keep a read list on the order; an empty one is not kept, so the static list stays (FUT-5984). */
async function keep(
  ctx: EngineContext,
  db: MarketplaceDb,
  clientId: string,
  orderId: string,
  reasons: readonly OrderCancellationReason[],
): Promise<CancellationReasonsOutcome> {
  if (reasons.length === 0) {
    ctx.ports.logger.warn(`${MARKETPLACE_CANCELLATION_REASONS_JOB}: order ${orderId} got an empty list; it keeps the static reasons`);
    return { kind: "skipped", reason: "the marketplace listed no reason" };
  }
  await db.marketplaceAcceptance.updateMany({ where: { orderId }, data: { cancellationReasons: reasons } });
  ctx.ports.publishChanged(clientId);
  return { kind: "done", count: reasons.length };
}

/**
 * Apply a confirmation deferred before this order. A failure is logged, never
 * thrown: the reasons read still runs, and the expiry sweep applies it later.
 */
async function applyEarlyConfirmations(ctx: EngineContext, clientId: string, row: ReasonsRow): Promise<void> {
  try {
    await applyDeferredConfirmations(ctx, { clientId, provider: row.provider, externalOrderId: row.externalOrderId });
  } catch (error) {
    ctx.ports.logger.warn(`${MARKETPLACE_CANCELLATION_REASONS_JOB}: order ${row.orderId}: a deferred confirmation was not applied; the expiry sweep applies it`, error);
  }
}

/** The order's acceptance row; for an order not auto-accepted, its early confirmations applied first. */
async function loadOrder(ctx: EngineContext, db: MarketplaceDb, payload: CancellationReasonsJobPayload): Promise<ReasonsRow | null> {
  const row = (await db.marketplaceAcceptance.findFirst({
    where: { orderId: payload.orderId, clientId: payload.clientId },
    select: { orderId: true, provider: true, externalOrderId: true, cancellationReasons: true },
  })) as ReasonsRow | null;
  if (row && payload.deferredConfirmations) await applyEarlyConfirmations(ctx, payload.clientId, row);
  return row;
}

/** A list is already kept and no refresh was asked: the run reads nothing. */
function alreadyKept(payload: CancellationReasonsJobPayload, row: ReasonsRow): boolean {
  return !payload.refresh && storedReasons(row.cancellationReasons) !== null;
}

/** Run one read. Throws {@link CancellationReasonsRetryError} for a retryable answer before the last attempt. */
export async function runCancellationReasons(
  ctx: EngineContext,
  payload: CancellationReasonsJobPayload,
  attempt: { attempt: number; maxAttempts: number },
): Promise<CancellationReasonsOutcome> {
  const db = await ctx.ports.db();
  const row = await loadOrder(ctx, db, payload);
  if (!row) return { kind: "skipped", reason: "no acceptance for this order" };
  if (alreadyKept(payload, row)) return { kind: "skipped", reason: "the order's reasons are already kept" };
  const read = ctx.registry.get(row.provider)?.orderCancellationReasons;
  if (!read) return { kind: "skipped", reason: `${row.provider} lists no reasons per order` };
  const connection = await readOutboundConnection(ctx, payload.clientId, row.provider).catch(() => null);
  if (!connection) return { kind: "skipped", reason: "no credentials on file" };

  const result = await read({ http: ctx.ports.http, tokens: ctx.tokens, now: ctx.ports.clock.now(), ...connection }, row);
  if (result.kind === "reasons") return keep(ctx, db, payload.clientId, row.orderId, result.reasons);
  const reason = result.kind === "refused" ? `refused ${result.status}: ${result.message}` : result.reason;
  if (result.kind === "retry" && attempt.attempt < attempt.maxAttempts) {
    throw new CancellationReasonsRetryError(`reasons of order ${row.orderId}: ${reason}`, result.retryAfterMs);
  }
  // The static list stays this order's reasons: a refusal never waits on the marketplace.
  ctx.ports.logger.warn(`${MARKETPLACE_CANCELLATION_REASONS_JOB}: order ${row.orderId} keeps the static reasons: ${reason}`);
  return { kind: "failed", reason };
}

/** One order's reasons, for the refusal dialog: its own, else the static ones that apply to it. Empty for an unknown order. */
export async function readOrderReasons(ctx: EngineContext, clientId: string, orderId: string): Promise<readonly CancellationReason[]> {
  const db = await ctx.ports.db();
  const row = (await db.marketplaceAcceptance.findFirst({
    where: { orderId, clientId },
    select: { provider: true, cancellationReasons: true, deliveredBy: true },
  })) as { provider: string; cancellationReasons: unknown; deliveredBy: string | null } | null;
  const adapter = row ? ctx.registry.get(row.provider) : null;
  return row && adapter ? reasonsForOrder(adapter, row.cancellationReasons, row.deliveredBy) : [];
}
