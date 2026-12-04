import type { AdapterCallContext } from "../core/adapter";
import { pick } from "../core/payload-read";
import {
  IFOOD_SHIPPING_API,
  coordinatesValid,
  parsedBody,
  shippingCall,
  shippingPost,
  type IfoodShippingErrorCode,
  type IfoodShippingFailure,
  type IfoodShippingRequested,
} from "./shipping-wire";

/**
 * The address half of an order on demand (FUT-5667): the address an order
 * carries, the customer's address flow (confirm, change, accept, deny) and the
 * safe-delivery score, per the `outside` guide (sources in `./shipping-wire.ts`).
 */

const orderUrl = (orderId: string, action: string): string => `${IFOOD_SHIPPING_API}/orders/${encodeURIComponent(orderId)}/${action}`;

/** A delivery address, as the order and an address change carry it. */
export interface IfoodShippingAddress {
  /** 8 digits once sent; anything else in it is dropped. Not sent with a change request. */
  postalCode: string;
  /** Required on an order; optional on a change request. */
  streetNumber: string;
  /** At most 50 characters. */
  streetName: string;
  /** At most 50 characters. */
  complement?: string;
  /** At most 70 characters. */
  reference?: string;
  /** At most 50 characters. */
  neighborhood: string;
  /** 2 to 50 characters. */
  city: string;
  /** Two letters, e.g. SP. */
  state: string;
  /** Two letters, e.g. BR. */
  country: string;
  latitude: number;
  longitude: number;
}

const trimmed = (value: string | undefined): string => (value ?? "").trim();

/** Every field within the `outside` guide's documented lengths. Never cut: a cut street can send the courier elsewhere. */
function withinLengths(address: IfoodShippingAddress): boolean {
  const max: [string | undefined, number][] = [
    [address.streetName, 50],
    [address.neighborhood, 50],
    [address.city, 50],
    [address.complement, 50],
    [address.reference, 70],
  ];
  return max.every(([value, limit]) => trimmed(value).length <= limit) && trimmed(address.city).length !== 1;
}

/** The fields both kinds require, in range: street, neighbourhood, city, state, country and the point. */
function requiredValid(address: IfoodShippingAddress): boolean {
  const present = [address.streetName, address.neighborhood, address.city].every((v) => trimmed(v) !== "");
  const letters = /^[A-Za-z]{2}$/.test(address.state) && /^[A-Za-z]{2}$/.test(address.country);
  return present && letters && withinLengths(address) && coordinatesValid(address);
}

/** Only the fields that hold something. */
function optionalFields(address: IfoodShippingAddress): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const key of ["streetNumber", "complement", "reference"] as const) {
    const value = trimmed(address[key]);
    if (value !== "") fields[key] = value;
  }
  return fields;
}

/**
 * The address body, or null when iFood would refuse it. `order`: the order's
 * `deliveryAddress` (postal code and street number required). `change`: the
 * change request's body (`streetNumber` optional, no postal code).
 */
export function ifoodShippingAddressBody(address: IfoodShippingAddress, kind: "order" | "change"): Record<string, unknown> | null {
  const postalCode = address.postalCode.replace(/\D/g, "");
  const orderValid = postalCode.length === 8 && trimmed(address.streetNumber) !== "";
  if ((kind === "order" && !orderValid) || !requiredValid(address)) return null;
  return {
    ...(kind === "order" ? { postalCode } : {}),
    ...optionalFields(address),
    streetName: trimmed(address.streetName),
    neighborhood: trimmed(address.neighborhood),
    city: trimmed(address.city),
    state: address.state.toUpperCase(),
    country: address.country.toUpperCase(),
    coordinates: { latitude: address.latitude, longitude: address.longitude },
  };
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
  if (result.kind === "unavailable" && ADDRESS_REFUSALS.has(result.code)) {
    return { kind: "address-change-refused", status: result.status, code: result.code };
  }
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
 * integrator's own screen. Its body has no postal code and an optional street
 * number. Given the `original` point, a move past 500 m is refused here,
 * before iFood would (`MaxDistanceHigherThanAllowed`).
 */
export function ifoodShippingRequestAddressChange(
  ctx: AdapterCallContext,
  orderId: string,
  address: IfoodShippingAddress,
  idempotencyKey: string,
  original?: { latitude: number; longitude: number },
): Promise<IfoodAddressChangeResult> {
  const body = ifoodShippingAddressBody(address, "change");
  if (body === null) return Promise.resolve({ kind: "invalid", reason: "ADDRESS" });
  if (original && metersBetween(original, address) > IFOOD_SHIPPING_ADDRESS_CHANGE_MAX_METERS) {
    return Promise.resolve({ kind: "invalid", reason: "ADDRESS_TOO_FAR" });
  }
  return addressPost(ctx, orderUrl(orderId, "deliveryAddressChangeRequest"), idempotencyKey, body);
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
