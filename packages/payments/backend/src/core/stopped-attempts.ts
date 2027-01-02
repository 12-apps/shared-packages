import { attemptTimeOf, type LookupTimes } from './attempt-time';
import type { CallMark } from './cycle-mark';
import type { ChargeAttemptRecord } from './ports';
import type { ProviderName } from './types';

/** One provider to ask about one reference, and when to look. */
export interface OpenLookup extends LookupTimes {
  provider: ProviderName;
  reference: string;
  /** An unanswered stop is recorded: a "no charge" answers it. Otherwise only the host's mark names the provider. */
  stopped: boolean;
}

/**
 * The stops still to be asked about, one for each provider and reference.
 *
 * Only a later check of the SAME provider, by the same reference, that found
 * no charge answers a stop. Any other later row speaks for its own attempt
 * alone: another process may have been refused, declined or skipped while the
 * stopped attempt took the money.
 */
export function openStops(rows: readonly ChargeAttemptRecord[]): OpenLookup[] {
  return [...openRows(rows).values()].map((stops) => {
    const { provider, reference } = stops[0]!;
    return { provider, reference, stopped: true, ...openTimes(momentsOf(stops)) };
  });
}

/**
 * The open stops, and every provider the host marked, whatever is recorded: a
 * call that died left no row, and no row speaks for it (FUT-9789). A provider
 * in both is asked once, from the earliest moment to the latest.
 */
export function openCalls(rows: readonly ChargeAttemptRecord[], reference: string, calls: CallMark): OpenLookup[] {
  const marked = new Set(calls.providers);
  const isMarked = (stop: Pick<OpenLookup, 'provider' | 'reference'>) => marked.has(stop.provider) && stop.reference === reference;
  const open = [...openRows(rows).values()];
  return [
    ...openStops(rows).filter((stop) => !isMarked(stop)),
    ...[...marked].map((provider) => {
      const stops = open.find(([stop]) => stop?.provider === provider && stop.reference === reference) ?? [];
      const moments = [...momentsOf(stops), calls.firstCallAt, calls.lastCallAt];
      return { provider, reference, stopped: stops.length > 0, ...openTimes(moments) };
    }),
  ];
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
  if (open.length > 0) return openTimes(momentsOf(open));
  const last = attemptTimeOf(momentsOf(atProvider.filter((row) => row.outcome === 'STOPPED').slice(-1)));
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
function openTimes(moments: Moments): LookupTimes {
  const askedAt = new Date();
  return { attempted: attemptTimeOf(moments), alsoAround: { at: askedAt, required: true }, askedAt, aroundNow: 'ALSO' };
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

type Moments = Parameters<typeof attemptTimeOf>[0];

function momentsOf(rows: readonly ChargeAttemptRecord[]): Moments {
  return rows.map((row) => row.createdAt);
}
