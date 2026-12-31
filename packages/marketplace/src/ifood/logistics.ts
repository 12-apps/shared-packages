import type { DeliveryCodeAnswer, LogisticsVehicle, MarketplaceLogistics } from "../core/logistics";
import { answered, outboundResultOf, type AdapterCallContext, type OutboundResult } from "../core/adapter";
import { IFOOD_API, withIfoodToken } from "./token";

/**
 * iFood's LOGISTICS module (FUT-5988): the store's own motoboy carries an
 * iFood order, and the software reports each step of that delivery to iFood,
 * so the customer follows it in the iFood app.
 *
 * Wire format only, like `./outbound.ts`: the URLs, the bodies and how each
 * answer reads. Which step is sent when, and the job that sends it, are the
 * caller's. Read off iFood's Logistics guides on 2026-12-01 (the ticket's
 * comment lists the pages):
 *
 * - base `https://merchant-api.ifood.com.br/logistics/v1.0`;
 * - `POST /orders/{id}/assignDriver` with `workerName`, `workerPhone`,
 *   `workerVehicleType`;
 * - `POST /orders/{id}/goingToOrigin`, `/arrivedAtOrigin`, `/dispatch`,
 *   `/arrivedAtDestination`, no body;
 * - `POST /orders/{id}/verifyDeliveryCode` with `code`, answering `success`;
 * - the steps go in a strict order: out of order is 409, verifying before the
 *   code was requested (`DELIVERY_DROP_CODE_REQUESTED`) is 412, a wrong code
 *   is 422. The step calls are asynchronous (202): their outcome is an event.
 * - measured on a real test order (FUT-6227, 2026-12-06): a 422 is NOT always
 *   a wrong code. An order the store never confirmed answers 422 with
 *   `{"code":"ORDER_NOT_AVAILABLE_FOR_HANDSHAKE"}`, whatever code is typed.
 * - measured on a second test order (FUT-6227, 2026-12-07): a wrong code is a
 *   400 `{"errorType":"NOT_FOUND","description":"Confirmation code is invalid","code":"400"}`,
 *   and the right code is a 200 with an EMPTY body, no `success`.
 *
 * Logistics is a SEPARATE iFood app (category Logística, centralized), so the
 * context carries THAT app's credentials, never the store's PDV app: its
 * token is cached under its own client id by `bearer`, apart from the PDV
 * app's. No GPS: the guides have no endpoint for the motoboy's position.
 *
 * Tests never reach iFood: the HTTP client is the host's port.
 */

const logisticsUrl = (externalOrderId: string, action: string): string =>
  `${IFOOD_API}/logistics/v1.0/orders/${encodeURIComponent(externalOrderId)}/${action}`;

/** The vehicles iFood takes in `workerVehicleType`. */
export const IFOOD_LOGISTICS_VEHICLES = [
  "BICYCLE",
  "ONFOOT",
  "PATINETE",
  "EBIKE",
  "SUPERBIKE",
  "CAR",
  "MOTORCYCLE",
  "MOTORBIKE",
] as const;

export type IfoodLogisticsVehicle = (typeof IFOOD_LOGISTICS_VEHICLES)[number];

/** The steps after the driver is assigned, in the one order iFood accepts them. */
export const IFOOD_LOGISTICS_STEPS = ["GOING_TO_ORIGIN", "ARRIVED_AT_ORIGIN", "DISPATCHED", "ARRIVED_AT_DESTINATION"] as const;

export type IfoodLogisticsStep = (typeof IFOOD_LOGISTICS_STEPS)[number];

const STEP_ACTION: Readonly<Record<IfoodLogisticsStep, string>> = {
  GOING_TO_ORIGIN: "goingToOrigin",
  ARRIVED_AT_ORIGIN: "arrivedAtOrigin",
  DISPATCHED: "dispatch",
  ARRIVED_AT_DESTINATION: "arrivedAtDestination",
};

/**
 * The steps still owed, in order, to reach `target` when `lastSent` is the
 * last one iFood took (null: only the driver was assigned). Empty when the
 * target was already passed: iFood answers a repeated or earlier step with
 * 409, so it is never sent.
 */
export function ifoodLogisticsStepsTo(lastSent: IfoodLogisticsStep | null, target: IfoodLogisticsStep): IfoodLogisticsStep[] {
  const from = lastSent === null ? 0 : IFOOD_LOGISTICS_STEPS.indexOf(lastSent) + 1;
  const to = IFOOD_LOGISTICS_STEPS.indexOf(target);
  return to < from ? [] : IFOOD_LOGISTICS_STEPS.slice(from, to + 1);
}

/** Who carries the order, as iFood shows them to the customer. */
export interface IfoodLogisticsDriver {
  name: string;
  /**
   * Digits only once sent; anything else in it (spaces, `+`, dashes) is
   * dropped. 10 to 13 digits is this client's own bound, not iFood's.
   */
  phone: string;
  vehicle: IfoodLogisticsVehicle;
}

/** A call refused here, before reaching iFood: nothing was sent. */
export interface IfoodLogisticsInvalid {
  kind: "invalid";
  reason: "DRIVER_NAME" | "DRIVER_PHONE" | "DRIVER_VEHICLE" | "CODE";
}

/**
 * The context a Logistics call runs on: the Logistics app's own credentials,
 * always through a client-credentials grant. A linked store's grant is the
 * PDV app's, so it is dropped here, never used (and never forgotten on a 401).
 */
function logisticsApp(ctx: AdapterCallContext): AdapterCallContext {
  const { http, credentials, environment, tokens, now, merchantId } = ctx;
  return { http, credentials, environment, tokens, now, ...(merchantId === undefined ? {} : { merchantId }) };
}

/**
 * A result with iFood's answer body left out: a validation answer may echo the
 * motoboy's phone or the customer's code, and a result's text reaches logs.
 */
function redacted(result: OutboundResult, status: number): OutboundResult {
  if (result.kind === "refused") return { ...result, message: `iFood Logistics answered ${status}` };
  if (result.kind === "retry") return { kind: "retry", reason: `iFood Logistics answered ${status}` };
  return result;
}

function post(ctx: AdapterCallContext, url: string, body?: unknown): Promise<{ result: OutboundResult; body: string }> {
  let answer = "";
  return answered(async () => {
    const response = await withIfoodToken(logisticsApp(ctx), (token) =>
      ctx.http({
        method: "POST",
        url,
        headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    );
    if (response === null) return { kind: "retry", reason: "iFood refused the token" };
    if ("kind" in response) return response;
    answer = response.body;
    return redacted(outboundResultOf(response), response.status);
  }).then((result) => ({ result, body: answer }));
}

/**
 * `assignDriver`: the store's motoboy takes the order. A second assignment of
 * the same order is iFood's 409, answered as `refused` like any final 4xx.
 */
export async function ifoodLogisticsAssignDriver(
  ctx: AdapterCallContext,
  externalOrderId: string,
  driver: IfoodLogisticsDriver,
): Promise<OutboundResult | IfoodLogisticsInvalid> {
  const name = driver.name.trim();
  const phone = driver.phone.replace(/\D/g, "");
  if (name === "") return { kind: "invalid", reason: "DRIVER_NAME" };
  if (phone.length < 10 || phone.length > 13) return { kind: "invalid", reason: "DRIVER_PHONE" };
  if (!(IFOOD_LOGISTICS_VEHICLES as readonly string[]).includes(driver.vehicle)) return { kind: "invalid", reason: "DRIVER_VEHICLE" };
  const { result } = await post(ctx, logisticsUrl(externalOrderId, "assignDriver"), {
    workerName: name,
    workerPhone: phone,
    workerVehicleType: driver.vehicle,
  });
  return result;
}

/** One step of the delivery. iFood takes it asynchronously: `accepted` means the request was taken. */
export async function ifoodLogisticsStep(ctx: AdapterCallContext, externalOrderId: string, step: IfoodLogisticsStep): Promise<OutboundResult> {
  const { result } = await post(ctx, logisticsUrl(externalOrderId, STEP_ACTION[step]));
  return result;
}

/** What iFood said of the customer's delivery code. */
export type IfoodDeliveryCodeResult =
  | { kind: "verified" }
  /** iFood's `success: false`, or its 422 on the code: the motoboy may type it again. */
  | { kind: "wrong-code" }
  /** iFood's 412: the order never asked for a code (no `DELIVERY_DROP_CODE_REQUESTED`). */
  | { kind: "not-requested" }
  /** iFood's refusal, with its machine error code when the answer carried one (never its free text). */
  | (Extract<OutboundResult, { kind: "refused" }> & { ifoodCode?: string })
  | Exclude<OutboundResult, { kind: "accepted" | "refused" }>
  | IfoodLogisticsInvalid;

/**
 * The 422 iFood answers when the order cannot take a code at all (FUT-6227):
 * no code the motoboy types would pass, so it is a refusal, never a wrong code.
 */
const NOT_AVAILABLE_FOR_HANDSHAKE = "ORDER_NOT_AVAILABLE_FOR_HANDSHAKE";

function errorCodeOf(body: string): string | null {
  try {
    const parsed = JSON.parse(body) as { code?: unknown } | null;
    return typeof parsed?.code === "string" ? parsed.code : null;
  } catch {
    return null;
  }
}

/**
 * The 400 iFood answers to a code that does not match the order's (FUT-6227, measured on a
 * test order on 2026-12-07): `{"errorType":"NOT_FOUND","description":"Confirmation code is invalid"}`.
 */
function isInvalidCodeAnswer(body: string): boolean {
  try {
    const parsed = JSON.parse(body) as { description?: unknown } | null;
    return typeof parsed?.description === "string" && /confirmation code is invalid/i.test(parsed.description);
  } catch {
    return false;
  }
}

/** `success` of a 2xx; an empty body is iFood's own "verified" (FUT-6227, 2026-12-07). */
function successOf(body: string): boolean | null {
  if (body.trim() === "") return true;
  try {
    const parsed = JSON.parse(body) as { success?: unknown } | null;
    return typeof parsed?.success === "boolean" ? parsed.success : null;
  } catch {
    return null;
  }
}

/**
 * `verifyDeliveryCode`: the code the customer reads from the iFood app,
 * typed by the motoboy at the door. The code is in the request body only, and
 * no result carries iFood's answer body, so nothing here puts it in a log.
 */
export async function ifoodLogisticsVerifyDeliveryCode(
  ctx: AdapterCallContext,
  externalOrderId: string,
  code: string,
): Promise<IfoodDeliveryCodeResult> {
  const typed = code.replace(/\s/g, "");
  if (!/^[0-9A-Za-z]{1,12}$/.test(typed)) return { kind: "invalid", reason: "CODE" };
  const { result, body } = await post(ctx, logisticsUrl(externalOrderId, "verifyDeliveryCode"), { code: typed });
  if (result.kind === "accepted") {
    const success = successOf(body);
    if (success === null) return { kind: "retry", reason: "iFood answered the delivery code without `success`" };
    return success ? { kind: "verified" } : { kind: "wrong-code" };
  }
  return result.kind === "refused" ? refusalOf(result, body, typed) : result;
}

/**
 * iFood's refusal of a code check: 422 is a wrong code (unless the order is closed to the handshake),
 * and so is a 400 saying the confirmation code is invalid; 412 was never requested.
 */
function refusalOf(result: Extract<OutboundResult, { kind: "refused" }>, body: string, typed: string): IfoodDeliveryCodeResult {
  if (result.status === 422 && errorCodeOf(body) !== NOT_AVAILABLE_FOR_HANDSHAKE) return { kind: "wrong-code" };
  if (result.status === 400 && isInvalidCodeAnswer(body)) return { kind: "wrong-code" };
  if (result.status === 412) return { kind: "not-requested" };
  const ifoodCode = machineCodeOf(body, typed);
  return ifoodCode === null ? result : { ...result, ifoodCode };
}

/**
 * iFood's error code (`INVALID_CODE`, `ORDER_NOT_AVAILABLE_FOR_HANDSHAKE`), kept so a refusal
 * the engine cannot classify says which one it was (FUT-6227: QA's audit read only "refused 400").
 * Only an upper-case identifier that does not hold the typed code passes: the customer's code may
 * be letters ("ABCD"), and an echo of it must never reach a log or an audit.
 */
function machineCodeOf(body: string, typed: string): string | null {
  const code = errorCodeOf(body);
  if (code === null || !/^[A-Z][A-Z0-9_]{0,63}$/.test(code)) return null;
  return code.includes(typed.toUpperCase()) ? null : code;
}

/** The engine's vehicles, as iFood names them. */
const VEHICLE: Readonly<Record<LogisticsVehicle, IfoodLogisticsVehicle>> = {
  MOTORCYCLE: "MOTORCYCLE",
  CAR: "CAR",
  BICYCLE: "BICYCLE",
  ON_FOOT: "ONFOOT",
  SCOOTER: "PATINETE",
};

/**
 * The adapter's Logistics half (FUT-6166): the engine's steps on iFood's
 * wire. An invalid driver is answered as the engine's `invalid`.
 */
export const IFOOD_LOGISTICS: MarketplaceLogistics = {
  assignDriver: (ctx, order, driver) =>
    ifoodLogisticsAssignDriver(ctx, order.externalOrderId, { name: driver.name, phone: driver.phone, vehicle: VEHICLE[driver.vehicle] }),
  step: (ctx, order, step) => ifoodLogisticsStep(ctx, order.externalOrderId, step),
  verifyDeliveryCode: async (ctx, order, code) => deliveryCodeAnswerOf(await ifoodLogisticsVerifyDeliveryCode(ctx, order.externalOrderId, code)),
};

/** iFood's answer to a code, as the engine's closed set (FUT-6167). */
function deliveryCodeAnswerOf(result: IfoodDeliveryCodeResult): DeliveryCodeAnswer {
  switch (result.kind) {
    case "verified":
      return { kind: "VERIFIED" };
    case "wrong-code":
    case "invalid":
      return { kind: "WRONG_CODE" };
    case "not-requested":
      return { kind: "NOT_REQUESTED" };
    case "refused":
      return { kind: "UNAVAILABLE", reason: result.ifoodCode ? `refused ${result.status} ${result.ifoodCode}` : `refused ${result.status}` };
    default:
      return { kind: "UNAVAILABLE", reason: result.reason };
  }
}
