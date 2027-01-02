import { type AttemptTime, attemptTimeOf, type LookupTimes } from './attempt-time';
import type { ChargeAttemptRecord } from './ports';
import type { ProviderName } from './types';

/** Stops nobody has answered, for one provider and reference. */
export interface OpenStop extends LookupTimes {
  /** The last of them. */
  row: ChargeAttemptRecord;
}

/**
 * The stops still to be asked about, one for each provider and reference.
 *
 * Only a later check of the SAME provider, by the same reference, that found
 * no charge answers a stop. Any other later row speaks for its own attempt
 * alone: another process may have been refused, declined or skipped while the
 * stopped attempt took the money.
 */
export function openStops(rows: readonly ChargeAttemptRecord[]): OpenStop[] {
  return [...openRows(rows).values()].map((stops) => ({
    row: stops[stops.length - 1]!,
    ...openTimes(stops),
  }));
}

/**
 * When the walk looks for what its stopped attempts at this provider left.
 *
 * With every stop answered the proof is around NOW, for a charge made again
 * since the answer and lost before its row was written. The last stop is looked
 * at once more, but only to add a charge: its answer was good, and its half
 * hour may have filled up since with more charges than a lookup reads.
 */
export function stoppedTimes(rows: readonly ChargeAttemptRecord[], provider: ProviderName): LookupTimes {
  const atProvider = rows.filter((row) => row.provider === provider);
  const open = [...openRows(atProvider).values()].flat();
  if (open.length > 0) return openTimes(open);
  const last = timeOf(atProvider.filter((row) => row.outcome === 'STOPPED').slice(-1));
  const askedAt = new Date();
  return {
    attempted: attemptTimeOf([askedAt]),
    ...(last === 'UNKNOWN' ? {} : { alsoAround: { at: last.attemptedUntil, required: false } }),
    askedAt,
    aroundNow: 'ONLY',
  };
}

/**
 * For stops still open, the proof runs from the first of them to the last: any
 * may have left the charge. Around now is part of the proof too: a later attempt
 * whose rows could not be written leaves the stop open and a newer charge.
 */
function openTimes(stops: readonly ChargeAttemptRecord[]): LookupTimes {
  const askedAt = new Date();
  return { attempted: timeOf(stops), alsoAround: { at: askedAt, required: true }, askedAt, aroundNow: 'ALSO' };
}

function openRows(rows: readonly ChargeAttemptRecord[]): Map<string, ChargeAttemptRecord[]> {
  const open = new Map<string, ChargeAttemptRecord[]>();
  for (const row of rows) {
    const key = JSON.stringify([row.provider, row.reference]);
    if (row.outcome === 'STOPPED') open.set(key, [...(open.get(key) ?? []), row]);
    else if (row.probeResult === 'NOT_CHARGED') open.delete(key);
  }
  return open;
}

function timeOf(rows: readonly ChargeAttemptRecord[]): AttemptTime {
  return attemptTimeOf(rows.map((row) => row.createdAt));
}
