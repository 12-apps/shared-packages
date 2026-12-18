import type { AdapterCallContext } from "../core/adapter";
import type { LinkResult } from "../core/linking-port";
import { WEEKDAYS, type MarketplaceOpeningHoursApi, type OpeningShift, type Weekday } from "../core/opening-hours-port";
import { call, notOk, settled } from "./interruptions";
import { IFOOD_API } from "./outbound";

/**
 * iFood's opening hours (FUT-7394), the wire format only, on the Merchant API
 * v1 through the store's connection.
 *
 * - `GET /merchant/v1.0/merchants/{merchantId}/opening-hours` → 200
 *   `{ storeId, shifts: [{ id, dayOfWeek: "FRIDAY", start: "00:00:00", duration: 1439 }] }`.
 *   A closed day has no shift.
 * - `PUT` the same path with `{ storeId, shifts: [{ dayOfWeek, start, duration }] }`
 *   replaces the whole week → 201, echoing each shift with its new id.
 *
 * Seen on iFood's test merchant (2026-12-18, FUT-7394):
 * - A shift that crosses midnight, ends AT midnight (22:00 + 120) or lasts
 *   1441 minutes, overlapping shifts, and an empty list are each 400
 *   `InvalidOpeningHours`: the engine sends none of them (`openingShiftsOf`).
 * - All day is `00:00:00` + 1439.
 * - The GET can answer with the previous week for a minute or two after a PUT.
 */

const hoursUrl = (merchantId: string): string =>
  `${IFOOD_API}/merchant/v1.0/merchants/${encodeURIComponent(merchantId)}/opening-hours`;

const SHAPE = "iFood's answer is not the documented shape";
const WIRE_START = /^(\d{2}):(\d{2})(?::\d{2})?$/;

/** One shift of iFood's answer, or null when it is not one. */
function shiftOf(entry: unknown): OpeningShift | null {
  const value = (entry ?? {}) as { dayOfWeek?: unknown; start?: unknown; duration?: unknown };
  const day = typeof value.dayOfWeek === "string" ? value.dayOfWeek.toUpperCase() : "";
  if (!(WEEKDAYS as readonly string[]).includes(day)) return null;
  const start = typeof value.start === "string" ? WIRE_START.exec(value.start) : null;
  if (!start || typeof value.duration !== "number" || !Number.isFinite(value.duration) || value.duration <= 0) return null;
  return { day: day as Weekday, start: `${start[1]}:${start[2]}`, minutes: Math.round(value.duration) };
}

/** The week in iFood's answer, Monday first and by start; null when the body has no shift list. */
export function ifoodShiftsOf(body: unknown): OpeningShift[] | null {
  const shifts = (body ?? {}) as { shifts?: unknown };
  if (!Array.isArray(shifts.shifts)) return null;
  return shifts.shifts
    .map(shiftOf)
    .filter((shift): shift is OpeningShift => shift !== null)
    .sort((a, b) => WEEKDAYS.indexOf(a.day) - WEEKDAYS.indexOf(b.day) || a.start.localeCompare(b.start));
}

/** The PUT body for one store's week. */
export function ifoodOpeningHoursBody(merchantId: string, shifts: readonly OpeningShift[]) {
  return {
    storeId: merchantId,
    shifts: shifts.map((shift) => ({ dayOfWeek: shift.day, start: `${shift.start}:00`, duration: shift.minutes })),
  };
}

async function read(ctx: AdapterCallContext, merchantId: string): Promise<LinkResult<OpeningShift[]>> {
  try {
    const response = await call(ctx, { method: "GET", url: hoursUrl(merchantId) });
    if (settled(response)) return response;
    const failure = notOk(response);
    if (failure) return failure;
    let body: unknown = null;
    try {
      body = JSON.parse(response.body) as unknown;
    } catch {
      body = null;
    }
    const shifts = ifoodShiftsOf(body);
    return shifts === null ? { kind: "refused", status: response.status, message: SHAPE } : { kind: "ok", value: shifts };
  } catch (error) {
    return { kind: "retry", reason: error instanceof Error ? error.message : String(error) };
  }
}

async function replace(ctx: AdapterCallContext, merchantId: string, shifts: readonly OpeningShift[]): Promise<LinkResult<void>> {
  try {
    const response = await call(ctx, { method: "PUT", url: hoursUrl(merchantId), json: ifoodOpeningHoursBody(merchantId, shifts) });
    if (settled(response)) return response;
    return notOk(response) ?? { kind: "ok", value: undefined };
  } catch (error) {
    return { kind: "retry", reason: error instanceof Error ? error.message : String(error) };
  }
}

/** iFood's opening-hours capability. */
export const IFOOD_OPENING_HOURS: MarketplaceOpeningHoursApi = { read, replace };
