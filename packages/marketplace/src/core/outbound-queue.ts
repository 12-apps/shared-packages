import type { MarketplaceAdapter, StatusStep } from "./adapter";
import type { LogisticsStep } from "./logistics";
import type { EngineContext } from "./ports";
import type { StatusRowStep } from "./status-store";
import type { MarketplaceProvider } from "./types";

/**
 * The outbound job's name and payload — what a decision QUEUES.
 *
 * No path that answers a request ever calls a marketplace: an aceite, a
 * refusal, a webhook and an ingest only enqueue this, and the job does the
 * call. The payload carries identifiers only; the reason code and every
 * outcome live on the acceptance row, so a replayed or duplicated job reads
 * the truth rather than a stale copy of it.
 */

/** The wire name, `<namespace>.<blueprint>` as the jobs contribution binds it. */
export const MARKETPLACE_OUTBOUND_JOB = "marketplace.outbound";

/**
 * What goes out: the store's aceite, the store's cancellation request, a
 * step of the order the store reached (`status`, FUT-4653), or the pickup code
 * the store checked at the hand-over (`validatePickupCode`, FUT-5665).
 */
export type OutboundAction = "confirm" | "requestCancellation" | "status" | "validatePickupCode" | "logistics";

/** The outbound job's payload. Identifiers only. */
export interface OutboundJobPayload {
  clientId: string;
  orderId: string;
  action: OutboundAction;
  /** OPTIONAL. The step a `status` call tells the marketplace about; absent on every other action. */
  step?: StatusStep;
  /**
   * OPTIONAL. The key of the move (or of the sweep's re-claim) a `status` call
   * belongs to: the owner of its SENDING claim. Absent on every other action.
   */
  claimKey?: string;
  /**
   * OPTIONAL. The pickup code a `validatePickupCode` call sends; absent on every
   * other action. The one non-identifier in the payload: a short-lived code the
   * job needs to send, which no log line prints.
   */
  code?: string;
  /** OPTIONAL (FUT-6166). The step a `logistics` call sends up to; absent on every other action. */
  logisticsStep?: LogisticsStep;
}

/** The status-table step a Logistics claim is stored under (FUT-6166). */
export const LOGISTICS_ROW_PREFIX = "LOGISTICS_";

/** The job that sends a claimed step: a Logistics claim is the `logistics` job's, sent up to its own step. */
export function stepPayload(step: StatusRowStep): Pick<OutboundJobPayload, "action" | "step" | "logisticsStep"> {
  return step.startsWith(LOGISTICS_ROW_PREFIX)
    ? { action: "logistics", logisticsStep: step.slice(LOGISTICS_ROW_PREFIX.length) as LogisticsStep }
    : { action: "status", step: step as StatusStep };
}

/** The dedupe key: at most one queued call per (order, action). */
export function outboundDedupeKey(payload: OutboundJobPayload): string {
  return `${MARKETPLACE_OUTBOUND_JOB}:${payload.action}:${payload.step ? `${payload.step}:` : ""}${payload.orderId}`;
}

/** The dedupe key of one status move: a re-dispatch after an undo is another instant, so another key. */
export function statusDedupeKey(step: StatusStep, orderId: string, at: Date): string {
  return `${MARKETPLACE_OUTBOUND_JOB}:status:${step}:${orderId}:${at.getTime()}`;
}

/** Whether the adapter's marketplace can take this call at all. */
function ableTo(adapter: MarketplaceAdapter, payload: OutboundJobPayload): boolean {
  switch (payload.action) {
    case "status":
      return Boolean(payload.step && adapter.capabilities.statusSteps?.includes(payload.step));
    case "logistics":
      return Boolean(adapter.logistics);
    case "confirm":
      return adapter.capabilities.apiConfirm;
    default:
      return adapter.capabilities.apiCancel;
  }
}

/**
 * Queue one outbound call, when the marketplace's API can take it at all.
 *
 * A marketplace whose adapter states no API for the action gets nothing
 * queued: there is nobody to call, and the host shows the app link instead.
 * The queue port never throws. A refusal to enqueue is logged AND recovered:
 * the row still owes the call (PENDING, or ACCEPTED with no confirm stamp),
 * and the outbound sweep re-queues every such row (`./outbound-sweep.ts`).
 *
 * `dedupeKey` defaults to the job's own key; the sweep passes its own, since a
 * queue keeps a finished job's id and would swallow a re-queue under it.
 */
export async function enqueueOutbound(
  ctx: EngineContext,
  payload: OutboundJobPayload,
  provider: MarketplaceProvider,
  dedupeKey: string = outboundDedupeKey(payload),
): Promise<boolean> {
  const adapter = ctx.registry.get(provider);
  if (!adapter) return false;
  if (!ableTo(adapter, payload)) return false;
  const outcome = await ctx.ports.enqueue.enqueue(MARKETPLACE_OUTBOUND_JOB, payload, { dedupeKey });
  if (!outcome.enqueued) {
    ctx.ports.logger.warn(
      `${MARKETPLACE_OUTBOUND_JOB}: ${payload.action} for order ${payload.orderId} was not queued; the outbound sweep will re-queue it` +
        (outcome.reason ? ` (${outcome.reason})` : ""),
    );
  }
  return outcome.enqueued;
}
