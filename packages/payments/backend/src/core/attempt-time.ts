import type { ChargeLookup } from './settlement-hints';

/**
 * WHEN an attempt was made, for a lookup of its charge (FUT-9790).
 *
 * `UNKNOWN` is said, never left out: a lookup told nothing used to search the
 * minutes before NOW, find them empty, and call a charge of two hours ago
 * proven absent.
 */
export type AttemptTime = { attemptedFrom: Date; attemptedUntil: Date } | 'UNKNOWN';

/** When to look for what earlier attempts left: `attempted` is the proof, `alsoAround` only adds a charge. */
export interface LookupTimes {
  attempted: AttemptTime;
  alsoAround?: Date;
}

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
export function lookupAt(time: AttemptTime, alsoAround?: Date): ChargeLookup {
  return { ...(time === 'UNKNOWN' ? {} : time), ...(alsoAround ? { alsoAround } : {}) };
}
