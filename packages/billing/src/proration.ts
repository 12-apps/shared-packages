import { BillingUnitError } from "./errors";
import { isWhole } from "./whole";

/**
 * The proration of a year already paid (FUT-8321). Pure, integers only.
 *
 * A unit that enters mid-year owes its share of the days left until the
 * renewal: `min(yearPriceCents, roundHalfUp(yearPriceCents * daysLeft / 365))`.
 * The divisor is 365 in a leap year too, so a 366-day stretch would come to
 * more than the year: the cap keeps it at the year price. The product is
 * taken in integers and divided once, through its remainder, so no floating
 * point ever touches a cent. An exact half cannot occur (`2 * price * days`
 * is even, 365 is odd); half-up is stated for the record.
 */
export const DAYS_IN_YEAR = 365;
const DAY_MS = 86_400_000;

export function prorateYear(yearPriceCents: number, daysLeft: number): number {
  return prorate(yearPriceCents, daysLeft, DAYS_IN_YEAR, "year");
}

/**
 * The proration of a month already paid (FUT-9290): the share of the days
 * left in it, over the month's own days, `min(monthPriceCents,
 * roundHalfUp(monthPriceCents * daysLeft / periodDays))`. `periodDays` is the
 * paid period's length in calendar days (28 to 31), which the host counts
 * with {@link prorationDaysLeft} from the period's start to its renewal. An
 * exact half can occur here (an even month), and rounds up.
 */
export function prorateMonth(monthPriceCents: number, daysLeft: number, periodDays: number): number {
  if (!isWhole(periodDays) || periodDays === 0) throw new BillingUnitError(`a period of ${periodDays} days is not a positive whole count`);
  return prorate(monthPriceCents, daysLeft, periodDays, "month");
}

/** One unit's share of a price difference over the days left (FUT-9290): a year's 365th, or a month's own days. */
export function upgradeShare(interval: "MONTH" | "YEAR", differenceCents: number, daysLeft: number, periodDays: number): number {
  return interval === "YEAR" ? prorateYear(differenceCents, daysLeft) : prorateMonth(differenceCents, daysLeft, periodDays);
}

/** `min(priceCents, roundHalfUp(priceCents * days / divisor))`, in integers, divided once. */
function prorate(priceCents: number, daysLeft: number, divisor: number, what: string): number {
  if (!isWhole(priceCents)) throw new BillingUnitError(`a ${what} price of ${priceCents} is not whole minor units`);
  if (!isWhole(daysLeft)) throw new BillingUnitError(`${daysLeft} days left is not a whole count`);
  const product = priceCents * daysLeft;
  if (!Number.isSafeInteger(product)) {
    throw new BillingUnitError(`the proration ${priceCents} × ${daysLeft} leaves safe integers`);
  }
  const remainder = product % divisor;
  const quotient = (product - remainder) / divisor;
  const rounded = 2 * remainder >= divisor ? quotient + 1 : quotient;
  return Math.min(priceCents, rounded);
}

/**
 * Whole calendar days from `entry` (its day counted) to `renewal` (its day
 * not counted), each read as a calendar date in `timeZone` — the host's IANA
 * zone, because a unit that enters at 22:00 local time entered that day, even
 * where UTC already says tomorrow. Entering on the renewal day is 0 days.
 */
export function prorationDaysLeft(entry: Date, renewal: Date, timeZone: string): number {
  const days = (calendarDay(renewal, timeZone) - calendarDay(entry, timeZone)) / DAY_MS;
  if (!Number.isSafeInteger(days)) throw new BillingUnitError("the entry or the renewal is not a valid date");
  if (days < 0) {
    throw new BillingUnitError(`an entry on ${entry.toISOString()} is after the renewal on ${renewal.toISOString()}`);
  }
  return days;
}

/** The UTC midnight of the calendar date `instant` falls on in `timeZone`. */
function calendarDay(instant: Date, timeZone: string): number {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(instant);
  } catch (error) {
    throw new BillingUnitError(`cannot read the date in time zone "${timeZone}": ${(error as Error).message}`);
  }
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day"));
}
