import type { AdapterCallContext } from "../core/adapter";
import { forgetToken } from "../core/adapter-token";
import { pick } from "../core/payload-read";
import { IFOOD_API, IFOOD_TOKEN_URL, ifoodTokenKey, withIfoodToken } from "./token";

/**
 * The wire half every iFood SHIPPING call shares (FUT-5667, FUT-5666): the
 * base URL, the token, the idempotency key and how an answer reads. The calls
 * themselves are `./shipping.ts` and `./shipping-orders.ts`.
 *
 * Read off iFood's Shipping guides on 2026-12-04, each page's markdown source:
 *
 * - https://developer.ifood.com.br/pt-BR/docs/food/guides/modules/shipping/endpoints
 * - https://developer.ifood.com.br/pt-BR/docs/food/guides/modules/shipping/inside
 * - https://developer.ifood.com.br/pt-BR/docs/food/guides/modules/shipping/outside
 * - https://developer.ifood.com.br/pt-BR/docs/food/guides/modules/shipping/homologacao
 * - https://developer.ifood.com.br/pt-BR/docs/food/guides/modules/shipping/best-practices-troubleshooting/boas-praticas-e-troubleshooting
 *
 * Which app: Shipping is a module of the store's PDV (Delivery) app, the one
 * whose token carries the `shipping` scope for the stores that authorized it.
 * The context is used as the host hands it, a linked store's grant included,
 * unlike the Logistics module's own app (`./logistics.ts`).
 *
 * Tests never reach iFood: the HTTP client is the host's port.
 */

export const IFOOD_SHIPPING_API = `${IFOOD_API}/shipping/v1.0`;

/**
 * The Shipping homologation's token rule: "Renove tokens antes do vencimento
 * (recomendado: 5 minutos antes)". A Shipping call renews a cached token this
 * close to its expiry; outside the window the cached one is used.
 */
export const IFOOD_SHIPPING_TOKEN_REFRESH_AHEAD_MS = 5 * 60_000;

/**
 * Every error code iFood answers a Shipping 400 with (and the address answers'
 * 409s) that the engine names. Anything else iFood names is read as `UNKNOWN`,
 * so a code a host branches on is always one of these.
 *
 * The guides document all but the last three. Those were measured on iFood's
 * test merchant on 2026-12-13 (FUT-6914), not documented:
 *
 * - `OrderAlreadyHasRequestedDriver`: the order already has a driver request.
 *   iFood answers it to `requestDriver` whatever the idempotency key or the
 *   quote, before and after a courier is assigned, and to the order's quote
 *   (`deliveryAvailabilities`). It judges the order, not the key.
 * - `RequestDriverUnavailable`: `requestDriver` on an order whose state no
 *   longer takes one (a cancelled order).
 * - `OrderStatusInvalid`: the order's quote on such an order.
 */
export const IFOOD_SHIPPING_ERROR_CODES = [
  "BadRequest",
  "BadRequestCustomer",
  "BadRequestMerchant",
  "DeliveryDistanceTooHigh",
  "OffOpeningHours",
  "OriginNotFound",
  "ServiceAreaMismatch",
  "HighDemand",
  "MerchantStatusAvailability",
  "MerchantEasyDeliveryDisabled",
  "InvalidPaymentMethods",
  "SaturatedOfflinePayment",
  "NRELimitExceeded",
  "UnavailableFleet",
  "PaymentMethodNotFound",
  "PaymentTotalInvalid",
  "OrderNotFound",
  "OrderWithoutSafeDelivery",
  "ChangeAddressOperationConflict",
  "ChangeAddressOperationNotStarted",
  "MaxDistanceHigherThanAllowed",
  "RegionMismatch",
  "OrderAlreadyHasRequestedDriver",
  "RequestDriverUnavailable",
  "OrderStatusInvalid",
] as const;

export type IfoodShippingErrorCode = (typeof IFOOD_SHIPPING_ERROR_CODES)[number] | "UNKNOWN";

/**
 * The codes iFood tells the integrator to try again later ("Tente novamente
 * em alguns minutos", "Aguarde conclusão de entregas"): the moment, not the
 * order, is the problem.
 */
const TRANSIENT_CODES: ReadonlySet<string> = new Set(["HighDemand", "OffOpeningHours", "NRELimitExceeded", "UnavailableFleet"]);

/** A call refused here, before reaching iFood: nothing was sent. */
export interface IfoodShippingInvalid {
  kind: "invalid";
  reason:
    | "IDEMPOTENCY_KEY"
    | "QUOTE_EXPIRED"
    | "COORDINATES"
    | "CUSTOMER_NAME"
    | "CUSTOMER_PHONE"
    | "ADDRESS"
    | "ADDRESS_TOO_FAR"
    | "MERCHANT_FEE"
    | "PREPARATION_TIME"
    | "ITEMS"
    | "DISPLAY_ID"
    | "CALL_KEY"
    | "CANCELLATION_CODE"
    | "CANCELLATION_REASON";
}

/** How a Shipping call can fail. */
export type IfoodShippingFailure =
  /** A named (documented or measured) "not now / not here" answer: iFood's code, and whether the guides say to try again later. */
  | { kind: "unavailable"; status: number; code: IfoodShippingErrorCode; transient: boolean }
  /** Any other final 4xx. The message names the status and code only: an answer body can echo a customer. */
  | { kind: "refused"; status: number; message: string; own?: true }
  /**
   * Nothing was changed, ask again (with backoff): a read answered 408, 425,
   * 429 or 5xx, a POST answered 425, 429 or 503, a lost read, a lost token grant.
   */
  | { kind: "retry"; reason: string }
  /**
   * A state-changing request was SENT and may have been applied: no answer
   * came back, or a POST was answered 408, 500, 502, 504 (or another 5xx but
   * 503). Never retried blindly. A create is never sent again at all: iFood
   * does not deduplicate it by key (each send makes a new order); its order is
   * found with `ifoodShippingOrderDetails` and matched on the call key.
   */
  | { kind: "uncertain"; reason: string }
  | IfoodShippingInvalid;

/** A state-changing call iFood took (2xx). Its outcome arrives as an event. */
export interface IfoodShippingRequested {
  kind: "requested";
}

/** An answer read as the client acts on it: the 2xx body, or a failure. */
type IfoodShippingAnswer = { kind: "answer"; status: number; body: string } | IfoodShippingFailure;

/**
 * The caller's idempotency key: stable for one logical operation (an order's
 * creation, its cancel), never minted per attempt, so a retry carries the key
 * of the request it repeats.
 */
export function idempotencyKeyValid(key: string): boolean {
  return /^[\w:.-]{1,255}$/.test(key);
}

/** iFood's `code` from an error body, as the closed set. */
function errorCodeOf(body: string): IfoodShippingErrorCode | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body) as unknown;
  } catch {
    return null;
  }
  const code = pick(parsed, "code");
  if (typeof code !== "string") return null;
  return (IFOOD_SHIPPING_ERROR_CODES as readonly string[]).includes(code) ? (code as IfoodShippingErrorCode) : "UNKNOWN";
}

/** Statuses that say "ask again later" for a read: nothing was changed. */
const READ_RETRY_STATUSES = new Set([408, 425, 429]);

/**
 * Statuses that say iFood did not process a state-changing request: 425 and
 * 429 refuse it before processing, 503 is the documented "unavailable". Any
 * other 5xx, and a 408, may come after iFood applied it (a gateway timing out
 * after the write), so a POST answered so is `uncertain`, never `retry`: until
 * iFood confirms it drops a duplicate by `Idempotency-Key`, a blind re-send
 * could make a second delivery.
 */
const POST_RETRY_STATUSES = new Set([425, 429, 503]);

/** Whether a non-2xx answer says "ask again": per method (see the two sets above). */
function retriable(method: "GET" | "POST", status: number): boolean {
  if (method === "POST") return POST_RETRY_STATUSES.has(status);
  return status >= 500 || READ_RETRY_STATUSES.has(status) || POST_RETRY_STATUSES.has(status);
}

/** A POST answer that may come after iFood applied it. */
const mayBeApplied = (method: "GET" | "POST", status: number): boolean => method === "POST" && (status >= 500 || status === 408);

/** A non-2xx answer as the client's failure. iFood's message is never kept. */
function failureOf(method: "GET" | "POST", status: number, body: string): IfoodShippingFailure {
  const code = errorCodeOf(body);
  const reason = `iFood Shipping answered ${status}`;
  if (status >= 400 && retriable(method, status)) return { kind: "retry", reason };
  if (mayBeApplied(method, status)) return { kind: "uncertain", reason };
  // iFood names its codes (documented or measured) on 400s, and on the address answers' 409s; a 3xx is refused.
  if ((status === 400 || status === 409) && code !== null) return { kind: "unavailable", status, code, transient: TRANSIENT_CODES.has(code) };
  return { kind: "refused", status, message: `${reason}${code ? ` ${code}` : ""}` };
}

/** Forget a cached token that expires within the homologation's 5-minute window. A linked grant renews itself. */
async function renewAhead(ctx: AdapterCallContext): Promise<void> {
  if (ctx.grant) return;
  const key = ifoodTokenKey(ctx);
  const cached = await ctx.tokens.get(key);
  if (cached && cached.expiresAt - ctx.now.getTime() <= IFOOD_SHIPPING_TOKEN_REFRESH_AHEAD_MS) await forgetToken(ctx.tokens, key, cached.token);
}

interface ShippingRequest {
  method: "GET" | "POST";
  url: string;
  body?: unknown;
  /** Required on every POST: sent as `Idempotency-Key` (Shipping homologation, "Idempotência"). */
  idempotencyKey?: string;
}

/** A call's answer before a non-2xx is read: the 2xx body, iFood's non-2xx status and body, or a failure. */
type ShippingExchange = IfoodShippingAnswer | { kind: "rejected"; status: number; body: string };

/**
 * One authenticated Shipping call. A 401 renews the token once
 * (`withIfoodToken`). A throw before the request left (the token grant, or
 * after a 401) is a retry; a throw after a POST left is `uncertain`; a lost
 * GET is a retry.
 */
export async function shippingCall(ctx: AdapterCallContext, request: ShippingRequest): Promise<IfoodShippingAnswer> {
  const exchange = await shippingExchange(ctx, request);
  return exchange.kind === "rejected" ? failureOf(request.method, exchange.status, exchange.body) : exchange;
}

/** iFood's order is already cancelled: nothing is left to withdraw. */
export interface IfoodShippingAlreadyCancelled {
  kind: "already-cancelled";
}

/**
 * iFood's answer that the order is already cancelled, measured on QA
 * (2026-12-14, PAL-51 row 36, FUT-6988): a `cancellationReasons` read of a
 * cancelled order is answered `400 {"code":"400 BAD_REQUEST","message":"Order
 * … is already cancelled"}`. The code is generic, so only the message names
 * it. Should iFood reword it, the answer reads as any other 400 again.
 */
function alreadyCancelled(status: number, body: string): boolean {
  if (status !== 400) return false;
  const message = pick(parsedBody(body), "message");
  return typeof message === "string" && /already cancel/i.test(message);
}

/** A Shipping read that also names iFood's "already cancelled" answer (above); otherwise as `shippingCall`. */
export async function shippingCancellableRead(ctx: AdapterCallContext, url: string): Promise<IfoodShippingAnswer | IfoodShippingAlreadyCancelled> {
  const exchange = await shippingExchange(ctx, { method: "GET", url });
  if (exchange.kind !== "rejected") return exchange;
  if (alreadyCancelled(exchange.status, exchange.body)) return { kind: "already-cancelled" };
  return failureOf("GET", exchange.status, exchange.body);
}

const NO_GRANT = "iFood token request got no answer";

/** The context with a lost token grant said in fixed words: a host client's error text can carry a URL or a body. */
const quietGrant = (ctx: AdapterCallContext): AdapterCallContext => ({
  ...ctx,
  http: async (request) => {
    try {
      return await ctx.http(request);
    } catch (error) {
      throw request.url === IFOOD_TOKEN_URL ? new Error(NO_GRANT) : error;
    }
  },
});

async function shippingExchange(ctx: AdapterCallContext, request: ShippingRequest): Promise<ShippingExchange> {
  let sent = false;
  try {
    await renewAhead(ctx);
    const response = await withIfoodToken(quietGrant(ctx), async (token) => {
      sent = true;
      const answer = await ctx.http({
        method: request.method,
        url: request.url,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(request.body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(request.idempotencyKey === undefined ? {} : { "Idempotency-Key": request.idempotencyKey }),
        },
        ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
      });
      // A 401 or a 403 was refused before anything was applied: the next attempt starts unsent.
      if (answer.status === 401 || answer.status === 403) sent = false;
      return answer;
    });
    if (response === null) return { kind: "retry", reason: "iFood refused the token" };
    if ("kind" in response) return response.kind === "accepted" ? { kind: "retry", reason: "no token" } : response;
    if (response.status >= 200 && response.status < 300) return { kind: "answer", status: response.status, body: response.body };
    return { kind: "rejected", status: response.status, body: response.body };
  } catch {
    // Fixed reasons: a host client's error text can carry a URL or an answer body.
    if (sent && request.method === "POST") return { kind: "uncertain", reason: "iFood Shipping request sent, no answer" };
    return { kind: "retry", reason: sent ? "iFood Shipping read got no answer" : NO_GRANT };
  }
}

/** A state-changing POST whose 2xx says only "taken". */
export async function shippingPost(
  ctx: AdapterCallContext,
  url: string,
  idempotencyKey: string,
  body?: unknown,
): Promise<IfoodShippingRequested | IfoodShippingFailure> {
  if (!idempotencyKeyValid(idempotencyKey)) return { kind: "invalid", reason: "IDEMPOTENCY_KEY" };
  const answer = await shippingCall(ctx, { method: "POST", url, body, idempotencyKey });
  return answer.kind === "answer" ? { kind: "requested" } : answer;
}

/** A JSON body, or null. */
export function parsedBody(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

/** A finite number at `key`, or null. */
export function numberAt(source: unknown, ...path: string[]): number | null {
  const value = pick(source, ...path);
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Cents as iFood's reais, two decimals. */
export const reais = (cents: number): number => Math.round(cents) / 100;

/** Coordinates a delivery can be at. */
export function coordinatesValid(point: { latitude: number; longitude: number }): boolean {
  const { latitude, longitude } = point;
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
}

/**
 * How long to wait before an attempt (1-based) of a call that answered
 * `retry`: the best-practices guide's table, 2x with jitter (immediate, 1 s,
 * 2 s, 4 s, 8 s, each plus under a second), at most 5 attempts. Null: stop.
 * The host's job schedules it; the client never sleeps.
 */
export function ifoodShippingRetryDelayMs(attempt: number, random: () => number = Math.random): number | null {
  if (!Number.isInteger(attempt) || attempt < 1 || attempt > 5) return null;
  if (attempt === 1) return 0;
  return 2 ** (attempt - 2) * 1000 + Math.floor(random() * 1000);
}
