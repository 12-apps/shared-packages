/**
 * The select-all over the page on screen, for the layouts with no header row
 * (cards, list, board): the box's state and what a press makes of the
 * selection. Pure, so the web strip (`data-views-select-all-strip.tsx`) and the
 * native one (`data-views-select-all-strip.native.tsx`) answer the same way.
 */
export interface PageSelection {
  /** Every row on the page is selected (and the page is not empty). */
  all: boolean;
  /**
   * Some, not all: the INDETERMINATE state. With 3 of 25 selected, an unchecked
   * box says "nothing is selected" and a checked one says "everything is". Both
   * are wrong, and the third state is the honest one.
   */
  some: boolean;
  /** The selection after a press: this page's ids added, or (all selected) cleared. */
  toggled: () => Set<string | number>;
}

export function pageSelection<T>(
  rows: readonly T[],
  getRowId: (row: T) => string | number,
  selectedIds: ReadonlySet<string | number>,
): PageSelection {
  const pageIds = rows.map(getRowId);
  const selectedHere = pageIds.filter((id) => selectedIds.has(id)).length;
  const all = pageIds.length > 0 && selectedHere === pageIds.length;
  return {
    all,
    some: selectedHere > 0 && !all,
    toggled: () => {
      if (!all) return new Set([...selectedIds, ...pageIds]);
      // Clear only THIS page's ids — a selection made on another page is not
      // this control's to discard.
      const next = new Set(selectedIds);
      pageIds.forEach((id) => next.delete(id));
      return next;
    },
  };
}
