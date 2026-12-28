/**
 * The sticky toolbar and the table header that follows the page, on the
 * native renderer. The web needs a mechanism for both (`data-views-sticky-head.ts`):
 * `position: sticky` sticks inside the nearest scroll container, which is the
 * table's own sideways one, so the header cells are translated by hand.
 *
 * Native needs none of it. A `ScrollView` pins a child with
 * `stickyHeaderIndices`, and the native `DataGrid` already pins its own header
 * row (its `stickyHeader`, on by default). So `stickyToolbar` maps to two
 * props, and nothing is measured or translated.
 */

/** The props a screen's `ScrollView` takes to pin the toolbar, its first child, while the rows scroll. */
export function stickyToolbarProps(enabled: boolean): { stickyHeaderIndices?: number[] } {
  return enabled ? { stickyHeaderIndices: [0] } : {};
}

/** The native `DataGrid`'s `stickyHeader` under `stickyToolbar`: the header row stays as the rows scroll. */
export function stickyGridHeader(enabled: boolean): { stickyHeader: boolean } {
  return { stickyHeader: enabled };
}
