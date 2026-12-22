import { createHash, timingSafeEqual } from "node:crypto";

import type { NormalizedDisputeOpened } from "../core/dispute-port";
import { parseJsonSafeIntegers } from "../core/json-safe-integers";
import { asString, firstString, pick } from "../core/payload-read";
import type { NormalizedEvent } from "../core/types";
import { ninetyNineFoodCancelRequest, type NinetyNineFoodCancelRequestCopy } from "./cancel-requests";
import { cancellationOf } from "./fetch-order";
import { NINETY_NINE_FOOD_PROVIDER, normalizeNinetyNineFoodOrder, type NinetyNineFoodOrderOptions } from "./normalize";
import { ninetyNineFoodRefundRequest, type NinetyNineFoodRefundRequestCopy } from "./refund-requests";

/**
 * The 99Food adapter's webhook half (FUT-7706): the Open Platform's one
 * delivery shape, `{app_id, app_shop_id, type, timestamp, data}`, and its
 * signature. 99Food resends a delivery until it reads `errno: 0`, which is the
 * adapter's `capabilities.webhookAnswerBody`.
 */

/** The header that carries the signature. */
export const NINETY_NINE_FOOD_SIGNATURE_HEADER = "didi-header-sign";

/**
 * Verify a delivery: the header is the hex MD5 of the raw body followed by the
 * secret (the app's on the app's address, the store's own on the store's).
 * No secret refuses everything: a body signed with an empty one is anybody's.
 */
export function verifyNinetyNineFoodSignature(
  rawBody: string,
  signature: string | null,
  webhookSecret: string | null,
): boolean {
  if (!webhookSecret || !signature) return false;
  // MD5 is the only algorithm 99Food signs with; the choice is not ours.
  const expected = Buffer.from(createHash("md5").update(rawBody + webhookSecret, "utf8").digest("hex"), "utf8");
  const given = Buffer.from(signature.trim().toLowerCase(), "utf8");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** What reading an event needs from the host's words. */
export interface NinetyNineFoodEventOptions
  extends NinetyNineFoodOrderOptions,
    NinetyNineFoodCancelRequestCopy,
    NinetyNineFoodRefundRequestCopy {}

/** What the engine does for each type it acts on besides `orderNew`. Any other type is recorded and acts on nothing. */
const ACTS_ON: ReadonlyMap<string, Partial<NormalizedEvent>> = new Map([
  // Accepted in 99Food's own app, or the echo of our own confirm.
  ["orderConfirm", { marketplaceConfirmed: true }],
  ["orderCancel", { cancelled: true }],
  ["orderFinish", { lifecycle: "CONCLUDED" }],
  // Names the order and nothing else: what is left of it is read.
  ["orderPartialCancel", { orderChanged: true }],
]);

/** Types an order has at most one of: a resend is the same event, whatever its timestamp. */
const ONCE_PER_ORDER: ReadonlySet<string> = new Set(["orderNew", "orderConfirm", "orderReady", "orderCancel", "orderFinish"]);
/** The buyer's applications, resent until answered: one event per `apply_id`. */
const ONCE_PER_APPLICATION: ReadonlySet<string> = new Set(["orderCancelApply", "orderRefundApply"]);

/** `data` as sent (an object or a list), or read from JSON text. Unreadable text stays text: it names nothing. */
function dataOf(payload: unknown): unknown {
  const data = pick(payload, "data");
  if (typeof data !== "string") return data;
  try {
    return parseJsonSafeIntegers(data);
  } catch {
    return data;
  }
}

/**
 * The key a resend collides on: 99Food sends no event id. A type that can
 * happen twice to one order (a courier's step, a partial cancellation), or an
 * event missing the id its key needs, is told apart by its moment and content.
 */
function eventIdOf(payload: unknown, type: string, orderId: string | null, data: unknown): string {
  if (orderId && ONCE_PER_ORDER.has(type)) return `${orderId}:${type}`;
  const applyId = firstString(data, [["apply_id"]]);
  if (orderId && applyId && ONCE_PER_APPLICATION.has(type)) return `${orderId}:${type}:${applyId}`;
  const about = orderId ?? firstString(payload, [["app_shop_id"]]) ?? "";
  const content = createHash("sha256").update(JSON.stringify(data) ?? "", "utf8").digest("hex");
  return `${about}:${type}:${firstString(payload, [["timestamp"]]) ?? ""}:${content}`;
}

/**
 * The order an `orderNew` carries or, when it carries none this adapter can
 * read, the mark that has it fetched. One that says it is already cancelled is
 * fetched too: the fetch is what refuses it, with who cancelled.
 */
function newOrder(data: unknown, options: NinetyNineFoodOrderOptions): Partial<NormalizedEvent> {
  const order = cancellationOf(data) === null ? normalizeNinetyNineFoodOrder(data, options) : null;
  return order ? { order } : { orderToFetch: true };
}

type RequestReader = (data: unknown, options: NinetyNineFoodEventOptions) => NormalizedDisputeOpened | null;

/** The buyer's applications, each read into a dispute of the order. */
const REQUESTS: ReadonlyMap<string, RequestReader> = new Map<string, RequestReader>([
  ["orderCancelApply", ninetyNineFoodCancelRequest],
  ["orderRefundApply", ninetyNineFoodRefundRequest],
]);

/** What an event about an order says. */
function aboutOrder(eventType: string, data: unknown, options: NinetyNineFoodEventOptions): Partial<NormalizedEvent> | undefined {
  if (eventType === "orderNew") return newOrder(data, options);
  const read = REQUESTS.get(eventType);
  if (!read) return ACTS_ON.get(eventType);
  const request = read(data, options);
  return request ? { dispute: { kind: "opened", dispute: request } } : undefined;
}

/**
 * Normalize one delivery, parsed with `parseJsonSafeIntegers` (its ids are
 * 64-bit integers). Null only when it names no `type`. An event that names no
 * order is recorded and acts on nothing.
 */
export function normalizeNinetyNineFoodEvent(payload: unknown, options: NinetyNineFoodEventOptions): NormalizedEvent | null {
  const eventType = asString(pick(payload, "type"));
  if (!eventType) return null;
  const data = dataOf(payload);
  const externalOrderId = firstString(data, [["order_id"]]);
  return {
    provider: NINETY_NINE_FOOD_PROVIDER,
    eventId: eventIdOf(payload, eventType, externalOrderId, data),
    eventType,
    externalMerchantId: firstString(payload, [["app_shop_id"]]),
    externalOrderId,
    order: null,
    cancelled: false,
    ...(externalOrderId ? aboutOrder(eventType, data, options) : undefined),
  };
}
