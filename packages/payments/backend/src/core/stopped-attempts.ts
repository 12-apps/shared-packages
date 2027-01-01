import { type AttemptTime, attemptTimeOf } from './attempt-time';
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
 * When the walk's stopped attempts at this provider were made. The walk asks
 * again about a stop already answered too, so with none open it is all of them.
 */
export function stoppedTime(rows: readonly ChargeAttemptRecord[], provider: ProviderName): AttemptTime {
  const atProvider = rows.filter((row) => row.provider === provider);
  const open = [...openRows(atProvider).values()].flat();
  return timeOf(open.length > 0 ? open : atProvider.filter((row) => row.outcome === 'STOPPED'));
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
