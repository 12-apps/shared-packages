import { type AttemptTime, type AttemptTimes, attemptTimeOf, LOOKUP_SLACK_MS } from './attempt-time';
import type { ChargeAttemptRecord } from './ports';
import type { ProviderName } from './types';

/** Stops nobody has answered, for one provider and reference. */
export interface OpenStop {
  /** The last of them. */
  row: ChargeAttemptRecord;
  /** From the first of them to the last: any may have left the charge. */
  attempted: AttemptTime;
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
    attempted: timeOf(stops),
  }));
}

/**
 * When the walk looks for what its stopped attempts at this provider left.
 *
 * With a stop still open, from the first open one to the last. With every stop
 * answered, around NOW, for a charge made again since the answer and lost
 * before its row was written, and around the last stop once more: one lookup
 * while the two meet, which is an hour at most, and two once they are apart.
 * Never a longer span, nor one over older stops: it only grows, and once it
 * holds more than a lookup reads, the key could never be charged again.
 */
export function stoppedTimes(rows: readonly ChargeAttemptRecord[], provider: ProviderName): AttemptTimes {
  const atProvider = rows.filter((row) => row.provider === provider);
  const open = [...openRows(atProvider).values()].flat();
  if (open.length > 0) return [timeOf(open)];
  const now = new Date();
  const last = timeOf(atProvider.filter((row) => row.outcome === 'STOPPED').slice(-1));
  const meet = last !== 'UNKNOWN' && now.getTime() - last.attemptedUntil.getTime() <= 2 * LOOKUP_SLACK_MS;
  return meet ? [attemptTimeOf([last.attemptedUntil, now])] : [attemptTimeOf([now]), last];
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
