import type { ChargeLookup } from './settlement-hints';

/**
 * WHEN an attempt was made, for a lookup of its charge (FUT-9790).
 *
 * `UNKNOWN` is said, never left out: a lookup told nothing used to search the
 * minutes before NOW, find them empty, and call a charge of two hours ago
 * proven absent.
 */
export type AttemptTime = { attemptedFrom: Date; attemptedUntil: Date } | 'UNKNOWN';

/**
 * How far to each side of the time it is given a lookup by date reads. The time
 * is ours (sent, or recorded once the answer was lost) and the provider's stamp
 * is its own: 15 minutes covers the two clocks and a slow answer. It does not
 * cover every hung socket: a recorded time is stamped after the create and the
 * lookup that followed it, and neither has a deadline, so together they can
 * hang for longer than this.
 */
export const LOOKUP_SLACK_MS = 900_000;

/** Times looked at one by one, each a lookup of its own. Never none: no lookup proves nothing. */
export type AttemptTimes = readonly [AttemptTime, ...AttemptTime[]];

/**
 * The time that covers every one of these moments, first to last. One that is
 * missing or is no date makes the whole `UNKNOWN`: a span that leaves an
 * attempt out would prove nothing about it.
 */
export function attemptTimeOf(moments: readonly (Date | string | null | undefined)[]): AttemptTime {
  const times = moments.map((moment) => (moment ? new Date(moment).getTime() : Number.NaN));
  if (times.length === 0 || times.some((time) => Number.isNaN(time))) return 'UNKNOWN';
  return { attemptedFrom: new Date(Math.min(...times)), attemptedUntil: new Date(Math.max(...times)) };
}

/** The same, as a lookup takes it: an unknown time is given as none. */
export function lookupAt(time: AttemptTime): ChargeLookup {
  return time === 'UNKNOWN' ? {} : time;
}
