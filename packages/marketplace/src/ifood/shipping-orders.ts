import type { AdapterCallContext, OrderCancellationReason } from "../core/adapter";
import { firstString, pick } from "../core/payload-read";
import type { IfoodShippingQuoteRef } from "./shipping";
import {
  IFOOD_SHIPPING_API,
  coordinatesValid,
  parsedBody,
  reais,
  shippingCall,
  shippingPost,
  idempotencyKeyValid,
  type IfoodShippingErrorCode,
  type IfoodShippingFailure,
  type IfoodShippingInvalid,
  type IfoodShippingRequested,
} from "./shipping-wire";

/**
 * iFood Shipping for an order placed OFF the iFood platform (FUT-5667): the
 * store's own pedido, carried by an iFood courier. Its creation, cancel,
 * address flow and safe-delivery score, per the `outside` and `endpoints`
 * guides (sources in `./shipping-wire.ts`).
 *
 * Only an order already paid online is sent: the body never carries
 * `payments` ("Pagamento Online: Não enviar o objeto `payments`"). The phone
 * goes as `type: CUSTOMER`, so the drop code is its last 4 digits.
 */

const orderUrl = (orderId: string, action: string): string => `${IFOOD_SHIPPING_API}/orders/${encodeURIComponent(orderId)}/${action}`;

/** A delivery address, as the order and an address change carry it. */
export interface IfoodShippingAddress {
  /** 8 digits once sent; anything else in it is dropped. */
  postalCode: string;
  streetNumber: string;
  streetName: string;
  complement?: string;
  reference?: string;
  neighborhood: string;
  city: string;
  /** Two letters, e.g. SP. */
  state: string;
  /** Two letters, e.g. BR. */
  country: string;
  latitude: number;
  longitude: number;
}

/** One line of the order. Money in cents. */
export interface IfoodShippingItem {
  id: string;
  name: string;
  externalCode?: string;
  quantity: number;
  unitPriceCents: number;
  /** The line's complements, in total. */
  optionsPriceCents: number;
}

/** What creating an order on demand takes. Money in cents. */
export interface IfoodShippingOrderInput {
  customer: {
    name: string;
    /** A Brazilian phone with its area code, in any punctuation, country code optional. Required. */
    phone: string;
  };
  delivery: {
    /** `merchantFee`: the delivery fee the store charged its customer. */
    merchantFeeCents: number;
    /** When iFood allocates the courier, in seconds; 0 or absent is at once. */
    preparationTimeSeconds?: number;
    quote: IfoodShippingQuoteRef;
    address: IfoodShippingAddress;
  };
  items: IfoodShippingItem[];
  /** A short id iFood shows, at most 4 characters. */
  displayId?: string;
}

export type IfoodShippingCreateResult =
  /** 202: the order exists at iFood and a courier is being allocated. `trackingUrl` is null unless https. */
  | { kind: "created"; id: string; trackingUrl: string | null }
  | IfoodShippingFailure;

const NAME_MAX = 50;
const text = (value: string | undefined, max: number): string => (value ?? "").trim().slice(0, max);

/** The phone as iFood's parts: `55`, a 2-digit area code and a 7-9 digit number. */
function phoneOf(raw: string): { countryCode: string; areaCode: string; number: string } | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.length >= 12 && digits.startsWith("55")) digits = digits.slice(2);
  if (digits.length < 9 || digits.length > 11) return null;
  return { countryCode: "55", areaCode: digits.slice(0, 2), number: digits.slice(2) };
}

function addressBody(address: IfoodShippingAddress): Record<string, unknown> | null {
  const postalCode = address.postalCode.replace(/\D/g, "");
  const required = [address.streetNumber, address.streetName, address.neighborhood, address.city].map((v) => text(v, NAME_MAX));
  if (postalCode.length !== 8 || required.some((v) => v === "")) return null;
  if (!/^[A-Za-z]{2}$/.test(address.state) || !/^[A-Za-z]{2}$/.test(address.country) || !coordinatesValid(address)) return null;
  const [streetNumber, streetName, neighborhood, city] = required;
  return {
    postalCode,
    streetNumber,
    streetName,
    ...(text(address.complement, 50) ? { complement: text(address.complement, 50) } : {}),
    ...(text(address.reference, 70) ? { reference: text(address.reference, 70) } : {}),
    neighborhood,
    city,
    state: address.state.toUpperCase(),
    country: address.country.toUpperCase(),
    coordinates: { latitude: address.latitude, longitude: address.longitude },
  };
}

const cents = (value: number): boolean => Number.isInteger(value) && value >= 0;

function itemsBody(items: IfoodShippingItem[]): Record<string, unknown>[] | null {
  if (items.length === 0) return null;
  const valid = items.every(
    (item) => text(item.id, 100) !== "" && text(item.name, NAME_MAX) !== "" && Number.isInteger(item.quantity) && item.quantity > 0 && cents(item.unitPriceCents) && cents(item.optionsPriceCents),
  );
  if (!valid) return null;
  return items.map((item) => {
    const priceCents = item.quantity * item.unitPriceCents;
    return {
      id: item.id,
      name: text(item.name, NAME_MAX),
      ...(item.externalCode ? { externalCode: item.externalCode } : {}),
      quantity: item.quantity,
      unitPrice: reais(item.unitPriceCents),
      price: reais(priceCents),
      optionsPrice: reais(item.optionsPriceCents),
      totalPrice: reais(priceCents + item.optionsPriceCents),
    };
  });
}

/** The customer part, or the first field iFood would refuse. */
function customerBody(customer: IfoodShippingOrderInput["customer"]): Record<string, unknown> | IfoodShippingInvalid {
  const name = text(customer.name, NAME_MAX);
  if (name === "") return { kind: "invalid", reason: "CUSTOMER_NAME" };
  const phone = phoneOf(customer.phone);
  if (phone === null) return { kind: "invalid", reason: "CUSTOMER_PHONE" };
  return { name, phone: { ...phone, type: "CUSTOMER" } };
}

/** The delivery part, or the first field iFood would refuse. An expired quote is never sent. */
function deliveryBody(delivery: IfoodShippingOrderInput["delivery"], now: Date): Record<string, unknown> | IfoodShippingInvalid {
  if (delivery.quote.expiresAt.getTime() <= now.getTime()) return { kind: "invalid", reason: "QUOTE_EXPIRED" };
  if (!cents(delivery.merchantFeeCents) || !cents(delivery.preparationTimeSeconds ?? 0)) return { kind: "invalid", reason: "MERCHANT_FEE" };
  const deliveryAddress = addressBody(delivery.address);
  if (deliveryAddress === null) return { kind: "invalid", reason: "ADDRESS" };
  return {
    merchantFee: reais(delivery.merchantFeeCents),
    ...(delivery.preparationTimeSeconds === undefined ? {} : { preparationTime: delivery.preparationTimeSeconds }),
    quoteId: delivery.quote.id,
    deliveryAddress,
  };
}

const isInvalid = (value: Record<string, unknown> | IfoodShippingInvalid): value is IfoodShippingInvalid => value.kind === "invalid";

/** The documented body, or the first input iFood would refuse. Never a `payments` object: paid online only. */
function orderBody(input: IfoodShippingOrderInput, now: Date): Record<string, unknown> | IfoodShippingInvalid {
  const customer = customerBody(input.customer);
  if (isInvalid(customer)) return customer;
  const delivery = deliveryBody(input.delivery, now);
  if (isInvalid(delivery)) return delivery;
  const items = itemsBody(input.items);
  if (items === null) return { kind: "invalid", reason: "ITEMS" };
  if (input.displayId !== undefined && !/^\S{1,4}$/.test(input.displayId)) return { kind: "invalid", reason: "DISPLAY_ID" };
  return { customer, delivery, items, ...(input.displayId === undefined ? {} : { displayId: input.displayId }) };
}

function httpsUrl(value: string | null): string | null {
  if (value === null || value.length > 2048) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

/**
 * `POST /shipping/v1.0/merchants/{merchantId}/orders`: registers the order
 * and starts the courier search; 202 `{id, trackingUrl}`. "Se a entrega não
 * for viável, o pedido não será criado." A create whose answer was lost, or a
 * 2xx without an id, is `uncertain`: the delivery may exist, so it is retried
 * only with the same `idempotencyKey`, never as a new one.
 */
export async function ifoodShippingCreateOrder(
  ctx: AdapterCallContext,
  merchantId: string,
  input: IfoodShippingOrderInput,
  idempotencyKey: string,
): Promise<IfoodShippingCreateResult> {
  if (!idempotencyKeyValid(idempotencyKey)) return { kind: "invalid", reason: "IDEMPOTENCY_KEY" };
  const body = orderBody(input, ctx.now);
  if (isInvalid(body)) return body;
  const url = `${IFOOD_SHIPPING_API}/merchants/${encodeURIComponent(merchantId)}/orders`;
  const answer = await shippingCall(ctx, { method: "POST", url, body, idempotencyKey });
  if (answer.kind !== "answer") return answer;
  const parsed = parsedBody(answer.body);
  const id = firstString(parsed, [["id"]]);
  if (id === null) return { kind: "uncertain", reason: "iFood Shipping took the order without an id" };
  return { kind: "created", id, trackingUrl: httpsUrl(firstString(parsed, [["trackingUrl"]])) };
}

export type IfoodShippingReasonsResult =
  | { kind: "reasons"; reasons: OrderCancellationReason[] }
  /** 204: the order can no longer be cancelled (the courier left with it, or it is over). */
  | { kind: "not-cancellable" }
  | IfoodShippingFailure;

/** `GET /shipping/v1.0/orders/{orderId}/cancellationReasons`: `[{cancelCodeId, description}]`, never hard-coded. */
export async function ifoodShippingCancellationReasons(ctx: AdapterCallContext, orderId: string): Promise<IfoodShippingReasonsResult> {
  const answer = await shippingCall(ctx, { method: "GET", url: orderUrl(orderId, "cancellationReasons") });
  if (answer.kind !== "answer") return answer;
  if (answer.status === 204) return { kind: "not-cancellable" };
  const list = parsedBody(answer.body);
  if (!Array.isArray(list)) return { kind: "retry", reason: "iFood Shipping answered the reasons with no list" };
  const reasons = list.flatMap((entry: unknown) => {
    const code = pick(entry, "cancelCodeId");
    if (typeof code !== "string" && typeof code !== "number") return [];
    return [{ code: String(code), description: firstString(entry, [["description"]]) ?? String(code) }];
  });
  return { kind: "reasons", reasons };
}

/**
 * `POST /shipping/v1.0/orders/{orderId}/cancel {reason, cancellationCode}`:
 * 202, then `CANCELLED` or `CANCELLATION_REQUEST_FAILED` (e.g. the courier
 * already left) as an event.
 */
export function ifoodShippingCancel(
  ctx: AdapterCallContext,
  orderId: string,
  input: { code: string; reason: string },
  idempotencyKey: string,
): Promise<IfoodShippingRequested | IfoodShippingFailure> {
  if (!/^\d{1,9}$/.test(input.code)) return Promise.resolve({ kind: "invalid", reason: "CANCELLATION_CODE" });
  return shippingPost(ctx, orderUrl(orderId, "cancel"), idempotencyKey, { reason: input.reason.trim(), cancellationCode: Number(input.code) });
}

/** An address answer iFood refused: no change pending, another pending, too far, or another region. */
export type IfoodAddressChangeResult =
  | IfoodShippingRequested
  | { kind: "address-change-refused"; status: number; code: IfoodShippingErrorCode }
  | IfoodShippingFailure;

const ADDRESS_REFUSALS: ReadonlySet<string> = new Set([
  "ChangeAddressOperationConflict",
  "ChangeAddressOperationNotStarted",
  "MaxDistanceHigherThanAllowed",
  "RegionMismatch",
]);

async function addressPost(ctx: AdapterCallContext, url: string, idempotencyKey: string, body?: unknown): Promise<IfoodAddressChangeResult> {
  const result = await shippingPost(ctx, url, idempotencyKey, body);
  if (result.kind !== "unavailable" && result.kind !== "refused") return result;
  const code = result.kind === "unavailable" ? result.code : null;
  if (code !== null && ADDRESS_REFUSALS.has(code)) return { kind: "address-change-refused", status: result.status, code };
  return result;
}

/** `POST …/userConfirmAddress`: the customer confirmed the original address. */
export function ifoodShippingConfirmAddress(ctx: AdapterCallContext, orderId: string, idempotencyKey: string): Promise<IfoodAddressChangeResult> {
  return addressPost(ctx, orderUrl(orderId, "userConfirmAddress"), idempotencyKey);
}

/** iFood's limit on a changed address: "máximo 500m da coordenada original". */
export const IFOOD_SHIPPING_ADDRESS_CHANGE_MAX_METERS = 500;

/** Great-circle distance in metres. */
function metersBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/**
 * `POST …/deliveryAddressChangeRequest`: a change asked through the
 * integrator's own screen. Given the `original` point, a move past 500 m is
 * refused here, before iFood would (`MaxDistanceHigherThanAllowed`).
 */
export function ifoodShippingRequestAddressChange(
  ctx: AdapterCallContext,
  orderId: string,
  address: IfoodShippingAddress,
  idempotencyKey: string,
  original?: { latitude: number; longitude: number },
): Promise<IfoodAddressChangeResult> {
  const body = addressBody(address);
  if (body === null) return Promise.resolve({ kind: "invalid", reason: "ADDRESS" });
  if (original && metersBetween(original, address) > IFOOD_SHIPPING_ADDRESS_CHANGE_MAX_METERS) {
    return Promise.resolve({ kind: "invalid", reason: "ADDRESS_TOO_FAR" });
  }
  // The change request takes no postal code (the `outside` guide's parameter table).
  const changeBody = Object.fromEntries(Object.entries(body).filter(([key]) => key !== "postalCode"));
  return addressPost(ctx, orderUrl(orderId, "deliveryAddressChangeRequest"), idempotencyKey, changeBody);
}

/** `POST …/acceptDeliveryAddressChange` (200): within 15 minutes of the request, or iFood rejects it. */
export function ifoodShippingAcceptAddressChange(ctx: AdapterCallContext, orderId: string, idempotencyKey: string): Promise<IfoodAddressChangeResult> {
  return addressPost(ctx, orderUrl(orderId, "acceptDeliveryAddressChange"), idempotencyKey);
}

/** `POST …/denyDeliveryAddressChange` (202). */
export function ifoodShippingDenyAddressChange(ctx: AdapterCallContext, orderId: string, idempotencyKey: string): Promise<IfoodAddressChangeResult> {
  return addressPost(ctx, orderUrl(orderId, "denyDeliveryAddressChange"), idempotencyKey);
}

/** iFood's confidence in the delivery. */
export type IfoodSafeDeliveryScore = "LOW" | "MODERATE" | "HIGH" | "VERY_HIGH";
const SCORES: readonly string[] = ["LOW", "MODERATE", "HIGH", "VERY_HIGH"];

export type IfoodSafeDeliveryResult =
  | { kind: "score"; score: IfoodSafeDeliveryScore; rules: Record<string, boolean> }
  /** 400 `OrderWithoutSafeDelivery`: the order has no score. */
  | { kind: "none" }
  | IfoodShippingFailure;

/** `GET /shipping/v1.0/orders/{orderId}/safeDelivery`. */
export async function ifoodShippingSafeDelivery(ctx: AdapterCallContext, orderId: string): Promise<IfoodSafeDeliveryResult> {
  const answer = await shippingCall(ctx, { method: "GET", url: orderUrl(orderId, "safeDelivery") });
  if (answer.kind === "unavailable" && answer.code === "OrderWithoutSafeDelivery") return { kind: "none" };
  if (answer.kind !== "answer") return answer;
  const parsed = parsedBody(answer.body);
  const score = pick(parsed, "score");
  if (typeof score !== "string" || !SCORES.includes(score)) return { kind: "retry", reason: "iFood Shipping answered no score" };
  const rawRules = pick(parsed, "rules");
  const rules = Object.fromEntries(
    Object.entries(rawRules !== null && typeof rawRules === "object" ? rawRules : {}).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
  );
  return { kind: "score", score: score as IfoodSafeDeliveryScore, rules };
}

