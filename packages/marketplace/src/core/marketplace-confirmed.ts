import { NO_STANDING_REQUEST } from "./cancellation";
import { settleHeldSteps } from "./held-steps";
import { deferInboxEvent, settleInboxEvent } from "./inbox";
import type { DeliveryOutcome } from "./pipeline";
import type { EngineContext, MarketplaceAdmissionResult, MarketplaceDb } from "./ports";
import type { MarketplaceProvider, NormalizedEvent } from "./types";

/**
 * The store accepted an order in the marketplace's own app (FUT-5653: iFood's
 * CFM from its tablet or Gestor de Pedidos). The owner's decision (2026-12-02):
 * the order is accepted here too, through the SAME admit as an aceite on the
 * Quadro (`order.admit`: the stock ask), with no confirm sent back (the
 * marketplace has it), and is never expired by our clock afterwards.
 *
 * In order:
 * 1. no acceptance yet (the PLACED's fetch still running): DEFERRED, and
 *    applied right after that order's ingest, or by the expiry sweep before it
 *    would expire it;
 * 2. not AWAITING (an ACCEPTED one is our own confirm's echo): IGNORED;
 * 3. `confirmed_at` stamped on the AWAITING row: the marketplace has the
 *    acceptance, so the clock never expires it and no confirm is ever sent;
 * 4. with no cancellation request standing, the host admits it and the row is
 *    claimed AWAITING → ACCEPTED in one transaction, then `onAccepted`. A
 *    refused admit leaves it AWAITING for a person, whose aceite then goes
 *    through `decide` as ever.
 */

/** The reason a confirmation that outran its order waits under. */
export const CONFIRMED_BEFORE_ORDER = "confirmed before its order";

interface HeldRow {
  orderId: string;
  status: string;
  cancellationStatus: string | null;
}

/** Thrown inside the claim's transaction to roll it back. */
class NotClaimed extends Error {
  constructor(readonly refusal: { code: string; message: string } | null) {
    super("not claimed");
  }
}

/** What claiming a confirmed order came to. */
type Claim = { accepted: true } | { accepted: false; refusal?: { code: string; message: string } };

/** A FAILED request an accept clears, keeping its `cancellation_requested_at` tombstone (as `decide` does). */
const CLEARED_FAILED_REQUEST = {
  cancellationStatus: null,
  cancellationReasonCode: null,
  cancellationOffendingSkus: null,
  cancellationFailureReason: null,
} as const;

/** The host's admit, then the claim, in one transaction; a refusal or a lost claim rolls both back. */
async function claimConfirmed(ctx: EngineContext, clientId: string, held: HeldRow, now: Date): Promise<Claim> {
  if (held.cancellationStatus === "PENDING" || held.cancellationStatus === "REQUESTED") return { accepted: false };
  try {
    await ctx.ports.transaction(async (tx: MarketplaceDb) => {
      const answer: MarketplaceAdmissionResult = await ctx.ports.order.admit({
        clientId,
        orderId: held.orderId,
        decision: "ACCEPT",
        admission: {},
        db: tx,
      });
      if (!answer.admitted) throw new NotClaimed({ code: answer.code, message: answer.message });
      const claimed = await tx.marketplaceAcceptance.updateMany({
        where: { orderId: held.orderId, clientId, status: "AWAITING", ...NO_STANDING_REQUEST },
        data: {
          status: "ACCEPTED",
          acknowledgedAt: now,
          confirmedAt: now,
          ...(held.cancellationStatus === "FAILED" ? CLEARED_FAILED_REQUEST : {}),
        },
      });
      if (claimed.count === 0) throw new NotClaimed(null);
    });
    return { accepted: true };
  } catch (error) {
    if (!(error instanceof NotClaimed)) throw error;
    return error.refusal ? { accepted: false, refusal: error.refusal } : { accepted: false };
  }
}

/** Tell the host after the commit; its failure is logged and cannot un-accept. */
async function tellAccepted(ctx: EngineContext, clientId: string, orderId: string): Promise<void> {
  try {
    await ctx.ports.order.onAccepted(clientId, orderId);
  } catch (error) {
    ctx.ports.logger.error(
      `marketplace.confirmed: order ${orderId} is ACCEPTED but the host's half failed: ` +
        (error instanceof Error ? error.message : String(error)),
    );
  }
}

/** Apply one confirmation to the AWAITING order it names. */
async function confirmHeld(ctx: EngineContext, inboxId: string, clientId: string, held: HeldRow): Promise<DeliveryOutcome> {
  const now = ctx.ports.clock.now();
  const db = await ctx.ports.db();
  await db.marketplaceAcceptance.updateMany({
    where: { orderId: held.orderId, clientId, status: "AWAITING", confirmedAt: null },
    data: { confirmedAt: now },
  });
  const claim = await claimConfirmed(ctx, clientId, held, now);
  const note = claim.accepted ? undefined : `accepted on the marketplace; waits for a person${claim.refusal ? ` (${claim.refusal.code})` : ""}`;
  await settleInboxEvent(ctx, inboxId, "PROCESSED", note);
  if (claim.accepted) await tellAccepted(ctx, clientId, held.orderId);
  ctx.ports.publishChanged(clientId);
  return { kind: "confirmedByMarketplace", orderId: held.orderId, ...claim };
}

/**
 * Apply a marketplace confirmation, or null when the event is none (the
 * caller then does what it did before FUT-5653).
 */
export async function applyMarketplaceConfirmation(
  ctx: EngineContext,
  inboxId: string,
  clientId: string,
  event: NormalizedEvent,
): Promise<DeliveryOutcome | null> {
  if (!event.marketplaceConfirmed || !event.externalOrderId) return null;
  const db = await ctx.ports.db();
  const held = (await db.marketplaceAcceptance.findFirst({
    where: { clientId, provider: event.provider, externalOrderId: event.externalOrderId },
    select: { orderId: true, status: true, cancellationStatus: true },
  })) as HeldRow | null;
  if (!held) {
    await deferInboxEvent(ctx, inboxId, CONFIRMED_BEFORE_ORDER);
    return { kind: "ignored", reason: CONFIRMED_BEFORE_ORDER };
  }
  if (held.status === "ACCEPTED") return confirmAccepted(ctx, inboxId, { clientId, orderId: held.orderId, provider: event.provider });
  if (held.status !== "AWAITING") {
    const reason = `the order is ${held.status}, not AWAITING`;
    await settleInboxEvent(ctx, inboxId, "IGNORED", reason);
    return { kind: "ignored", reason };
  }
  return confirmHeld(ctx, inboxId, clientId, held);
}

/**
 * A CFM of an order already ACCEPTED here whose confirm is not stamped: a
 * person's aceite that raced the tablet's, or our confirm that timed out but
 * reached iFood. iFood holds the acceptance, so `confirmed_at` is stamped and
 * the queued confirm skips ("already stamped") instead of confirming twice.
 * A `confirm_failed_at` our duplicate confirm earned (iFood refused it because
 * the tablet had confirmed first) is cleared: iFood's word is that the order
 * is confirmed, so the status steps go out and the host stops showing "não
 * confirmou". Only an already stamped confirm (our own echo) is IGNORED.
 */
async function confirmAccepted(
  ctx: EngineContext,
  inboxId: string,
  order: { clientId: string; orderId: string; provider: string },
): Promise<DeliveryOutcome> {
  const { clientId, orderId } = order;
  const db = await ctx.ports.db();
  const stamped = await db.marketplaceAcceptance.updateMany({
    where: { orderId, clientId, status: "ACCEPTED", confirmedAt: null },
    data: { confirmedAt: ctx.ports.clock.now(), confirmFailedAt: null },
  });
  if (stamped.count === 0) {
    const reason = "the order is ACCEPTED and its confirm already stamped";
    await settleInboxEvent(ctx, inboxId, "IGNORED", reason);
    return { kind: "ignored", reason };
  }
  // The steps that waited for this confirm (FUT-7708).
  await settleHeldSteps(ctx, order);
  await settleInboxEvent(ctx, inboxId, "PROCESSED", "accepted here first; the marketplace took the acceptance");
  ctx.ports.publishChanged(clientId);
  return { kind: "confirmedByMarketplace", orderId, accepted: true };
}

interface DeferredRow {
  id: string;
  clientId: string;
  provider: string;
  externalOrderId: string | null;
  payload: unknown;
}

/** Re-run deferred confirmations; returns the orders they were for. */
async function applyRows(ctx: EngineContext, rows: readonly DeferredRow[]): Promise<Set<string>> {
  const applied = new Set<string>();
  for (const row of rows) {
    const event = ctx.registry.get(row.provider)?.normalize(row.payload) ?? null;
    if (!event?.marketplaceConfirmed) continue;
    const outcome = await applyMarketplaceConfirmation(ctx, row.id, row.clientId, event);
    if (outcome?.kind === "confirmedByMarketplace") applied.add(outcome.orderId);
  }
  return applied;
}

const DEFERRED_SELECT = { id: true, clientId: true, provider: true, externalOrderId: true, payload: true } as const;

/**
 * After an order of a marketplace that `marketplaceConfirms` ingested: apply a
 * confirmation that arrived before it. One read, only for such a marketplace.
 */
export async function applyDeferredConfirmations(
  ctx: EngineContext,
  input: { clientId: string; provider: MarketplaceProvider; externalOrderId: string },
): Promise<void> {
  if (!ctx.registry.get(input.provider)?.capabilities.marketplaceConfirms) return;
  const db = await ctx.ports.db();
  const rows = (await db.marketplaceInboxEvent.findMany({
    where: { ...input, status: "PENDING", error: CONFIRMED_BEFORE_ORDER },
    select: DEFERRED_SELECT,
  })) as DeferredRow[];
  await applyRows(ctx, rows);
}

/**
 * The expiry sweep's half: for orders about to expire, apply any confirmation
 * still deferred for them first. Returns the orders it accepted or stamped,
 * which the sweep must not expire. One read, only when rows lapsed.
 */
export async function applyOwedConfirmations(
  ctx: EngineContext,
  lapsed: readonly { provider: string; externalOrderId: string }[],
): Promise<Set<string>> {
  if (lapsed.length === 0) return new Set();
  const db = await ctx.ports.db();
  const rows = (await db.marketplaceInboxEvent.findMany({
    where: {
      status: "PENDING",
      error: CONFIRMED_BEFORE_ORDER,
      clientId: { not: null },
      externalOrderId: { in: [...new Set(lapsed.map((row) => row.externalOrderId))] },
    },
    select: DEFERRED_SELECT,
  })) as DeferredRow[];
  const named = new Set(lapsed.map((row) => `${row.provider}:${row.externalOrderId}`));
  return applyRows(ctx, rows.filter((row) => named.has(`${row.provider}:${row.externalOrderId ?? ""}`)));
}
