import type {
  MarketplaceLifecycle,
  MarketplaceDeliveredBy,
  MarketplaceDiscountSponsor,
  MarketplaceOrderType,
  NormalizedAddress,
  NormalizedBuyer,
  NormalizedEvent,
  NormalizedMarketplaceOrder,
  NormalizedOrderDiscount,
  NormalizedOrderLine,
} from "../core/types";
import { normalizedLineTotalCents } from "../core/types";
import {
  asString,
  firstCents,
  firstDate,
  firstString,
  pick,
  toCents,
  verifyHmacSha256Hex,
} from "../core/payload-read";
import { readIfoodCourierEvent } from "./courier";
import { readIfoodDispute } from "./disputes";
import { readIfoodShippingEvent } from "./shipping-events";
import { readIfoodAdditionalFees, readIfoodBuyerDocument, readIfoodOptions, readIfoodPayments } from "./order-details";

/**
 * The iFood adapter's INBOUND half: one delivery → a {@link NormalizedEvent}.
 *
 * Everything iFood-shaped about a delivery is in this file, and the engine
 * never learns the name: it reaches this through the adapter registry.
 *
 * The payload is treated as UNTRUSTED and read defensively throughout: iFood's
 * documented shape and iFood's actual shape have drifted before, and a
 * `TypeError` reading a missing field would reject a paid order at the door.
 * Every reader below either produces a value or produces null; the one thing
 * that can refuse an order outright is a missing order ID, because without it
 * there is no idempotency key and ingesting would risk a duplicate.
 */

/** iFood event codes this ingestion acts on. */
const ORDER_PLACED = new Set(["PLC", "PLACED", "ORDER_PLACED"]);
const ORDER_CANCELLED = new Set(["CAN", "CANCELLED", "ORDER_CANCELLED"]);
/** The store accepted the order on iFood's own app (FUT-5653). Also the echo of our own confirm. */
const ORDER_CONFIRMED = new Set(["CFM", "CONFIRMED"]);
/** iFood asked the customer's delivery code (FUT-6167), by its code or its full code. */
const DELIVERY_CODE_REQUESTED = new Set(["DDCR", "DELIVERY_DROP_CODE_REQUESTED"]);
/** The event's yes-or-no facts, present only when true. A Shipping event (FUT-6431) is the host's first. */
function flagsOf(code: string, payload: unknown): Pick<NormalizedEvent, "marketplaceConfirmed" | "deliveryCodeRequested" | "shipping"> {
  return {
    ...(ORDER_CONFIRMED.has(code) ? { marketplaceConfirmed: true } : {}),
    ...(DELIVERY_CODE_REQUESTED.has(code) ? { deliveryCodeRequested: true } : {}),
    ...(readIfoodShippingEvent(payload) ? { shipping: true } : {}),
  };
}

/** iFood's presence heartbeat (FUT-5984, `presence.md`): every 30 s, naming no order. */
const KEEPALIVE = "KEEPALIVE";
/** iFood refused the store's own cancellation request. */
const CANCELLATION_REQUEST_FAILED = new Set(["CARF", "CANCELLATION_REQUEST_FAILED"]);

/**
 * The lifecycle events (FUT-4653): the order left (`DSP`) and the order is
 * finished (`CON`). ESTIMATED: iFood's portal refused our reader (Cloudflare
 * 403, https://developer.ifood.com.br, 2026-11-25), so these codes and their
 * long forms are the ones iFood's event stream is commonly documented with,
 * not read off a page. They sit here beside the sets above so homologation
 * corrects one place.
 */
const LIFECYCLE_OF: Readonly<Record<string, MarketplaceLifecycle>> = {
  DSP: "DISPATCHED",
  DISPATCHED: "DISPATCHED",
  CON: "CONCLUDED",
  CONCLUDED: "CONCLUDED",
  // iFood's courier has the bag (FUT-5665): for a fleet bag, the same hand-over as DSP.
  CLT: "COLLECTED",
  COLLECTED: "COLLECTED",
};

/**
 * Verify a delivery against the merchant's webhook secret: iFood signs the raw
 * body with HMAC-SHA256, hex. The rule (an unset secret accepts; a set one
 * refuses an unsigned delivery; constant-time compare) is the engine's
 * {@link verifyHmacSha256Hex}. iFood's own onboarding issues the secret after
 * the merchant is certified, so refusing before then would make the
 * connection untestable.
 */
export function verifyIfoodSignature(
  rawBody: string,
  signature: string | null,
  webhookSecret: string | null,
): boolean {
  return verifyHmacSha256Hex(rawBody, signature, webhookSecret);
}

/**
 * The buyer, as much of them as iFood discloses on the order. The document
 * (for the invoice) and the masked phone's localizer are absent when unstated.
 */
function readBuyer(order: unknown): NormalizedBuyer {
  return {
    externalId: asString(pick(order, "customer", "id")),
    name: asString(pick(order, "customer", "name")),
    phone: firstString(order, [
      ["customer", "phone", "number"],
      ["customer", "phone"],
    ]),
    ...optional("document", readIfoodBuyerDocument(order) ?? undefined),
    ...optional("phoneLocalizer", firstString(order, [["customer", "phone", "localizer"]]) ?? undefined),
  };
}

/**
 * One iFood item → one normalized line.
 *
 * A line with no resolvable SKU still becomes a line: `externalSku` falls back
 * to the item's own id, and failing that to its name. That fallback is doing
 * real work — an unmapped line is recoverable (the store maps it and it is
 * fixed forever), a DROPPED line is not, because nothing downstream can tell
 * that food is missing from the ticket.
 *
 * Its options (FUT-5803) ride on the line, priced on their own: the line costs
 * `unitPrice × quantity` plus each option's `price`, which is iFood's
 * `totalPrice` (`price + optionsPrice`).
 */
function readLine(item: unknown): NormalizedOrderLine | null {
  const name = firstString(item, [["name"], ["description"]]);
  const sku = firstString(item, [["externalCode"], ["sku"], ["id"]]) ?? name;
  if (!sku) return null;
  const quantity = Number(pick(item, "quantity") ?? 1);
  return {
    externalSku: sku,
    name: name ?? sku,
    quantity: Number.isFinite(quantity) && quantity > 0 ? Math.round(quantity) : 1,
    unitPriceCents: firstCents(item, [["unitPrice"], ["price"]]) ?? 0,
    note: firstString(item, [["observations"], ["note"]]),
    ...optional("options", readIfoodOptions(item)),
  };
}

/**
 * The commission iFood states on the order, in cents.
 *
 * Absent on plenty of real payloads (it depends on the merchant's contract and
 * on which API version delivered the order), and absent is stored as NULL
 * rather than as 0 — "iFood took nothing" and "iFood did not say" are different
 * claims, and only one of them is safe to put in a margin report.
 */
function readCommission(order: unknown): number | null {
  return firstCents(order, [["total", "commission"], ["commission"], ["payments", "commission"]]);
}

const ORDER_TYPES: ReadonlySet<string> = new Set<MarketplaceOrderType>(["DELIVERY", "TAKEOUT", "DINE_IN", "INDOOR"]);

/** iFood's `orderType` (DELIVERY, TAKEOUT, DINE_IN, INDOOR), or null when it says none of them. */
function readOrderType(order: unknown): MarketplaceOrderType | null {
  const stated = firstString(order, [["orderType"]])?.toUpperCase();
  return stated !== undefined && ORDER_TYPES.has(stated) ? (stated as MarketplaceOrderType) : null;
}

/** `delivery.deliveredBy`: iFood's own fleet, or the merchant's. Anything else is unstated. */
function readDeliveredBy(order: unknown): MarketplaceDeliveredBy | null {
  const stated = firstString(order, [["delivery", "deliveredBy"]])?.toUpperCase();
  if (stated === "IFOOD") return "MARKETPLACE";
  return stated === "MERCHANT" ? "MERCHANT" : null;
}

/**
 * iFood's sponsor names as who pays. ESTIMATED: the names are the ones iFood's
 * order-details guide documents for `benefits[].sponsorshipValues[].name`, but
 * no recorded payload in this repo carries them; confirm against a real order
 * (iFood's Order API guide "Detalhes do pedido").
 */
function sponsorOf(name: string | null): MarketplaceDiscountSponsor {
  const stated = name?.toUpperCase();
  if (stated === "IFOOD") return "MARKETPLACE";
  return stated === "MERCHANT" ? "MERCHANT" : "OTHER";
}

/**
 * The discounts on an order, one per sponsor's share of each benefit.
 * ESTIMATED shape (see {@link sponsorOf}): `benefits[]` with a `value` and
 * `sponsorshipValues[{ name, value, description? }]`. A benefit that names no
 * sponsor is the whole `value` under OTHER; a share with no usable amount is
 * skipped. Absent `benefits` is undefined ("did not say").
 */
function readDiscounts(order: unknown): NormalizedOrderDiscount[] | undefined {
  const benefits = pick(order, "benefits");
  if (!Array.isArray(benefits)) return undefined;
  return benefits.flatMap((benefit): NormalizedOrderDiscount[] => {
    const shares = pick(benefit, "sponsorshipValues");
    const parts = Array.isArray(shares)
      ? shares.map((share) => ({
          cents: toCents(pick(share, "value")),
          sponsor: sponsorOf(firstString(share, [["name"]])),
          name: firstString(share, [["description"]]),
        }))
      : [{ cents: toCents(pick(benefit, "value")), sponsor: "OTHER" as const, name: null }];
    return parts.flatMap((part) =>
      part.cents === null || part.cents <= 0
        ? []
        : [{ cents: part.cents, sponsor: part.sponsor, ...(part.name === null ? {} : { name: part.name }) }],
    );
  });
}

/**
 * iFood's `salesChannel` tells a sale made on the platform (`IFOOD`) from an
 * order placed off it (`POS`): the integrator's own Shipping order, which
 * iFood serves as `orderType: "OFF_PLATFORM"` (measured, PAL-51, FUT-6944).
 * Either field is enough. Read off the order and off the event alike.
 */
function readOffPlatform(source: unknown): { offPlatform?: boolean } {
  const channel = firstString(source, [["salesChannel"]])?.toUpperCase();
  const type = firstString(source, [["orderType"]])?.toUpperCase();
  return channel === "POS" || type === "OFF_PLATFORM" ? { offPlatform: true } : {};
}

/**
 * Where a delivery goes. The street is what a courier cannot find a door
 * without, so an address with none is none; a missing number reads as the
 * host's own words for "no number" (`copy.missingStreetNumber`), which keeps
 * the street, the neighbourhood and the reference rather than dropping the
 * whole door.
 */
function readAddress(order: unknown, missingStreetNumber: string): NormalizedAddress | null {
  const raw = pick(order, "delivery", "deliveryAddress");
  const street = firstString(raw, [["streetName"], ["street"]]);
  if (street === null) return null;
  return {
    street,
    number: firstString(raw, [["streetNumber"], ["number"]]) ?? missingStreetNumber,
    neighborhood: firstString(raw, [["neighborhood"]]) ?? "",
    complement: firstString(raw, [["complement"]]),
    reference: firstString(raw, [["reference"]]),
    postalCode: firstString(raw, [["postalCode"]])?.replace(/\D/g, "") || null,
    city: firstString(raw, [["city"]]),
    state: firstString(raw, [["state"]]),
  };
}

/** `{ key: value }` unless the value is undefined, so an unstated field is absent rather than `undefined`. */
function optional<K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } {
  return value === undefined ? {} : ({ [key]: value } as { [P in K]?: V });
}

/**
 * The order body of a placed-order event, or null when it carries none. Also
 * reads the order iFood serves at `GET /order/v1.0/orders/{id}` (`./fetch-order.ts`),
 * whose fields are the same ones the event's `order` would carry.
 */
export function readIfoodOrder(
  payload: unknown,
  externalOrderId: string,
  missingStreetNumber: string,
): NormalizedMarketplaceOrder | null {
  const order = pick(payload, "order") ?? payload;
  const rawItems = pick(order, "items");
  const lines = (Array.isArray(rawItems) ? rawItems : [])
    .map(readLine)
    .filter((line): line is NormalizedOrderLine => line !== null);
  if (lines.length === 0) return null;

  const stated = firstCents(order, [["total", "orderAmount"], ["totalPrice"], ["total"]]);

  return {
    provider: "IFOOD",
    externalOrderId,
    externalDisplayId: firstString(order, [["displayId"]]) ?? firstString(payload, [["displayId"]]),
    buyer: readBuyer(order),
    lines,
    // The line sum is the FALLBACK, never the preference: iFood's stated total
    // carries delivery fees, its promotions and its rounding, and it is the
    // number on the buyer's receipt. Summing lines when iFood did say is how a
    // store's revenue quietly stops matching its iFood statement.
    totalCents: stated ?? lines.reduce((sum, line) => sum + normalizedLineTotalCents(line), 0),
    commissionCents: readCommission(order),
    deliveryDueAt: firstDate(order, [["delivery", "deliveryDateTime"], ["preparationStartDateTime"]]),
    placedAt:
      firstDate(order, [["createdAt"]]) ?? firstDate(payload, [["createdAt"]]) ?? new Date(),
    orderType: readOrderType(order),
    deliveredBy: readDeliveredBy(order),
    deliveryAddress: readAddress(order, missingStreetNumber),
    // ESTIMATED names (iFood's order-details guide: `total.deliveryFee`,
    // `total.subTotal`, `benefits[]`). Fee and subtotal are null when unstated,
    // never 0; `discounts` is absent when `benefits` is.
    deliveryFeeCents: firstCents(order, [["total", "deliveryFee"]]),
    subtotalCents: firstCents(order, [["total", "subTotal"]]),
    ...optional("discounts", readDiscounts(order)),
    // The code iFood's courier states at the counter (FUT-5665; confirmed field). Null when iFood asks none.
    pickupCode: firstString(order, [["delivery", "pickupCode"]]),
    // FUT-5803: how the buyer pays and the fees besides delivery; absent when unstated.
    ...optional("payments", readIfoodPayments(order)),
    ...optional("additionalFees", readIfoodAdditionalFees(order)),
    // FUT-6944: never a pedido (the engine settles it IGNORED).
    ...readOffPlatform(order),
  };
}

/**
 * The order a PLACED carries, or, when it carries none, the mark that has it
 * fetched: iFood's events carry only the order id (sandbox, 2026-11-27), so the
 * `marketplace.fetch-order` job reads it (FUT-5800). Any other event: no order.
 */
function placedOrder(
  payload: unknown,
  placed: boolean,
  externalOrderId: string,
  missingStreetNumber: string,
): Pick<NormalizedEvent, "order" | "orderToFetch"> {
  if (!placed) return { order: null };
  const order = readIfoodOrder(payload, externalOrderId, missingStreetNumber);
  return order ? { order } : { order: null, orderToFetch: true };
}

/**
 * Normalize one iFood delivery.
 *
 * Returns null only when the payload carries no order id at all — the one thing
 * this pipeline cannot proceed without, because it IS the idempotency key and
 * ingesting without it risks the duplicate that "never lose an order" is
 * balanced against.
 */
export function normalizeIfoodEvent(
  payload: unknown,
  options: { missingStreetNumber: string },
): NormalizedEvent | null {
  const externalOrderId = firstString(payload, [["orderId"], ["order", "id"], ["id"]]);
  if (!externalOrderId) return null;

  const eventType = firstString(payload, [["fullCode"], ["code"]]) ?? "UNKNOWN";
  const cancelled = ORDER_CANCELLED.has(eventType.toUpperCase());
  const placed = ORDER_PLACED.has(eventType.toUpperCase());
  const refusedRequest = CANCELLATION_REQUEST_FAILED.has(eventType.toUpperCase());

  return {
    provider: "IFOOD",
    // iFood's own event id when it sends one. The fallback is deterministic on
    // purpose — (order, type) is stable across a redelivery, so a duplicate
    // still collides on the inbox's unique index instead of creating a second
    // row that would be processed a second time.
    eventId: firstString(payload, [["id"]]) ?? `${externalOrderId}:${eventType}`,
    eventType,
    externalMerchantId: firstString(payload, [["merchantId"], ["merchant", "id"]]),
    externalOrderId,
    ...placedOrder(payload, placed, externalOrderId, options.missingStreetNumber),
    cancelled,
    cancellationOutcome: cancelled ? "CONFIRMED" : refusedRequest ? "FAILED" : null,
    ...(LIFECYCLE_OF[eventType.toUpperCase()] ? { lifecycle: LIFECYCLE_OF[eventType.toUpperCase()] } : {}),
    ...optional("courier", readIfoodCourierEvent(payload, eventType) ?? undefined),
    ...flagsOf(eventType.toUpperCase(), payload),
    // The Negotiation Platform's HSD / HSS (FUT-6099): a dispute opened or closed, never an order body.
    ...optional("dispute", readIfoodDispute(payload, eventType) ?? undefined),
    // FUT-6944: a PLACED that names POS is settled on arrival, with no order read.
    ...readOffPlatform(payload),
  };
}

/**
 * iFood's `KEEPALIVE` (FUT-5984): `{ code, fullCode, id }`, and `merchantIds`
 * in the per-merchant mode. Null for any other delivery.
 */
export function readIfoodPresence(payload: unknown): { merchantIds: readonly string[] | null } | null {
  const code = firstString(payload, [["fullCode"], ["code"]]);
  if (code?.toUpperCase() !== KEEPALIVE) return null;
  const ids = pick(payload, "merchantIds");
  return { merchantIds: Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : null };
}
