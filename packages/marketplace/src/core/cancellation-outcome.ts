import type { MarketplaceAdapter, OutboundResult } from "./adapter";
import type { CancellationFailureDetail } from "./order-types";
import type { CancellationFailureReason, EngineContext, MarketplaceDb } from "./ports";

/**
 * How the store's own cancellation request ENDS, told to the host (FUT-4758).
 *
 * A host that requests first and cancels only on the marketplace's answer
 * needs both ends: the confirmation, to run its cancel, and the failure, to
 * put the pedido back in a person's hands. Both are optional order-port
 * callbacks, so a 1.0.0 host compiles and behaves unchanged. Each is called by
 * whichever path moved the row (the outbound job, the marketplace's event, the
 * sweep's expiry), once, and a host failure is logged, never rethrown: the
 * row's stamp has committed, and a host that fails its half must not undo it.
 */

async function tell(ctx: EngineContext, what: string, orderId: string, call: () => Promise<void>): Promise<void> {
  try {
    await call();
  } catch (error) {
    ctx.ports.logger.error(
      `marketplace.cancellation: order ${orderId} ${what} but the host's half failed: ` +
        (error instanceof Error ? error.message : String(error)),
    );
  }
}

/**
 * Whether the host REQUESTS FIRST and cancels on the marketplace's
 * confirmation: it binds `onCancellationConfirmed` (FUT-4758). A host that
 * does not keeps 1.0.0's behaviour exactly — the store's cancel is stamped
 * REJECTED at request time and `onRefused` runs then.
 */
export function requestsFirst(ctx: EngineContext): boolean {
  return ctx.ports.order.onCancellationConfirmed !== undefined;
}

/**
 * Move a row whose cancellation was just confirmed off the clock: REJECTED,
 * acknowledged now when it was still AWAITING (the table's CHECK pairs the
 * two); an accepted row keeps its acceptance instant.
 */
export async function rejectConfirmed(db: MarketplaceDb, orderId: string, now: Date): Promise<void> {
  await db.marketplaceAcceptance.updateMany({
    where: { orderId, status: "AWAITING" },
    data: { status: "REJECTED", acknowledgedAt: now },
  });
  await db.marketplaceAcceptance.updateMany({
    where: { orderId, status: { in: ["ACCEPTED", "EXPIRED"] } },
    data: { status: "REJECTED" },
  });
}

/**
 * The store's confirmed request, told to the host: `onCancellationConfirmed`
 * when bound, else `onRefused(…, "CANCELLED")` as in 1.0.0.
 */
export async function confirmedToHost(ctx: EngineContext, clientId: string, orderId: string): Promise<void> {
  if (await tellCancellationConfirmed(ctx, clientId, orderId)) return;
  await ctx.ports.order.onRefused(clientId, orderId, "CANCELLED");
}

/** The marketplace confirmed the store's request. Returns whether the host took it (it has the callback). */
export async function tellCancellationConfirmed(ctx: EngineContext, clientId: string, orderId: string): Promise<boolean> {
  const hook = ctx.ports.order.onCancellationConfirmed;
  if (!hook) return false;
  await tell(ctx, "was cancelled on the store's request", orderId, () => hook.call(ctx.ports.order, clientId, orderId));
  return true;
}

/** The store's request failed, refused or timed out. */
export async function tellCancellationFailed(
  ctx: EngineContext,
  clientId: string,
  orderId: string,
  reason: CancellationFailureReason,
  detail: CancellationFailureDetail | null = null,
): Promise<void> {
  const hook = ctx.ports.order.onCancellationFailed;
  if (!hook) return;
  await tell(ctx, `had its cancellation request fail (${reason})`, orderId, () =>
    hook.call(ctx.ports.order, clientId, orderId, reason, detail),
  );
}

/**
 * What the marketplace answered when it refused a call in its response (a
 * final 4xx that is its judgement, not ours): the status, the error code its
 * JSON body names (`code`), and its message (`message`, else the body). Null
 * for any other result.
 */
export function refusalDetail(result: OutboundResult): CancellationFailureDetail | null {
  if (result.kind !== "refused" || result.own) return null;
  const { status, message: body } = result;
  try {
    const parsed = JSON.parse(body) as { code?: unknown; message?: unknown } | null;
    const code = typeof parsed?.code === "string" && parsed.code !== "" ? parsed.code : null;
    const message = typeof parsed?.message === "string" && parsed.message !== "" ? parsed.message : body;
    return { status, code, message };
  } catch {
    return { status, code: null, message: body };
  }
}

/** How long a request to this adapter may wait for its answer: the engine's override, else the adapter's own. */
export function cancellationWindowMs(ctx: EngineContext, adapter: MarketplaceAdapter): number | null {
  return ctx.ports.cancellationWindowMs ?? adapter.capabilities.cancellationAnswerWindowMs ?? null;
}

/** The answer window that bounds this host's requests, or null when none does. */
export function answerWindowMs(ctx: EngineContext, adapter: MarketplaceAdapter): number | null {
  // A 1.0.0 host (no `onCancellationConfirmed`) has no window: it retries, as before.
  return requestsFirst(ctx) ? cancellationWindowMs(ctx, adapter) : null;
}

/** Whether a request is older than its marketplace's answer window, so it must not be sent any more. */
export function pastAnswerWindow(ctx: EngineContext, adapter: MarketplaceAdapter, requestedAt: Date | null): boolean {
  const window = answerWindowMs(ctx, adapter);
  if (window === null || requestedAt === null) return false;
  return ctx.ports.clock.now().getTime() - requestedAt.getTime() > window;
}

/** The columns a request that FAILED for `reason` writes. */
export function failedRequestData(reason: CancellationFailureReason): Record<string, unknown> {
  return { cancellationStatus: "FAILED", cancellationFailureReason: reason };
}
