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
const DAYS_IN_YEAR = 365;
const DAY_MS = 86_400_000;

export function prorateYear(yearPriceCents: number, daysLeft: number): number {
  if (!isWhole(yearPriceCents)) throw new BillingUnitError(`a year price of ${yearPriceCents} is not whole minor units`);
  if (!isWhole(daysLeft)) throw new BillingUnitError(`${daysLeft} days left is not a whole count`);
  const product = yearPriceCents * daysLeft;
  if (!Number.isSafeInteger(product)) {
    throw new BillingUnitError(`the proration ${yearPriceCents} × ${daysLeft} leaves safe integers`);
  }
  const remainder = product % DAYS_IN_YEAR;
  const quotient = (product - remainder) / DAYS_IN_YEAR;
  const rounded = 2 * remainder >= DAYS_IN_YEAR ? quotient + 1 : quotient;
  return Math.min(yearPriceCents, rounded);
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
