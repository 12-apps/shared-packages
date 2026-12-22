import { applyDeliveryCodeRequest } from "./delivery-code";
import { cancelAcceptance } from "./acceptance";
import { failCancellationRequest } from "./cancellation";
import { OFF_PLATFORM_REASON, awaitOrderBody, merchantMismatch, requeueOwedFetch } from "./fetch-order";
import { bodyIsOwed } from "./order-changed";
import { deferInboxEvent, recordInboxEvent, settleInboxEvent } from "./inbox";
import { ingestMarketplaceOrder, type IngestSettings } from "./ingest";
import { connectionMerchantId, resolveIngestionTarget } from "./integration";
import { CANCELLED_BEFORE_INGEST_REASON, cancelledBeforeIngest, markCancelledBeforeIngest } from "./order-fetch-marks";
import type { EngineContext } from "./ports";
import type {
  MarketplaceCourierStep,
  MarketplaceLifecycle,
  MarketplaceProvider,
  NormalizedEvent,
  NormalizedMarketplaceOrder,
} from "./types";
import { followCourierAndLifecycle } from "./courier";
import { enqueueAcknowledge } from "./acknowledge";
import { applyMarketplaceConfirmation } from "./marketplace-confirmed";
import { withAnswerDeadline } from "./dispute-close";
import { applyDisputeEvent } from "./disputes";
import { offerShippingEvent } from "./shipping";

/**
 * One delivery, start to finish: normalize → inbox → ingest.
 *
 * The ONE path both producers use. The webhook calls it, and so does the
 * reconciliation retry sweep — which is the whole reason it is a module rather
 * than the body of a route handler. Two producers with two copies of this
 * sequence is how a webhook and a poll come to disagree about what an order is,
 * and the disagreement only shows up on the orders that took the unlucky path.
 */

/**
 * Normalize a raw payload through the provider's adapter, or null when no
 * adapter is registered for it or the adapter refuses the payload. The
 * registry is the only dispatch: there is no provider branch here.
 */
export function normalizeEvent(
  ctx: EngineContext,
  provider: MarketplaceProvider,
  payload: unknown,
): NormalizedEvent | null {
  return ctx.registry.get(provider)?.normalize(payload) ?? null;
}

/** How a delivery ended. `duplicate` and `ignored` are both ordinary outcomes. */
export type DeliveryOutcome =
  | { kind: "ingested"; orderId: string; unmappedSkus: string[] }
  /** A lifecycle event moved the order forward, through the host's `onLifecycle` (FUT-4653). */
  | { kind: "moved"; orderId: string; lifecycle: MarketplaceLifecycle }
  /** The marketplace asked the customer's delivery code; the host stored it (FUT-6167). */
  | { kind: "deliveryCodeRequested"; orderId: string }
  /** A courier event's facts were stored by the host's `onCourier` (FUT-5665). */
  | { kind: "courier"; orderId: string; step: MarketplaceCourierStep }
  /**
   * The store accepted it in the marketplace's own app (FUT-5653): `accepted`
   * when the host admitted it here too, else it waits AWAITING for a person
   * (with the host's `refusal`, when it refused), never expired.
   */
  | { kind: "confirmedByMarketplace"; orderId: string; accepted: boolean; refusal?: { code: string; message: string } }
  /** A dispute opened or closed on the order (FUT-6099); `unchanged` for a second event of one already kept. */
  | { kind: "dispute"; orderId: string; disputeId: string; change: "opened" | "settled" | "unchanged" }
  | { kind: "cancelled" }
  | { kind: "cancellationFailed" }
  /** A Shipping event the host's `shippingEvent` port applied to its own delivery (FUT-6431). */
  | { kind: "shipping" }
  /** Recorded; the order body is fetched by the `marketplace.fetch-order` job. */
  | { kind: "awaitingOrder" }
  | { kind: "duplicate" }
  | { kind: "ignored"; reason: string }
  | { kind: "failed"; reason: string };

/**
 * Process one delivery for one tenant.
 *
 * NEVER throws. Every failure is caught, recorded on the inbox row, and
 * returned — because the caller is a webhook handler whose answer decides
 * whether the marketplace redelivers, and a 500 out of here would make an
 * ingestion bug indistinguishable from a network one while multiplying the
 * traffic that hits it.
 *
 * The delivery is recorded BEFORE it is processed. That ordering is the durable
 * part of the durable inbox: a process that dies mid-ingest leaves a PENDING
 * row the sweep will retry, whereas processing first and recording after loses
 * the event entirely on exactly the crashes worth surviving.
 */
export async function processDelivery(
  ctx: EngineContext,
  input: {
    clientId: string | null;
    event: NormalizedEvent;
    payload: unknown;
    settings: IngestSettings | null;
    now?: Date;
  },
): Promise<DeliveryOutcome> {
  const { clientId, event, settings } = input;
  const arrivedAt = ctx.ports.clock.now();
  const record = await recordInboxEvent(ctx, { clientId, event, payload: input.payload });
  if (!record.fresh) return { kind: "duplicate" };
  // The marketplace hears it was recorded, from a job after this commit (FUT-5984); a queue call only.
  await enqueueAcknowledge(ctx, { clientId, provider: event.provider, inboxId: record.id });
  // A Shipping event is the host's first (FUT-6431), even with the ingest switched off.
  const shipped = clientId ? await offerShippingEvent(ctx, record.id, clientId, event, input.payload) : null;
  if (shipped) return shipped;

  if (!clientId || !settings) {
    // Stored, not dropped, and the two reasons are kept apart because only one
    // of them is a problem. An order naming a merchant no tenant claims is the
    // loudest possible symptom of a half-finished onboarding, and it is only
    // findable later because the row survived. An order for a store that has
    // simply switched the channel off is not a fault at all — it stays PENDING
    // for the retry sweep to pick up if the store switches it back on.
    const reason = clientId ? "integration is not enabled" : "no tenant claims this merchant";
    if (clientId) await deferInboxEvent(ctx, record.id, reason);
    else await settleInboxEvent(ctx, record.id, "IGNORED", reason);
    return { kind: "ignored", reason };
  }

  try {
    return await applyEvent(ctx, record.id, clientId, withAnswerDeadline(event, arrivedAt), settings, input.now);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    await settleInboxEvent(ctx, record.id, "FAILED", reason);
    return { kind: "failed", reason };
  }
}

/** The event names an order whose body has to be read (`./order-changed.ts`), and one worth reading. */
function announcesOrderToFetch(ctx: EngineContext, event: NormalizedEvent): boolean {
  return event.order === null && bodyIsOwed(ctx, event) && event.externalOrderId !== null && event.offPlatform !== true;
}

/**
 * The event carries or announces an order placed off the platform (FUT-6944):
 * the event says so itself, or the order it carries does. Never a pedido, so
 * never fetched either.
 */
function offPlatformOrder(event: NormalizedEvent): boolean {
  if (event.order?.offPlatform === true) return true;
  return event.offPlatform === true && (event.order !== null || event.orderToFetch === true);
}

/**
 * Why an order the event CARRIES must not be ingested for this store: it names
 * another merchant than the connection's (a wrong webhook URL, a replay), the
 * rule a fetched order is held to. Read only for an order that names its
 * merchant (an adapter that sets `externalMerchantId` on the order); an order
 * that names none costs no read.
 */
async function carriedOrderMismatch(
  ctx: EngineContext,
  clientId: string,
  order: NormalizedMarketplaceOrder,
): Promise<string | null> {
  if (!order.externalMerchantId) return null;
  // The one column, never the whole target: no credentials opened per order.
  return merchantMismatch(order, await connectionMerchantId(ctx, clientId, order.provider));
}

/**
 * An order placed off the platform is no sale (FUT-6944): settled IGNORED,
 * never ingested, never fetched. An order whose body the marketplace serves
 * apart is fetched by a job, never by this request (a call to the
 * marketplace): the row waits PENDING and the fetch is queued. Null for any
 * other event.
 */
async function settleOffPlatformOrQueueFetch(
  ctx: EngineContext,
  inboxId: string,
  clientId: string,
  event: NormalizedEvent,
): Promise<DeliveryOutcome | null> {
  if (offPlatformOrder(event)) {
    await settleInboxEvent(ctx, inboxId, "IGNORED", OFF_PLATFORM_REASON);
    return { kind: "ignored", reason: OFF_PLATFORM_REASON };
  }
  if (!announcesOrderToFetch(ctx, event)) return null;
  await awaitOrderBody(ctx, clientId, inboxId);
  return { kind: "awaitingOrder" };
}

/**
 * Act on one recorded delivery: cancel, ingest, or deliberately nothing.
 *
 * Extracted so both producers share the ACTION as well as the recording — the
 * webhook and the retry sweep differ only in how they arrived here and in what
 * they do with a throw, never in what an event MEANS.
 */
async function applyEvent(
  ctx: EngineContext,
  inboxId: string,
  clientId: string,
  event: NormalizedEvent,
  settings: IngestSettings,
  now: Date | undefined,
): Promise<DeliveryOutcome> {
  const outcome = event.cancellationOutcome ?? (event.cancelled ? "CONFIRMED" : null);
  if (outcome === "FAILED" && event.externalOrderId) {
    // The marketplace refused the store's own cancellation request. Understood
    // and recorded, never IGNORED: it is what tells a person to finish the
    // cancellation on the marketplace's side.
    await failCancellationRequest(ctx, {
      clientId,
      provider: event.provider,
      externalOrderId: event.externalOrderId,
    });
    await settleInboxEvent(ctx, inboxId, "PROCESSED");
    return { kind: "cancellationFailed" };
  }

  if (event.cancelled && event.externalOrderId) {
    const order = { clientId, provider: event.provider, externalOrderId: event.externalOrderId };
    // A cancellation that outran a fetched order's body leaves its marker, so
    // the fetch that follows ingests nothing.
    if (!(await cancelAcceptance(ctx, { ...order, now }))) await markCancelledBeforeIngest(ctx, order);
    await settleInboxEvent(ctx, inboxId, "PROCESSED");
    return { kind: "cancelled" };
  }

  const unfetched = await settleOffPlatformOrQueueFetch(ctx, inboxId, clientId, event);
  if (unfetched) return unfetched;

  // A courier event (FUT-5665) reaches a host that binds `onCourier`; a
  // lifecycle event (dispatched, collected, concluded) of an order we hold:
  // with the connection's switch ON and a host that binds the hook, the order
  // follows. Anything else falls through to "understood, nothing to do", as before.
  const followed = await followMarketplace(ctx, inboxId, clientId, event, settings);
  if (followed) return followed;
  return ingestOrIgnore(ctx, inboxId, clientId, event, settings, now);
}

/**
 * What the marketplace says about an order it already gave us: a dispute
 * (FUT-6099), the store accepted it in the marketplace's app (FUT-5653), or a
 * courier or lifecycle step. Null for anything else.
 */
async function followMarketplace(
  ctx: EngineContext,
  inboxId: string,
  clientId: string,
  event: NormalizedEvent,
  settings: IngestSettings,
): Promise<DeliveryOutcome | null> {
  const disputed = await applyDisputeEvent(ctx, inboxId, clientId, event);
  if (disputed) return disputed;
  const confirmed = await applyMarketplaceConfirmation(ctx, inboxId, clientId, event);
  if (confirmed) return confirmed;
  const codeRequested = await applyDeliveryCodeRequest(ctx, inboxId, clientId, event);
  return codeRequested ?? followCourierAndLifecycle(ctx, inboxId, clientId, event, settings);
}

/** An event with no order body is understood and ignored; one that carries an order is ingested. */
async function ingestOrIgnore(
  ctx: EngineContext,
  inboxId: string,
  clientId: string,
  event: NormalizedEvent,
  settings: IngestSettings,
  now: Date | undefined,
): Promise<DeliveryOutcome> {
  if (!event.order) {
    // An event type this ingestion does not act on. Marketplaces emit a wide
    // stream (dispatched, concluded, driver assigned…) and most of it is not an
    // order; IGNORED says "understood, nothing to do" and keeps it out of the
    // retry sweep, which FAILED would not.
    const reason = `no order body on ${event.eventType}`;
    await settleInboxEvent(ctx, inboxId, "IGNORED", reason);
    return { kind: "ignored", reason };
  }

  return ingestCarried(ctx, inboxId, clientId, event.order, settings, now);
}

/** Ingest the order an event carries, unless it names another merchant than the connection's. */
async function ingestCarried(
  ctx: EngineContext,
  inboxId: string,
  clientId: string,
  order: NormalizedMarketplaceOrder,
  settings: IngestSettings,
  now: Date | undefined,
): Promise<DeliveryOutcome> {
  const mismatch = await carriedOrderMismatch(ctx, clientId, order);
  if (mismatch) {
    // FAILED, so the reconciliation sweep retries it once the connection's
    // merchant id is corrected, within the inbox's attempt bound.
    await settleInboxEvent(ctx, inboxId, "FAILED", mismatch);
    ctx.ports.logger.error(`marketplace.ingest: inbox row ${inboxId} refused: ${mismatch}`);
    return { kind: "failed", reason: mismatch };
  }
  // A CANCELLED that found nothing to cancel left its marker (an earlier
  // NEW_ORDER FAILED, so no acceptance existed). The retry sweep re-runs that
  // row: ingesting it now would send a cancelled order to the kitchen.
  if (await cancelledBeforeIngest(ctx, { clientId, provider: order.provider, externalOrderId: order.externalOrderId })) {
    await settleInboxEvent(ctx, inboxId, "IGNORED", CANCELLED_BEFORE_INGEST_REASON);
    return { kind: "ignored", reason: CANCELLED_BEFORE_INGEST_REASON };
  }
  const result = await ingestMarketplaceOrder(ctx, { clientId, order, settings, now });
  // A CANCELLED that read the acceptances while this ingest's transaction was
  // still open found none and left its marker: honour it now, through the
  // ordinary cancel path (the order is cancelled; no confirm is owed).
  const ref = { clientId, provider: order.provider, externalOrderId: order.externalOrderId };
  if (await cancelledBeforeIngest(ctx, ref)) await cancelAcceptance(ctx, ref);
  await settleInboxEvent(ctx, inboxId, "PROCESSED");
  return { kind: "ingested", orderId: result.orderId, unmappedSkus: result.unmappedSkus };
}

/**
 * Re-run a delivery already sitting in the inbox.
 *
 * Used by the retry sweep. It re-reads the store's CURRENT settings rather than
 * whatever they were when the event first arrived — a store that connected the
 * channel properly an hour after the first order came in should have that order
 * ingested on the retry, which is the case this exists for.
 */
export async function reprocessStoredDelivery(
  ctx: EngineContext,
  input: { id: string; clientId: string; provider: MarketplaceProvider; payload: unknown; receivedAt?: Date | null },
): Promise<DeliveryOutcome> {
  const event = normalizeEvent(ctx, input.provider, input.payload);
  if (!event) {
    const reason = "payload no longer normalizes";
    await settleInboxEvent(ctx, input.id, "IGNORED", reason);
    return { kind: "ignored", reason };
  }
  const shipped = await offerShippingEvent(ctx, input.id, input.clientId, event, input.payload);
  if (shipped) return shipped;
  const target = await resolveIngestionTarget(ctx, input.clientId, input.provider);
  if (!target?.enabled) {
    // Still not ready. Deferred rather than settled, for the same reason as on
    // arrival — and the attempt counter is what eventually retires it, so a
    // store that never switches the channel on does not have its inbox re-read
    // forever.
    const reason = "integration is not enabled";
    await deferInboxEvent(ctx, input.id, reason);
    return { kind: "ignored", reason };
  }
  // A row waiting for its order body is the fetch job's: re-queued, never fetched here.
  if (announcesOrderToFetch(ctx, event)) return requeueOwedFetch(ctx, input);
  try {
    return await applyEvent(
      ctx,
      input.id,
      input.clientId,
      withAnswerDeadline(event, input.receivedAt ?? ctx.ports.clock.now()),
      { autoAccept: target.autoAccept, ackSlaSeconds: target.ackSlaSeconds, followStatus: target.followStatus },
      undefined,
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    await settleInboxEvent(ctx, input.id, "FAILED", reason);
    return { kind: "failed", reason };
  }
}
