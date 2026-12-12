import type { AdapterCallContext, OrderCancellationReason } from "../core/adapter";
import { firstString, pick } from "../core/payload-read";
import type { IfoodShippingQuoteRef } from "./shipping";
import { ifoodShippingAddressBody, type IfoodShippingAddress } from "./shipping-address";
import {
  IFOOD_SHIPPING_API,
  parsedBody,
  reais,
  shippingCall,
  shippingPost,
  idempotencyKeyValid,
  type IfoodShippingFailure,
  type IfoodShippingInvalid,
  type IfoodShippingRequested,
} from "./shipping-wire";

/**
 * iFood Shipping for an order placed OFF the iFood platform (FUT-5667): the
 * store's own pedido, carried by an iFood courier. Its creation and cancel,
 * per the `outside` and `endpoints` guides (sources in `./shipping-wire.ts`);
 * the address flow and the safe-delivery score are `./shipping-address.ts`.
 *
 * Only an order already paid online is sent: the body never carries
 * `payments` ("Pagamento Online: Não enviar o objeto `payments`"). The phone
 * goes as `type: CUSTOMER`, so the drop code is its last 4 digits.
 */

const orderUrl = (orderId: string, action: string): string => `${IFOOD_SHIPPING_API}/orders/${encodeURIComponent(orderId)}/${action}`;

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

/**
 * The phone as iFood's parts: `55`, a 2-digit area code and an 8-9 digit
 * number. Fewer than 10 digits has no area code: refused, never split into a
 * wrong one (the drop code and the address OTP go to this phone).
 */
function phoneOf(raw: string): { countryCode: string; areaCode: string; number: string } | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.length >= 12 && digits.startsWith("55")) digits = digits.slice(2);
  if (digits.length < 10 || digits.length > 11) return null;
  return { countryCode: "55", areaCode: digits.slice(0, 2), number: digits.slice(2) };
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

/**
 * The delivery part, or the first field iFood would refuse. An expired quote is never sent, unless
 * the create is a {@link IfoodShippingCreateOptions.replay}: its quote was live when it was first sent.
 */
function deliveryBody(delivery: IfoodShippingOrderInput["delivery"], now: Date, replay: boolean): Record<string, unknown> | IfoodShippingInvalid {
  if (!replay && delivery.quote.expiresAt.getTime() <= now.getTime()) return { kind: "invalid", reason: "QUOTE_EXPIRED" };
  if (!cents(delivery.merchantFeeCents)) return { kind: "invalid", reason: "MERCHANT_FEE" };
  if (!cents(delivery.preparationTimeSeconds ?? 0)) return { kind: "invalid", reason: "PREPARATION_TIME" };
  const deliveryAddress = ifoodShippingAddressBody(delivery.address, "order");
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
function orderBody(input: IfoodShippingOrderInput, now: Date, replay: boolean): Record<string, unknown> | IfoodShippingInvalid {
  const customer = customerBody(input.customer);
  if (isInvalid(customer)) return customer;
  const delivery = deliveryBody(input.delivery, now, replay);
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

/** How a create is sent. */
export interface IfoodShippingCreateOptions {
  /**
   * The same create sent again, under the same `idempotencyKey` and with the same input,
   * after its answer was lost (`uncertain`): iFood answers with the order it already made
   * under that key, so the quote is not checked for expiry here. It was live when the
   * create was first sent, and a new key or another quote is never a replay.
   */
  replay?: boolean;
}

/**
 * `POST /shipping/v1.0/merchants/{merchantId}/orders`: registers the order
 * and starts the courier search; 202 `{id, trackingUrl}`. "Se a entrega não
 * for viável, o pedido não será criado." A create whose answer was lost, or a
 * 2xx without an id, is `uncertain`: the delivery may exist, so it is retried
 * only with the same `idempotencyKey`, never as a new one: once its quote
 * expired, as a {@link IfoodShippingCreateOptions.replay}.
 */
export async function ifoodShippingCreateOrder(
  ctx: AdapterCallContext,
  merchantId: string,
  input: IfoodShippingOrderInput,
  idempotencyKey: string,
  options: IfoodShippingCreateOptions = {},
): Promise<IfoodShippingCreateResult> {
  if (!idempotencyKeyValid(idempotencyKey)) return { kind: "invalid", reason: "IDEMPOTENCY_KEY" };
  const body = orderBody(input, ctx.now, options.replay === true);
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
  // `reason` is required (the `outside` guide's table): an empty one is refused here.
  const reason = input.reason.trim();
  if (reason === "") return Promise.resolve({ kind: "invalid", reason: "CANCELLATION_REASON" });
  return shippingPost(ctx, orderUrl(orderId, "cancel"), idempotencyKey, { reason, cancellationCode: Number(input.code) });
}
