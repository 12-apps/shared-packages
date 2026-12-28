import type { AcceptanceStatus, CancellationStatus } from "./acceptance";
import type { CancellationReason } from "./adapter";
import type { CancellationFailureReason, EngineContext } from "./ports";
import { ownReasonsOf } from "./registry";
import type { MarketplaceProvider } from "./types";

/**
 * What the host's order reads need to draw a marketplace order: where its
 * aceite and its cancellation request stand, and where a person goes when the
 * API could not do it. One read for a batch, so a list stays one statement.
 */
export interface MarketplaceOrderState {
  orderId: string;
  provider: MarketplaceProvider;
  externalOrderId: string;
  externalDisplayId: string | null;
  status: AcceptanceStatus;
  confirmedAt: Date | null;
  confirmFailedAt: Date | null;
  cancellation: CancellationStatus | null;
  cancellationReasonCode: string | null;
  /** Why the request FAILED (REFUSED, UNREACHABLE or TIMEOUT); null unless `cancellation` is FAILED, and on rows from before it. */
  cancellationFailure: CancellationFailureReason | null;
  /** The adapter's app link, or null when no adapter is registered for it. */
  appUrl: string | null;
  /**
   * This order's own reasons: read from the marketplace (FUT-5984), or the ones
   * that go with who delivers it (`reasonApplies`, FUT-7708). Null when neither
   * says: the adapter's static `reasons(provider)` then.
   */
  cancellationReasons: readonly CancellationReason[] | null;
}

interface StateRow {
  orderId: string;
  provider: string;
  externalOrderId: string;
  externalDisplayId: string | null;
  status: string;
  confirmedAt: Date | null;
  confirmFailedAt: Date | null;
  cancellationStatus: string | null;
  cancellationReasonCode: string | null;
  cancellationFailureReason: string | null;
  cancellationReasons: unknown;
  deliveredBy: string | null;
}

/** The state of each of these orders that is a marketplace order, keyed by id. */
export async function readOrderStates(
  ctx: EngineContext,
  clientId: string,
  orderIds: readonly string[],
): Promise<Map<string, MarketplaceOrderState>> {
  if (orderIds.length === 0) return new Map();
  const db = await ctx.ports.db();
  const rows = (await db.marketplaceAcceptance.findMany({
    where: { clientId, orderId: { in: [...orderIds] } },
    select: {
      orderId: true,
      provider: true,
      externalOrderId: true,
      externalDisplayId: true,
      status: true,
      confirmedAt: true,
      confirmFailedAt: true,
      cancellationStatus: true,
      cancellationReasonCode: true,
      cancellationFailureReason: true,
      cancellationReasons: true,
      deliveredBy: true,
    },
  })) as StateRow[];
  return new Map(
    rows.map((row) => {
      const adapter = ctx.registry.get(row.provider);
      const state: MarketplaceOrderState = {
        orderId: row.orderId,
        provider: row.provider,
        externalOrderId: row.externalOrderId,
        externalDisplayId: row.externalDisplayId,
        status: row.status as AcceptanceStatus,
        confirmedAt: row.confirmedAt,
        confirmFailedAt: row.confirmFailedAt,
        cancellation: row.cancellationStatus as CancellationStatus | null,
        cancellationReasonCode: row.cancellationReasonCode,
        cancellationFailure: row.cancellationFailureReason as CancellationFailureReason | null,
        appUrl: adapter ? adapter.appLink(row) : null,
        cancellationReasons: adapter ? ownReasonsOf(adapter, row.cancellationReasons, row.deliveredBy) : null,
      };
      return [row.orderId, state];
    }),
  );
}
