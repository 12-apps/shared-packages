import type { Aggregation } from './types';

/**
 * Aggregations whose per-group results may be ADDED, and therefore the only
 * ones whose tail can be folded into one exact remainder.
 *
 * `sum` and `count` compose: the sum of a set of group sums IS the sum over
 * their union. Nothing else does — an average of averages is not an average, a
 * p90 of p90s is not a p90, and the union of two distinct-counts double-counts
 * whatever they share. `memory.ts` folds its own "Outros" row at the
 * ACCUMULATOR level for exactly this reason, and by the time rows reach the
 * render layer those accumulators are gone.
 */
const ADDITIVE_AGGREGATIONS: ReadonlySet<Aggregation> = new Set<Aggregation>(['sum', 'count']);

export function isAdditive(aggregation: Aggregation): boolean {
  return ADDITIVE_AGGREGATIONS.has(aggregation);
}

/** What a chart tells apart by COLOUR: a split's series, or a pie's slices. */
interface Sized {
  label: string;
  total: number;
}

/**
 * Biggest first, ties broken by name so the same data always draws the same
 * chart — an unstable sort would recolour a report on every run.
 */
export function rankBySize<T extends Sized>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'pt-BR'));
}

/**
 * The one rule for a chart with more parts than its palette has colours: past
 * `max` two parts necessarily share a colour, so the smallest merge into one,
 * leaving `max` in all.
 *
 * `tail` is empty when nothing folds: either they fit, or the measure cannot be
 * added exactly ({@link isAdditive}), and then every part is kept. A busy chart
 * is honest; one that invents a remainder nobody computed is not.
 */
export function splitTail<T extends Sized>(
  ranked: readonly T[],
  max: number,
  aggregation: Aggregation,
): { kept: T[]; tail: T[] } {
  if (ranked.length <= max || !isAdditive(aggregation)) return { kept: [...ranked], tail: [] };
  return { kept: ranked.slice(0, max - 1), tail: ranked.slice(max - 1) };
}
