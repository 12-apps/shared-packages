import type { TableDensity } from './Table.base';

/**
 * The table's numbers, in design px, read by the web styles and the native
 * build alike. Each renderer scales them its own way (`rem` on the web, the
 * density factor on native).
 */
export interface TableDensityMetrics {
  /** The body row's height. */
  rowHeight: number;
  /** A body cell's padding: [vertical, horizontal]. */
  cellPadding: readonly [number, number];
  /** The body cell's type size. */
  fontSize: number;
  /** A header cell's padding: [vertical, horizontal]. */
  headerPadding: readonly [number, number];
}

export const TABLE_DENSITY_METRICS: Record<TableDensity, TableDensityMetrics> = {
  compact: { rowHeight: 36, cellPadding: [6, 12], fontSize: 13, headerPadding: [8, 12] },
  normal: { rowHeight: 52, cellPadding: [12, 16], fontSize: 14, headerPadding: [16, 16] },
  comfortable: { rowHeight: 68, cellPadding: [18, 24], fontSize: 14, headerPadding: [20, 24] },
};

/** How many placeholder rows the loading state draws, and each bar's height. */
export const TABLE_SKELETON_ROWS = 5;
export const TABLE_SKELETON_HEIGHT = 20;

/** The narrowest a column with no `width` and no `minWidth` is drawn. */
export const TABLE_COLUMN_MIN_WIDTH = 96;

/** The selection checkbox column's width. */
export const TABLE_CHECKBOX_COLUMN_WIDTH = 48;

/** The empty state's vertical padding. */
export const TABLE_EMPTY_PADDING = 32;

/** A virtual row's height when the caller gives none. */
export const TABLE_VIRTUAL_ROW_HEIGHT = 52;

/** The scroller's height when `virtualScrolling` is on and `containerHeight` is not set. */
export const TABLE_VIRTUAL_HEIGHT = 400;

/** `glow`'s ring width on native, which has no blurred shadow. */
export const TABLE_GLOW_WIDTH = 2;
/** The column menu's toggle sits this far in from the table's top and right edges. */
export const TABLE_COLUMN_TOGGLE_INSET = 8;
