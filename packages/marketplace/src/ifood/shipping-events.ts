import { firstDate, firstString, pick } from "../core/payload-read";
import type { NormalizedCourierEvent } from "../core/types";
import { readIfoodCourierEvent } from "./courier";

/**
 * The Shipping events iFood's stream carries (FUT-5667, FUT-5666), read off
 * the `inside` and `outside` Shipping guides and the Order module's events page
 * (https://developer.ifood.com.br/pt-BR/docs/food/guides/modules/order/events),
 * 2026-12-04. The deliveries, the acknowledgement and the deduplication by
 * event id are the engine's existing ones (the engine polls nothing: events
 * arrive through `deliver`); the adapter marks these `shipping`, the engine
 * offers them to the host's `shippingEvent` port (FUT-6431), and this reads one.
 *
 * `salesChannel` tells the two kinds apart: `POS` for an order placed off the
 * platform, `IFOOD` for one placed on it. It is returned as it came; the host
 * filters. An order placed off the platform is never ingested as a pedido
 * (FUT-6944, `readOffPlatform` in `./normalize.ts`).
 *
 * `DELIVERY_DROP_CODE_REQUESTED` carries the customer's code in
 * `metadata.CODE`; it is NOT read: the code stays on iFood's tracking page,
 * and never reaches a result a log could print.
 */

/** The Shipping events that carry nothing past the order and the time. */
export const IFOOD_SHIPPING_EVENT_TYPES = [
  "REQUEST_DRIVER",
  "REQUEST_DRIVER_SUCCESS",
  "REQUEST_DRIVER_FAILED",
  "DELIVERY_DROP_CODE_REQUESTED",
  "DELIVERY_IN_TRANSIT",
  "DELIVERY_CONCLUDED",
  "DELIVERY_CANCELLED",
  "DELIVERY_CANCELLATION_REQUESTED",
  "DELIVERY_CANCELLATION_REQUEST_ACCEPTED",
  "DELIVERY_CANCELLATION_REQUEST_REJECTED",
  "CANCELLATION_REQUESTED",
  "CANCELLED",
  "DELIVERY_ADDRESS_CHANGE_USER_CONFIRMED",
  "DELIVERY_ADDRESS_CHANGE_ACCEPTED",
] as const;

export type IfoodShippingEventType = (typeof IFOOD_SHIPPING_EVENT_TYPES)[number];

/** The address a change request names. */
export interface IfoodShippingEventAddress {
  streetName: string | null;
  streetNumber: string | null;
  complement: string | null;
  reference: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
}

/**
 * The names an off-platform order's end goes by (FUT-8992): the Shipping
 * module's own, and the order's `CONCLUDED` with its code `CON`, which end the
 * same courier's run. All three read as `DELIVERY_CONCLUDED`.
 */
const DELIVERY_ENDS: ReadonlySet<string> = new Set(["DELIVERY_CONCLUDED", "CONCLUDED", "CON"]);
const OFF_PLATFORM_CHANNEL = "POS";

interface EventBase {
  eventId: string;
  orderId: string;
  salesChannel: string | null;
  at: Date | null;
}

export type IfoodShippingEvent =
  | (EventBase & { type: IfoodShippingEventType })
  | (EventBase & { type: "DELIVERY_ADDRESS_CHANGE_REQUESTED"; address: IfoodShippingEventAddress })
  /**
   * The order's cancel failed; `reason` is iFood's code from
   * `metadata.CANCELLATION_REQUEST_FAILED_REASON` (e.g.
   * `ACCOUNT_IS_NOT_LINKED_TO_THE_STORE`), a code, never customer data.
   */
  | (EventBase & { type: "CANCELLATION_REQUEST_FAILED"; reason: string | null })
  /** `action` is `region-mismatch` when iFood denied it itself. */
  | (EventBase & { type: "DELIVERY_ADDRESS_CHANGE_DENIED"; action: string | null })
  /** The `ASSIGN_DRIVER` family, read by the courier reader (FUT-5665). */
  | (EventBase & { type: "COURIER"; courier: NormalizedCourierEvent });

const SIMPLE: ReadonlySet<string> = new Set(IFOOD_SHIPPING_EVENT_TYPES);

function metadataOf(payload: unknown): unknown {
  const raw = pick(payload, "metadata");
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function numberAt(source: unknown, ...path: string[]): number | null {
  const value = pick(source, ...path);
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function addressOf(metadata: unknown): IfoodShippingEventAddress {
  const address = pick(metadata, "address");
  const field = (key: string): string | null => firstString(address, [[key]]);
  return {
    streetName: field("streetName"),
    streetNumber: field("streetNumber"),
    complement: field("complement"),
    reference: field("reference"),
    neighborhood: field("neighborhood"),
    city: field("city"),
    state: field("state"),
    country: field("country"),
    latitude: numberAt(address, "coordinates", "latitude"),
    longitude: numberAt(address, "coordinates", "longitude"),
  };
}

const typeOf = (payload: unknown): string => (firstString(payload, [["fullCode"], ["code"]]) ?? "").toUpperCase();

/**
 * Whether an order, or an event of one, says it was placed off the platform:
 * `salesChannel` tells a sale made on iFood (`IFOOD`) from the integrator's own
 * Shipping order (`POS`), which iFood serves as `orderType: "OFF_PLATFORM"`
 * (measured, PAL-51, FUT-6944). Either field is enough.
 */
export function statesOffPlatform(source: unknown): boolean {
  return (
    firstString(source, [["salesChannel"]])?.toUpperCase() === OFF_PLATFORM_CHANNEL ||
    firstString(source, [["orderType"]])?.toUpperCase() === "OFF_PLATFORM"
  );
}

/** An end that names neither a channel nor an order type, stating the off-platform one; null for any other event. */
export function unstatedOffPlatformEnd(payload: unknown): object | null {
  if (!DELIVERY_ENDS.has(typeOf(payload)) || typeof payload !== "object" || payload === null) return null;
  if (firstString(payload, [["salesChannel"], ["orderType"]]) !== null) return null;
  return { ...payload, salesChannel: OFF_PLATFORM_CHANNEL };
}

/**
 * A Shipping event, or null for any other event, or one with no id or order.
 * The end of an off-platform order is `DELIVERY_CONCLUDED` of `POS` under any
 * of its names; `CONCLUDED` of any other order is no Shipping event.
 */
export function readIfoodShippingEvent(payload: unknown): IfoodShippingEvent | null {
  const type = typeOf(payload);
  const eventId = firstString(payload, [["id"], ["eventId"]]);
  const orderId = firstString(payload, [["orderId"]]);
  if (eventId === null || orderId === null) return null;
  const base: EventBase = { eventId, orderId, salesChannel: firstString(payload, [["salesChannel"]]), at: firstDate(payload, [["createdAt"]]) };
  if (DELIVERY_ENDS.has(type) && statesOffPlatform(payload)) return { ...base, type: "DELIVERY_CONCLUDED", salesChannel: OFF_PLATFORM_CHANNEL };
  if (SIMPLE.has(type)) return { ...base, type: type as IfoodShippingEventType };
  if (type === "DELIVERY_ADDRESS_CHANGE_REQUESTED") return { ...base, type, address: addressOf(metadataOf(payload)) };
  if (type === "CANCELLATION_REQUEST_FAILED") {
    return { ...base, type, reason: firstString(metadataOf(payload), [["CANCELLATION_REQUEST_FAILED_REASON"]]) };
  }
  if (type === "DELIVERY_ADDRESS_CHANGE_DENIED") return { ...base, type, action: firstString(metadataOf(payload), [["action"]]) };
  const courier = readIfoodCourierEvent(payload, type);
  return courier ? { ...base, type: "COURIER", courier } : null;
}
