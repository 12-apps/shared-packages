import type { AdapterCallContext } from "./adapter";
import type { LinkResult } from "./linking-port";

/**
 * The adapter port's OPTIONAL opening-hours capability (FUT-7394): the
 * store's week as the marketplace holds it, read and replaced whole.
 *
 * The host states its week in its own terms ({@link OpeningWeek}: per day,
 * the hours it opens and closes, a close past midnight allowed). The engine
 * turns it into {@link OpeningShift}s, the shape every marketplace seen so far
 * takes: one shift per day and start, its length in minutes, none past the
 * day's last minute. iFood refuses a shift that crosses midnight or ends AT
 * midnight (probed 2026-12-18), so the engine splits one at 23:59 and carries
 * the rest into the next day's first minutes. A closed day has no shift.
 *
 * Declared beside the adapter rather than in `MarketplaceAdapter`, so an
 * adapter offers it with {@link MarketplaceOpeningHoursAdapter}.
 */

/** The days of the week, Monday first, in the marketplaces' own words. */
export const WEEKDAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const;

export type Weekday = (typeof WEEKDAYS)[number];

/** One stretch of one day the store is open. */
export interface OpeningShift {
  day: Weekday;
  /** "HH:MM", local to the store. */
  start: string;
  /** How long it stays open, in minutes; `start` plus this never passes 23:59. */
  minutes: number;
}

/**
 * One stretch as the host states it: "HH:MM" to "HH:MM". A close at or before
 * the open runs past midnight into the next day; "24:00" is midnight itself;
 * an open equal to its close is the whole day.
 */
export interface OpeningInterval {
  open: string;
  close: string;
}

/** The host's week: seven days, Monday first, each with its stretches (none: closed). */
export type OpeningWeek = readonly (readonly OpeningInterval[])[];

/** The adapter's half: the wire format of each call, and nothing else. */
export interface MarketplaceOpeningHoursApi {
  /** The week the marketplace holds now. A marketplace may answer with the week before a replace for a minute or two. */
  read(ctx: AdapterCallContext, merchantId: string): Promise<LinkResult<OpeningShift[]>>;
  /** Replace the whole week. Never called with no shift: a marketplace refuses an empty week. */
  replace(ctx: AdapterCallContext, merchantId: string, shifts: readonly OpeningShift[]): Promise<LinkResult<void>>;
}

/** An adapter that offers the opening-hours capability. */
export interface MarketplaceOpeningHoursAdapter {
  /**
   * OPTIONAL. The store's week on the marketplace (FUT-7394).
   * Absent: the week cannot be sent through an API, and the host says so.
   */
  readonly openingHours?: MarketplaceOpeningHoursApi;
}

/**
 * The host's half: the week to send, read when the job sends it (never when
 * it was asked), so a save that lands while a send waits is the one that goes.
 * Null: the store has no week of its own, and nothing is sent.
 */
export interface MarketplaceOpeningHoursPort {
  week(clientId: string): Promise<OpeningWeek | null>;
}

const DAY = 24 * 60;
/** A shift's last possible minute: iFood refuses one that ends at midnight. */
const LAST_MINUTE = DAY - 1;
const CLOCK = /^([01]\d|2[0-4]):([0-5]\d)$/;

/** "HH:MM" as minutes since midnight ("24:00" is 1440); null when it is not a time. */
export function minutesOf(value: string): number | null {
  const match = CLOCK.exec(value);
  if (!match) return null;
  const total = Number(match[1]) * 60 + Number(match[2]);
  return total > DAY ? null : total;
}

/** Minutes since midnight as "HH:MM". */
export function clockOf(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

type Span = [start: number, end: number];

/** One day's stretches merged where they touch or overlap: a marketplace refuses overlapping shifts. */
function merged(spans: Span[]): Span[] {
  const sorted = [...spans].sort((a, b) => a[0] - b[0]);
  const out: Span[] = [];
  for (const span of sorted) {
    const last = out.at(-1);
    if (last && span[0] <= last[1]) last[1] = Math.max(last[1], span[1]);
    else out.push([span[0], span[1]]);
  }
  return out;
}

/**
 * The host's week as the shifts a marketplace takes, Monday first and by
 * start: a stretch past midnight split there, the next day's part moved to it
 * (Sunday's to Monday), touching stretches joined, each ending by 23:59.
 * A stretch that is not a time is left out. An empty list is a week closed
 * every day, which no marketplace takes.
 */
export function openingShiftsOf(week: OpeningWeek): OpeningShift[] {
  const days: Span[][] = WEEKDAYS.map(() => []);
  week.slice(0, WEEKDAYS.length).forEach((intervals, index) => {
    for (const interval of intervals) {
      const open = minutesOf(interval.open);
      const close = minutesOf(interval.close);
      if (open === null || close === null || open >= DAY) continue;
      const end = close <= open && close !== DAY ? close + DAY : close;
      days[index]!.push([open, Math.min(end, DAY)]);
      if (end > DAY) days[(index + 1) % WEEKDAYS.length]!.push([0, end - DAY]);
    }
  });
  return days.flatMap((spans, index) =>
    merged(spans).flatMap(([start, end]): OpeningShift[] => {
      const minutes = Math.min(end, LAST_MINUTE) - start;
      return minutes > 0 ? [{ day: WEEKDAYS[index]!, start: clockOf(start), minutes }] : [];
    }),
  );
}

/** Two lists of shifts as the same week, whatever their order. */
export function sameShifts(a: readonly OpeningShift[], b: readonly OpeningShift[]): boolean {
  const key = (shift: OpeningShift) => `${WEEKDAYS.indexOf(shift.day)}:${shift.start}:${shift.minutes}`;
  const left = a.map(key).sort();
  const right = b.map(key).sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

/** The host's `marketplace_opening_hours` delegate (migration `20261218180000_marketplace_opening_hours`). */
export interface MarketplaceOpeningHoursDelegate {
  findFirst(args: unknown): Promise<unknown>;
  findMany(args: unknown): Promise<unknown[]>;
  upsert(args: unknown): Promise<unknown>;
  updateMany(args: unknown): Promise<{ count: number }>;
}

/** The host's half of the store's week on its marketplaces, part of `MarketplacePorts`. */
export interface MarketplaceOpeningHoursPorts {
  /** OPTIONAL (FUT-7394): the store's week, read when the job sends it. Absent: nothing is sent. */
  openingHours?: MarketplaceOpeningHoursPort;
}
