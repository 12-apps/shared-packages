import type { AdapterCallContext } from "../core/adapter";
import type { MarketplaceCourierTracking } from "../core/courier-port";
import { firstDate, firstString, pick, toCents } from "../core/payload-read";
import { readIfoodTracking } from "./courier";
import {
  IFOOD_SHIPPING_API,
  coordinatesValid,
  numberAt,
  parsedBody,
  shippingCall,
  shippingPost,
  type IfoodShippingFailure,
  type IfoodShippingRequested,
} from "./shipping-wire";

export {
  IFOOD_SHIPPING_API,
  IFOOD_SHIPPING_ERROR_CODES,
  IFOOD_SHIPPING_TOKEN_REFRESH_AHEAD_MS,
  ifoodShippingRetryDelayMs,
  type IfoodShippingAlreadyCancelled,
  type IfoodShippingErrorCode,
  type IfoodShippingFailure,
  type IfoodShippingInvalid,
  type IfoodShippingRequested,
} from "./shipping-wire";

/**
 * iFood's SHIPPING module ("Entrega Sob Demanda"): an iFood courier for a
 * delivery the store would otherwise carry. Wire format only, like
 * `./logistics.ts`: when a call is made, the job that makes it and what the
 * store sees are the host's.
 *
 * This file: the quote (both kinds), and, for an order placed ON the iFood
 * platform (FUT-5666), `requestDriver` and `cancelRequestDriver`; and the
 * tracking read both kinds share. An order placed OFF the platform (FUT-5667)
 * is `./shipping-orders.ts`. Sources and the token rule: `./shipping-wire.ts`.
 */

const orderUrl = (externalOrderId: string, action: string): string =>
  `${IFOOD_SHIPPING_API}/orders/${encodeURIComponent(externalOrderId)}/${action}`;

/** One way the courier can be paid at the door, as the quote lists it. */
export interface IfoodShippingPaymentMethod {
  /** CREDIT, DEBIT or CASH. */
  method: string;
  /** OFFLINE: paid at the door. */
  paymentType: string;
  brand: string | null;
  liability: string | null;
}

/** iFood's quote, money in cents. Valid until `expiresAt` (about 24 h); a later request is refused. */
export interface IfoodShippingQuote {
  /** The `quoteId` a request or an order names. */
  id: string;
  expiresAt: Date;
  createdAt: Date | null;
  distanceMeters: number | null;
  /** The preparation time iFood suggests, in seconds. Only the off-platform quote states one. */
  preparationTimeSeconds: number | null;
  grossCents: number;
  discountCents: number;
  /** Only the off-platform quote states a raise; 0 otherwise. */
  raiseCents: number;
  /** What the store pays: `gross - discount + raise`, as iFood states it. */
  netCents: number;
  deliveryTimeSeconds: { min: number | null; max: number | null };
  paymentMethods: IfoodShippingPaymentMethod[];
}

export type IfoodShippingQuoteResult = { kind: "quote"; quote: IfoodShippingQuote } | IfoodShippingFailure;

function paymentMethodsOf(body: unknown): IfoodShippingPaymentMethod[] {
  const list = pick(body, "paymentMethods");
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry: unknown) => {
    const method = firstString(entry, [["method"]]);
    const paymentType = firstString(entry, [["paymentType"]]);
    if (method === null || paymentType === null) return [];
    return [{ method, paymentType, brand: firstString(entry, [["brand"]]), liability: firstString(entry, [["liability"]]) }];
  });
}

/** The 200 body of either `deliveryAvailabilities`. Null: no usable quote (no id, no expiry or no price). */
function quoteOf(body: unknown): IfoodShippingQuote | null {
  const id = firstString(body, [["id"]]);
  const expiresAt = firstDate(body, [["expirationAt"]]);
  const grossCents = toCents(pick(body, "quote", "grossValue"));
  const netCents = toCents(pick(body, "quote", "netValue"));
  if (id === null || expiresAt === null || grossCents === null || netCents === null) return null;
  return {
    id,
    expiresAt,
    createdAt: firstDate(body, [["createdAt"]]),
    distanceMeters: numberAt(body, "distance"),
    preparationTimeSeconds: numberAt(body, "preparationTime"),
    grossCents,
    discountCents: toCents(pick(body, "quote", "discount")) ?? 0,
    raiseCents: toCents(pick(body, "quote", "raise")) ?? 0,
    netCents,
    deliveryTimeSeconds: { min: numberAt(body, "deliveryTime", "min"), max: numberAt(body, "deliveryTime", "max") },
    paymentMethods: paymentMethodsOf(body),
  };
}

async function quote(ctx: AdapterCallContext, url: string): Promise<IfoodShippingQuoteResult> {
  const answer = await shippingCall(ctx, { method: "GET", url });
  if (answer.kind !== "answer") return answer;
  const read = quoteOf(parsedBody(answer.body));
  return read ? { kind: "quote", quote: read } : { kind: "retry", reason: "iFood Shipping answered a quote without an id" };
}

/**
 * `GET /shipping/v1.0/orders/{orderId}/deliveryAvailabilities`: the quote for
 * an order placed on the iFood platform (FUT-5666). Its 400 codes are the
 * `inside` guide's list.
 */
export function ifoodShippingQuoteForOrder(ctx: AdapterCallContext, externalOrderId: string): Promise<IfoodShippingQuoteResult> {
  return quote(ctx, orderUrl(externalOrderId, "deliveryAvailabilities"));
}

/**
 * `GET /shipping/v1.0/merchants/{merchantId}/deliveryAvailabilities?latitude&longitude`:
 * the quote for a door, for an order placed off the platform (FUT-5667).
 */
export async function ifoodShippingQuoteForAddress(
  ctx: AdapterCallContext,
  merchantId: string,
  point: { latitude: number; longitude: number },
): Promise<IfoodShippingQuoteResult> {
  if (!coordinatesValid(point)) return { kind: "invalid", reason: "COORDINATES" };
  const query = new URLSearchParams({ latitude: String(point.latitude), longitude: String(point.longitude) });
  return quote(ctx, `${IFOOD_SHIPPING_API}/merchants/${encodeURIComponent(merchantId)}/deliveryAvailabilities?${query.toString()}`);
}

/** The quote a request names. */
export interface IfoodShippingQuoteRef {
  id: string;
  expiresAt: Date;
}

/**
 * `POST /shipping/v1.0/orders/{orderId}/requestDriver {quoteId}` (FUT-5666):
 * 202, then `REQUEST_DRIVER_SUCCESS` or `REQUEST_DRIVER_FAILED` as an event.
 * An expired quote is never sent ("Solicitar após é inválido").
 */
export async function ifoodRequestDriver(
  ctx: AdapterCallContext,
  input: { externalOrderId: string; quote: IfoodShippingQuoteRef; idempotencyKey: string },
): Promise<IfoodShippingRequested | IfoodShippingFailure> {
  if (input.quote.expiresAt.getTime() <= ctx.now.getTime()) return { kind: "invalid", reason: "QUOTE_EXPIRED" };
  return shippingPost(ctx, orderUrl(input.externalOrderId, "requestDriver"), input.idempotencyKey, { quoteId: input.quote.id });
}

/**
 * `POST /shipping/v1.0/orders/{orderId}/cancelRequestDriver`, no body: only
 * before a courier accepts, free and irreversible. The outcome is
 * `DELIVERY_CANCELLATION_REQUEST_ACCEPTED` or `..._REJECTED` (the courier had
 * accepted: the order's own cancellation applies then).
 */
export function ifoodCancelRequestDriver(
  ctx: AdapterCallContext,
  input: { externalOrderId: string; idempotencyKey: string },
): Promise<IfoodShippingRequested | IfoodShippingFailure> {
  return shippingPost(ctx, orderUrl(input.externalOrderId, "cancelRequestDriver"), input.idempotencyKey);
}

export type IfoodShippingTrackingResult =
  | { kind: "tracking"; tracking: MarketplaceCourierTracking }
  /** 404: no courier assigned yet ("Nunca consultar tracking antes de REQUEST_DRIVER_SUCCESS"). */
  | { kind: "notYet" }
  | IfoodShippingFailure;

/**
 * `GET /shipping/v1.0/orders/{orderId}/tracking`, for either kind of order
 * (the off-platform order by the id its creation answered). At most once per
 * 30 s, which is the caller's schedule.
 */
export async function ifoodShippingTracking(ctx: AdapterCallContext, orderId: string): Promise<IfoodShippingTrackingResult> {
  const answer = await shippingCall(ctx, { method: "GET", url: orderUrl(orderId, "tracking") });
  if (answer.kind === "refused" && answer.status === 404) return { kind: "notYet" };
  if (answer.kind !== "answer") return answer;
  return { kind: "tracking", tracking: readIfoodTracking(parsedBody(answer.body), ctx.now) };
}
