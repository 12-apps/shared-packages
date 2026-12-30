/**
 * The DataGrid's numbers, in design px, read by the web build and the native
 * build alike. Each renderer scales them its own way (`rem` on the web, the
 * density factor on native), so the two never carry a second copy.
 */

/** A body row's height at the grid's normal density, unless `rowHeight` says. */
export const GRID_ROW_HEIGHT = 52;
/** The header row's height, unless `headerHeight` says. */
export const GRID_HEADER_HEIGHT = 56;
/** The loading, error and empty placeholders' least height: taller content grows them. */
export const GRID_PLACEHOLDER_HEIGHT = 200;

/** `compact` scales a row by this, never below {@link GRID_COMPACT_MIN_ROW}. */
export const GRID_COMPACT_RATIO = 0.8;
/** The shortest a compact row is drawn. */
export const GRID_COMPACT_MIN_ROW = 32;
/** `spacious` scales a row by this. */
export const GRID_SPACIOUS_RATIO = 1.2;

/** The pinned row's leading accent bar's width. */
export const GRID_PINNED_ACCENT_WIDTH = 3;
/** The pinned row's light-mode fill opacity at rest. */
export const PINNED_FILL_OPACITY = 0.05;
/** The pinned row's light-mode fill opacity under the pointer. */
export const PINNED_HOVER_OPACITY = 0.06;

/** An unsorted sortable header's icon opacity: present, but quiet. */
export const GRID_UNSORTED_ICON_OPACITY = 0.5;

/** A native cell's padding: [vertical, horizontal]. */
export const GRID_CELL_PADDING: readonly [number, number] = [8, 16];
/** A native header cell's gap between its label and its sort icon. */
export const GRID_HEADER_GAP = 4;
/** The native sort icon's size. */
export const GRID_SORT_ICON_SIZE = 18;
/** The native row-control column's width (checkbox, expand toggle). */
export const GRID_CONTROL_COLUMN_WIDTH = 48;
/** The native detail row's padding. */
export const GRID_DETAIL_PADDING = 16;
/** Rows a native virtual window draws past each edge. */
export const GRID_NATIVE_OVERSCAN = 10;
/** A native virtual body's height, in rows, when the grid's own height is not set. */
export const GRID_VIRTUAL_ROWS_IN_VIEW = 10;
