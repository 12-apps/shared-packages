/**
 * The half of `Overflow` with no renderer in it: greedily keep what fits. Both
 * `useMeasuredWidth` hooks (`overflow.ts`, `overflow.native.ts`) ship it.
 */

/** What one split costs the row, so a caller can price whatever comes next. */
export interface FitResult<Item> {
  /** Rendered on the row, in the order they were DECLARED. */
  inline: Item[];
  /** Everything that had no room, also in declared order. */
  overflow: Item[];
  /** Width the surviving items occupy, including the overflow trigger. */
  used: number;
}

export interface FitRequest<Item> {
  /** Rendered width of one item, however the caller prices it. */
  widthOf: (item: Item) => number;
  /** Stable identity — the split is decided as a set, then re-ordered. */
  keyOf: (item: Item) => string;
  /** The gap between two items, charged once per item kept. */
  gap: number;
  /**
   * Room the items have to share, with fixed furniture already subtracted. A
   * `useMeasuredWidth` width includes the measured view's horizontal padding on
   * native: give that view none.
   */
  available: number;
  /**
   * What the overflow trigger costs — charged ONLY when something overflows,
   * because a row where everything fits renders no trigger at all.
   */
  overflowCost: number;
  /**
   * The order in which items claim the visible slots. Defaults to the declared
   * order; pass a re-ordering to rank some items ahead of others.
   *
   * Ranking is not exempting. A high-ranked item still overflows once even the
   * first slots run out, which is what stops a row of "important" items from
   * claiming more width than it has and painting past its own edge.
   */
  priority?: readonly Item[];
}

/**
 * Keep what fits, shed the rest — ONE AT A TIME, never all at once.
 *
 * The all-or-nothing version throws away room that was there: with four items
 * and space for three, hiding all four leaves the row emptier than it needed
 * to be.
 *
 * Items claim slots in `priority` order but are RENDERED in declared order:
 * which ones are visible may change with the width, and that is the point —
 * but the ones that stay must not reshuffle under the pointer.
 */
export function splitToFit<Item>(
  items: readonly Item[],
  request: FitRequest<Item>,
): FitResult<Item> {
  const { widthOf, keyOf, gap, available, overflowCost, priority } = request;
  const cost = (list: readonly Item[]): number =>
    list.reduce((sum, item) => sum + widthOf(item) + gap, 0);

  if (cost(items) <= available) {
    return { inline: [...items], overflow: [], used: cost(items) };
  }

  // There IS an overflow, so its trigger now costs room too.
  let room = available - overflowCost;
  const keep = new Set<string>();
  for (const item of priority ?? items) {
    const next = widthOf(item) + gap;
    if (next > room) continue;
    room -= next;
    keep.add(keyOf(item));
  }
  const inline = items.filter((item) => keep.has(keyOf(item)));
  return {
    inline,
    overflow: items.filter((item) => !keep.has(keyOf(item))),
    used: cost(inline) + overflowCost,
  };
}
