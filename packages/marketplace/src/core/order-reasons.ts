import type { CancellationReason, OrderCancellationReason } from "./adapter";
import { readOutboundConnection } from "./integration";
import type { EngineContext, MarketplaceDb } from "./ports";
import { reasonsForOrder, storedReasons } from "./registry";
import type { MarketplaceProvider } from "./types";

/**
 * An order's own cancellation reasons (FUT-5984, iFood's
 * `GET /order/v1.0/orders/{id}/cancellationReasons`): read once, in the
 * `marketplace.cancellation-reasons` job queued after the ingest's commit, and
 * kept on the acceptance row (`cancellation_reasons`) for the order's life.
 * The adapter's static list is the fallback while, or when, that read did not
 * land: a refusal is never held on the marketplace.
 */

/** The wire name, `<namespace>.<blueprint>`. */
export const MARKETPLACE_CANCELLATION_REASONS_JOB = "marketplace.cancellation-reasons";

/** The job's payload: identifiers only. */
export interface CancellationReasonsJobPayload {
  clientId: string;
  orderId: string;
}

/** What one run did. */
export type CancellationReasonsOutcome =
  | { kind: "skipped"; reason: string }
  | { kind: "done"; count: number }
  | { kind: "failed"; reason: string };

/** Thrown so the queue retries. */
export class CancellationReasonsRetryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CancellationReasonsRetryError";
  }
}

/** Queue the read of a new order's reasons, when its marketplace lists them per order. Never throws. */
export async function enqueueOrderReasons(
  ctx: EngineContext,
  input: { clientId: string; orderId: string; provider: MarketplaceProvider },
): Promise<void> {
  if (!ctx.registry.get(input.provider)?.orderCancellationReasons) return;
  const payload: CancellationReasonsJobPayload = { clientId: input.clientId, orderId: input.orderId };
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

/** Run one read. Throws {@link CancellationReasonsRetryError} for a retryable answer before the last attempt. */
export async function runCancellationReasons(
  ctx: EngineContext,
  payload: CancellationReasonsJobPayload,
  attempt: { attempt: number; maxAttempts: number },
): Promise<CancellationReasonsOutcome> {
  const db = await ctx.ports.db();
  const row = (await db.marketplaceAcceptance.findFirst({
    where: { orderId: payload.orderId, clientId: payload.clientId },
    select: { orderId: true, provider: true, externalOrderId: true, cancellationReasons: true },
  })) as ReasonsRow | null;
  if (!row) return { kind: "skipped", reason: "no acceptance for this order" };
  if (storedReasons(row.cancellationReasons) !== null) return { kind: "skipped", reason: "the order's reasons are already kept" };
  const read = ctx.registry.get(row.provider)?.orderCancellationReasons;
  if (!read) return { kind: "skipped", reason: `${row.provider} lists no reasons per order` };
  const connection = await readOutboundConnection(ctx, payload.clientId, row.provider).catch(() => null);
  if (!connection) return { kind: "skipped", reason: "no credentials on file" };

  const result = await read({ http: ctx.ports.http, tokens: ctx.tokens, now: ctx.ports.clock.now(), ...connection }, row);
  if (result.kind === "reasons") return keep(ctx, db, payload.clientId, row.orderId, result.reasons);
  const reason = result.kind === "refused" ? `refused ${result.status}: ${result.message}` : result.reason;
  if (result.kind === "retry" && attempt.attempt < attempt.maxAttempts) {
    throw new CancellationReasonsRetryError(`reasons of order ${row.orderId}: ${reason}`);
  }
  // The static list stays this order's reasons: a refusal never waits on the marketplace.
  ctx.ports.logger.warn(`${MARKETPLACE_CANCELLATION_REASONS_JOB}: order ${row.orderId} keeps the static reasons: ${reason}`);
  return { kind: "failed", reason };
}

/** One order's reasons, for the refusal dialog: its own, else the static list. Empty for an unknown order. */
export async function readOrderReasons(ctx: EngineContext, clientId: string, orderId: string): Promise<readonly CancellationReason[]> {
  const db = await ctx.ports.db();
  const row = (await db.marketplaceAcceptance.findFirst({
    where: { orderId, clientId },
    select: { provider: true, cancellationReasons: true },
  })) as { provider: string; cancellationReasons: unknown } | null;
  const adapter = row ? ctx.registry.get(row.provider) : null;
  return adapter ? reasonsForOrder(adapter, row?.cancellationReasons) : [];
}
