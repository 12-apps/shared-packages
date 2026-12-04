import type { AdapterCallContext } from "../core/adapter";
import { pick } from "../core/payload-read";
import { IFOOD_API, ifoodTokenKey, withIfoodToken } from "./outbound";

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
 * Every error code the Shipping guides document for a 400 (and the address
 * answers' 409s). Anything else iFood names is read as `UNKNOWN`, so a code a
 * host branches on is always one of these.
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
    | "ITEMS"
    | "DISPLAY_ID"
    | "CANCELLATION_CODE";
}

/** How a Shipping call can fail. */
export type IfoodShippingFailure =
  /** A documented "not now / not here" answer: iFood's code, and whether the guides say to try again later. */
  | { kind: "unavailable"; status: number; code: IfoodShippingErrorCode; transient: boolean }
  /** Any other final 4xx. The message names the status and code only: an answer body can echo a customer. */
  | { kind: "refused"; status: number; message: string; own?: true }
  /** 408, 425, 429, 5xx, a lost read, a lost token grant: nothing was changed, ask again (with backoff). */
  | { kind: "retry"; reason: string }
  /**
   * A state-changing request was SENT and no answer came back: iFood may have
   * taken it. Never retried blindly; a retry goes with the SAME idempotency key.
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

const TRANSIENT_STATUSES = new Set([408, 425, 429]);

/** A non-2xx answer as the client's failure. iFood's message is never kept. */
function failureOf(status: number, body: string): IfoodShippingFailure {
  const code = errorCodeOf(body);
  if (status >= 500 || TRANSIENT_STATUSES.has(status) || status < 400) return { kind: "retry", reason: `iFood Shipping answered ${status}` };
  // The guides document their codes on 400s, and on the address answers' 409s.
  if ((status === 400 || status === 409) && code !== null) return { kind: "unavailable", status, code, transient: TRANSIENT_CODES.has(code) };
  return { kind: "refused", status, message: `iFood Shipping answered ${status}${code ? ` ${code}` : ""}` };
}

/** Forget a cached token that expires within the homologation's 5-minute window. A linked grant renews itself. */
function renewAhead(ctx: AdapterCallContext): void {
  if (ctx.grant) return;
  const key = ifoodTokenKey(ctx);
  const cached = ctx.tokens.get(key);
  if (cached && cached.expiresAt - ctx.now.getTime() <= IFOOD_SHIPPING_TOKEN_REFRESH_AHEAD_MS) ctx.tokens.delete(key);
}

interface ShippingRequest {
  method: "GET" | "POST";
  url: string;
  body?: unknown;
  /** Required on every POST: sent as `Idempotency-Key` (Shipping homologation, "Idempotência"). */
  idempotencyKey?: string;
}

/**
 * One authenticated Shipping call. A 401 renews the token once
 * (`withIfoodToken`). A throw before the request left (the token grant) is a
 * retry; a throw after a POST left is `uncertain`; a lost GET is a retry.
 */
export async function shippingCall(ctx: AdapterCallContext, request: ShippingRequest): Promise<IfoodShippingAnswer> {
  let sent = false;
  try {
    renewAhead(ctx);
    const response = await withIfoodToken(ctx, (token) => {
      sent = true;
      return ctx.http({
        method: request.method,
        url: request.url,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(request.body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(request.idempotencyKey === undefined ? {} : { "Idempotency-Key": request.idempotencyKey }),
        },
        ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
      });
    });
    if (response === null) return { kind: "retry", reason: "iFood refused the token" };
    if ("kind" in response) return response.kind === "accepted" ? { kind: "retry", reason: "no token" } : response;
    if (response.status >= 200 && response.status < 300) return { kind: "answer", status: response.status, body: response.body };
    return failureOf(response.status, response.body);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return sent && request.method === "POST" ? { kind: "uncertain", reason } : { kind: "retry", reason };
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
