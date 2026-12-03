import type { OutboundOrderRef } from "./adapter";
import { deferInboxEvent, settleInboxEvent } from "./inbox";
import { logisticsCallContext, type DeliveryCodeAnswer } from "./logistics";
import type { DeliveryOutcome } from "./pipeline";
import type { EngineContext } from "./ports";
import type { NormalizedEvent } from "./types";

/**
 * The customer's delivery code (FUT-6167), the engine's half: the marketplace
 * asks for it (iFood's `DELIVERY_DROP_CODE_REQUESTED`), the host stores that
 * through `order.onDeliveryCodeRequested`, and the courier's close checks the
 * typed code with {@link MarketplaceDeliveryCodeEngine.verifyDeliveryCode}.
 *
 * The check is a call the courier waits on at the door, so it runs in the
 * request, never in a job, and never throws: a marketplace that cannot answer
 * is UNAVAILABLE, and the host closes anyway and records it (a close is never
 * refused, ADOPTING §17).
 */

const CODE_BEFORE_ORDER = "delivery code request before its order";

interface HeldOrder {
  orderId: string;
  provider: string;
  status: string;
  deliveredBy: string | null;
  externalOrderId: string;
  externalDisplayId: string | null;
  createdAt: Date;
}

const HELD_SELECT = {
  orderId: true,
  provider: true,
  status: true,
  deliveredBy: true,
  externalOrderId: true,
  externalDisplayId: true,
  createdAt: true,
} as const;

/** A code request reaches a host that binds the hook; null for any other event. */
export async function applyDeliveryCodeRequest(
  ctx: EngineContext,
  inboxId: string,
  clientId: string,
  event: NormalizedEvent,
): Promise<DeliveryOutcome | null> {
  const hook = ctx.ports.order.onDeliveryCodeRequested;
  if (!event.deliveryCodeRequested || !hook || !event.externalOrderId) return null;
  const db = await ctx.ports.db();
  const held = (await db.marketplaceAcceptance.findFirst({
    where: { clientId, provider: event.provider, externalOrderId: event.externalOrderId },
    select: HELD_SELECT,
  })) as HeldOrder | null;
  if (!held) {
    await deferInboxEvent(ctx, inboxId, CODE_BEFORE_ORDER);
    return { kind: "ignored", reason: CODE_BEFORE_ORDER };
  }
  if (held.status !== "ACCEPTED") {
    const reason = `the order is ${held.status}, not ACCEPTED`;
    await settleInboxEvent(ctx, inboxId, "IGNORED", reason);
    return { kind: "ignored", reason };
  }
  await hook.call(ctx.ports.order, clientId, held.orderId);
  await settleInboxEvent(ctx, inboxId, "PROCESSED");
  ctx.ports.publishChanged(clientId);
  return { kind: "deliveryCodeRequested", orderId: held.orderId };
}

/** What the courier typed, for one of the host's orders. */
export interface VerifyDeliveryCodeInput {
  clientId: string;
  /** The host's own order id. */
  orderId: string;
  code: string;
}

/** The engine's delivery-code half (`MarketplaceEngine` extends it). */
export interface MarketplaceDeliveryCodeEngine {
  /**
   * Check the customer's delivery code with the marketplace (FUT-6167). Never
   * throws; UNAVAILABLE says why nothing could be checked (no such order, the
   * store does not carry it, no Logistics app, the marketplace did not answer).
   */
  verifyDeliveryCode(input: VerifyDeliveryCodeInput): Promise<DeliveryCodeAnswer>;
}

async function verifyDeliveryCode(ctx: EngineContext, input: VerifyDeliveryCodeInput): Promise<DeliveryCodeAnswer> {
  try {
    const db = await ctx.ports.db();
    const held = (await db.marketplaceAcceptance.findFirst({
      where: { clientId: input.clientId, orderId: input.orderId },
      select: HELD_SELECT,
    })) as HeldOrder | null;
    if (!held) return { kind: "UNAVAILABLE", reason: "no marketplace order" };
    if (held.deliveredBy !== "MERCHANT") return { kind: "UNAVAILABLE", reason: "the store does not carry this order" };
    const logistics = ctx.registry.get(held.provider)?.logistics;
    if (!logistics?.verifyDeliveryCode) return { kind: "UNAVAILABLE", reason: "the marketplace checks no delivery code" };
    const call = await logisticsCallContext(ctx, input.clientId, held.provider);
    if (typeof call === "string") return { kind: "UNAVAILABLE", reason: call };
    const ref: OutboundOrderRef = {
      externalOrderId: held.externalOrderId,
      externalDisplayId: held.externalDisplayId,
      hostOrderCode: held.orderId,
      placedAt: held.createdAt,
    };
    return await logistics.verifyDeliveryCode(call, ref, input.code);
  } catch (error) {
    // The code is in no message: only that the check failed, and why.
    ctx.ports.logger.warn(`delivery code for order ${input.orderId} not checked: ${error instanceof Error ? error.message : String(error)}`);
    return { kind: "UNAVAILABLE", reason: "the check failed" };
  }
}

/** Bind the delivery-code half to the engine's context. */
export function deliveryCodeEngine(ctx: EngineContext): MarketplaceDeliveryCodeEngine {
  return { verifyDeliveryCode: (input) => verifyDeliveryCode(ctx, input) };
}
