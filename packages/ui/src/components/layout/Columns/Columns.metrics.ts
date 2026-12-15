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

/** The children in rows of `perRow`, as a grid flows them: an extra child starts a new row. */
export function columnRows<T>(children: readonly T[], perRow: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < children.length; i += perRow) rows.push(children.slice(i, i + perRow));
  return rows;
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
