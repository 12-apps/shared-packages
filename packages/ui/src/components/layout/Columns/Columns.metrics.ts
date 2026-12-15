import type { ColumnsAlign } from './Columns.base';

/** `true` from the threshold up: the box is wide enough for the columns. */
export const isColumnsWide = (width: number, from: number): boolean => width >= from;

/**
 * A fraction the template can draw: a positive, finite number, or `1`. A zero
 * or negative share would collapse a column the caller still renders.
 */
const share = (fraction: number): number => (Number.isFinite(fraction) && fraction > 0 ? fraction : 1);

/** The shares the columns are drawn in; no columns at all is one full column. */
export const columnShares = (columns: readonly number[]): number[] =>
  columns.length === 0 ? [1] : columns.map(share);

/** The web's `grid-template-columns` for the wide layout: `minmax(0, 3fr) minmax(0, 2fr)`. */
export const columnsTemplate = (columns: readonly number[]): string =>
  columnShares(columns).map((fraction) => `minmax(0, ${fraction}fr)`).join(' ');

/**
 * A measured width can be up to half a px over the box's real one: a layout
 * reports it rounded (react-native-web reads `offsetWidth`). The cells leave
 * this much of the line free, so they never sum past the box and wrap a column
 * early. A new measure within it, on the same side of `from`, is the same
 * width (`settledWidth`).
 */
export const ROUNDING_SLACK = 1;

/**
 * The width to lay out at after a new measure. Under an ancestor with no
 * definite width the cells make the box's width, so the slack they leave would
 * shrink the box by a px on every measure; a change within `ROUNDING_SLACK`
 * that stays on the same side of `from` keeps the width already laid out, and
 * the box settles. Crossing `from` always moves.
 */
export function settledWidth(previous: number | null, next: number, from: number): number {
  if (previous === null || isColumnsWide(previous, from) !== isColumnsWide(next, from)) return next;
  return Math.abs(next - previous) <= ROUNDING_SLACK ? previous : next;
}

/**
 * Each column's width in px once the box is wide: the box's width less the
 * gaps between the columns (and `ROUNDING_SLACK`), split by the shares, and
 * floored to the 1/64 px a browser lays out in. Native's flat wrapping row
 * reads it (one share per column, an extra child wrapping to a new line one
 * column wide).
 */
export function columnWidths(width: number, shares: readonly number[], gap: number): number[] {
  const total = shares.reduce((sum, fraction) => sum + fraction, 0);
  const free = Math.max(0, width - ROUNDING_SLACK - gap * (shares.length - 1));
  return shares.map((fraction) => Math.floor(((free * fraction) / total) * 64) / 64);
}

/** CSS grid's and Yoga's words for the same alignment. */
export const COLUMNS_GRID_ALIGN: Record<ColumnsAlign, string> = {
  start: 'start',
  center: 'center',
  end: 'end',
  stretch: 'stretch',
};

export const COLUMNS_FLEX_ALIGN = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  stretch: 'stretch',
} as const satisfies Record<ColumnsAlign, string>;

/**
 * The box itself, the same on both renderers: the full width its parent
 * offers (a column parent's whole width), and in a row parent what the
 * siblings leave, shrinking with the row (`minWidth: 0` lets it go below its
 * content). A box no ancestor gives a definite width is as wide as its
 * content on both.
 */
export const COLUMNS_BOX_FILL = { width: '100%', flexShrink: 1, minWidth: 0 } as const;
