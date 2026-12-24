/**
 * The day calendar's reading of a range, shared by the web calendar
 * (`data-views-range-calendar.tsx`) and the native one: what a tap makes of
 * the range, and which month it opens on. No component here.
 */
import type { DateRange } from '../../form/Calendar/Calendar.types';
import { toDayString, toLocalDay } from '../../form/DateRangePicker/DateRangePicker.dates';
import type { RangeValue } from './data-views-types';

/** The two ends of a range, as `Calendar` reads them. */
export function rangeOf(value: RangeValue): DateRange {
  return {
    start: toLocalDay(typeof value.min === 'string' ? value.min : null),
    end: toLocalDay(typeof value.max === 'string' ? value.max : null),
  };
}

const dayOf = (date: Date | null | undefined): string | undefined => (date ? toDayString(date) : undefined);

/** The `Até` of a range that has ONLY one, when the new first day is on or before it. */
function keptEnd(previous: RangeValue, min: string | undefined): string | undefined {
  if (previous.min != null || typeof previous.max !== 'string') return undefined;
  return min && min <= previous.max ? previous.max : undefined;
}

/**
 * What a tap on the calendar makes of the range.
 *
 * `Calendar` reports the period it holds after the tap: a fresh start (`end`
 * null) or a closed one, already in order. The one case it cannot see is a
 * range with only `Até` — typed, or left by a saved view — where its first tap
 * would drop that `Até`. A first day on or before it keeps it, so "até 15/10"
 * plus one tap on the 3rd is 03/10–15/10, as the prototype does.
 */
export function rangeFromCalendar(previous: RangeValue, picked: DateRange): RangeValue {
  const min = dayOf(picked.start);
  const max = dayOf(picked.end) ?? keptEnd(previous, min);
  return { ...(min ? { min } : {}), ...(max ? { max } : {}) };
}

/**
 * The month the calendar opens on while `De` is empty. With `De` set it opens
 * on De's month, which `Calendar` does by itself.
 *
 * With two months the current month sits on the RIGHT (setembro | outubro), so
 * the days a filter usually asks about — the ones just past — are on screen;
 * with only `Até` set, its month takes that place.
 */
export function openingMonth(value: RangeValue, months: number): Date | undefined {
  const end = toLocalDay(typeof value.max === 'string' ? value.max : null);
  const anchor = end ?? new Date();
  return new Date(anchor.getFullYear(), anchor.getMonth() - (months > 1 ? 1 : 0), 1);
}
