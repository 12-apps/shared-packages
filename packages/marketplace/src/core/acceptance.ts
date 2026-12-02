import { NO_STANDING_REQUEST } from "./cancellation";
import { rejectConfirmed, tellCancellationConfirmed } from "./cancellation-outcome";
import { applyOwedConfirmations } from "./marketplace-confirmed";
import type { EngineContext } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * The acceptance clock — the store saying yes (or no) to an order.
 *
 * A first-class state rather than a notification, because a marketplace
 * CANCELS an order nobody acknowledged. This module is the only thing that
 * moves an order between the states it can be in:
 *
 *     AWAITING ──accept──▶ ACCEPTED ──store cancel──▶ REJECTED
 *        │  └──reject───▶ REJECTED
 *        └──sweep───────▶ EXPIRED
 *
 * Every transition is guarded on the CURRENT state in the WHERE clause rather
 * than read-then-written, so the sweep and a person deciding in the same
 * second cannot both win. The decisions themselves are `./decisions.ts`;
 * this module holds the queue, the sweep and the marketplace's own cancel.
 *
 * Beside the clock sits the store's own CANCELLATION REQUEST, on the same row:
 *
 *     null ──refuse/cancel──▶ PENDING ──job 2xx──▶ REQUESTED ──event──▶ CONFIRMED
 *                                │   └──job 4xx / last retry──▶ FAILED ──event──▶ CONFIRMED
 *                                └──event (the marketplace cancelled)──▶ CONFIRMED
 *
 * CONFIRMED is terminal; every write to the column is predicated on the
 * statuses it may come from, so an out-of-order event cannot undo it.
 */

/** The states an acceptance can be in. The host renders them; they are not copy. */
export type AcceptanceStatus = "AWAITING" | "ACCEPTED" | "REJECTED" | "EXPIRED";

/** Where the store's own cancellation request stands. */
export type CancellationStatus = "PENDING" | "REQUESTED" | "CONFIRMED" | "FAILED";

/** An order waiting on the store, as the acceptance queue shows it. */
export interface PendingAcceptance {
  id: string;
  /** The HOST's order id — what every host-side surface keys off. */
  orderId: string;
  provider: MarketplaceProvider;
  externalOrderId: string;
  externalDisplayId: string | null;
  /** The deadline itself, so a client counts down against a real instant. */
  acknowledgeBy: Date | null;
  externalDueAt: Date | null;
  commissionCents: number | null;
  buyerName: string | null;
  totalCents: number;
  unmappedLines: number;
  createdAt: string | null;
}

interface PendingRow {
  id: string;
  orderId: string;
  provider: string;
  externalOrderId: string;
  externalDisplayId: string | null;
  acknowledgeBy: Date | null;
  externalDueAt: Date | null;
  commissionCents: number | null;
}

/**
 * Orders still on the clock, soonest DEADLINE first — the one about to lapse
 * is the one that has to be at the top of the screen. The host's half of each
 * row arrives in ONE `summarize` call.
 */
export async function listPendingAcceptances(
  ctx: EngineContext,
  clientId: string,
  orderIds?: readonly string[],
): Promise<PendingAcceptance[]> {
  const db = await ctx.ports.db();
  const rows = (await db.marketplaceAcceptance.findMany({
    where: { clientId, status: "AWAITING", ...(orderIds ? { orderId: { in: [...orderIds] } } : {}) },
    orderBy: { acknowledgeBy: "asc" },
    select: {
      id: true,
      orderId: true,
      provider: true,
      externalOrderId: true,
      externalDisplayId: true,
      acknowledgeBy: true,
      externalDueAt: true,
      commissionCents: true,
    },
  })) as PendingRow[];
  if (rows.length === 0) return [];

  const summaries = await ctx.ports.order.summarize(
    clientId,
    rows.map((row) => row.orderId),
  );
  return rows.map((row) => {
    const summary = summaries.get(row.orderId);
    return {
      ...row,
      buyerName: summary?.buyerName ?? null,
      totalCents: summary?.totalCents ?? 0,
      unmappedLines: summary?.unmappedLines ?? 0,
      createdAt: summary?.createdAt ?? null,
    };
  });
}

/** What one sweep pass did. */
export interface ExpirySweepResult {
  expired: number;
  tenants: number;
}

/**
 * Expire every order whose deadline has passed.
 *
 * The marketplace has already cancelled these on its own side — that is what
 * the deadline MEANS — so this records what the engine now knows happened.
 * Idempotent by durable marker: `status` is in the predicate, and an ACCEPTED
 * row is never touched, so an order a person accepted is never expired.
 */
export async function expireLapsedAcceptances(
  ctx: EngineContext,
  now: Date,
): Promise<ExpirySweepResult> {
  const db = await ctx.ports.db();
  const lapsed = (await db.marketplaceAcceptance.findMany({
    // An order whose cancellation request waits is left to that request: its
    // answer, or its window's TIMEOUT, ends it first (FUT-4758), so the host
    // never hears EXPIRED and then the confirmation for one order.
    // An order the marketplace confirmed (`confirmed_at`, FUT-5653: accepted in its own app) is never expired.
    where: { status: "AWAITING", confirmedAt: null, acknowledgeBy: { lt: now }, ...NO_STANDING_REQUEST },
    select: { id: true, clientId: true, orderId: true, provider: true, externalOrderId: true },
  })) as { id: string; clientId: string; orderId: string; provider: string; externalOrderId: string }[];
  if (lapsed.length === 0) return { expired: 0, tenants: 0 };
  // A confirmation that outran its order and still waits is applied first: that order is not expired.
  const confirmed = await applyOwedConfirmations(ctx, lapsed);
  const expiring = lapsed.filter((row) => !confirmed.has(row.orderId));
  if (expiring.length === 0) return { expired: 0, tenants: 0 };

  const result = await db.marketplaceAcceptance.updateMany({
    where: { id: { in: expiring.map((row) => row.id) }, status: "AWAITING", confirmedAt: null, ...NO_STANDING_REQUEST },
    data: { status: "EXPIRED", acknowledgedAt: now },
  });

  // The host's half must not be able to fail the sweep: one tenant's broken
  // cancellation cannot leave every other tenant's lapsed orders on the clock.
  for (const row of expiring) {
    try {
      await ctx.ports.order.onRefused(row.clientId, row.orderId, "EXPIRED");
    } catch (error) {
      ctx.ports.logger.error(
        `marketplace.expire-acceptances: order ${row.orderId} expired but the host's refusal failed: ` +
          (error instanceof Error ? error.message : String(error)),
      );
    }
  }

  const tenants = new Set(expiring.map((row) => row.clientId));
  for (const clientId of tenants) ctx.ports.publishChanged(clientId);
  return { expired: result.count, tenants: tenants.size };
}

/**
 * The marketplace cancelled an order it had already given us.
 *
 * Terminal on the acceptance side whatever state it was in. A cancellation
 * request the store made is answered: CONFIRMED, from PENDING, REQUESTED or
 * FAILED (a refusal followed by a cancellation is still a cancellation), and
 * the host hears it through `onCancellationConfirmed` when it has one;
 * otherwise, and for a cancellation the store never asked for,
 * `onRefused(…, "CANCELLED")`. Returns false when no acceptance stands for this external order — a
 * cancellation can outrun the placement it refers to.
 */
/** Whether the host takes a confirmed request through `onCancellationConfirmed` (FUT-4758). */
function hasConfirmHook(ctx: EngineContext): boolean {
  return ctx.ports.order.onCancellationConfirmed !== undefined;
}

export async function cancelAcceptance(
  ctx: EngineContext,
  input: { clientId: string; provider: MarketplaceProvider; externalOrderId: string; now?: Date },
): Promise<boolean> {
  const db = await ctx.ports.db();
  const row = (await db.marketplaceAcceptance.findFirst({
    where: {
      clientId: input.clientId,
      provider: input.provider,
      externalOrderId: input.externalOrderId,
    },
    select: { orderId: true, cancellationStatus: true },
  })) as { orderId: string; cancellationStatus: string | null } | null;
  if (!row) return false;

  // The two stamps commit together: a cancelled order never shows a request
  // still PENDING. The host's cancel runs after; if it throws, the inbox row
  // is FAILED and the retry sweep re-runs this, whose stamps are idempotent.
  const answered = await ctx.ports.transaction(async (tx) => {
    await rejectConfirmed(tx, row.orderId, input.now ?? ctx.ports.clock.now());
    const confirmed = await tx.marketplaceAcceptance.updateMany({
      where: { orderId: row.orderId, cancellationStatus: { in: ["PENDING", "REQUESTED", "FAILED"] } },
      data: { cancellationStatus: "CONFIRMED", cancellationFailureReason: null },
    });
    return confirmed.count > 0;
  });
  // The store's own request, answered (FUT-4758): a host that cancels on the
  // confirmation hears it as such; any other cancellation is the marketplace's.
  // A redelivered confirmation of a request already answered tells a host
  // with the callback nothing more (it heard the first one).
  const storeAsked = answered || row.cancellationStatus === "CONFIRMED";
  const told = storeAsked && (answered ? await tellCancellationConfirmed(ctx, input.clientId, row.orderId) : hasConfirmHook(ctx));
  if (!told) await ctx.ports.order.onRefused(input.clientId, row.orderId, "CANCELLED");
  ctx.ports.publishChanged(input.clientId);
  return true;
}

