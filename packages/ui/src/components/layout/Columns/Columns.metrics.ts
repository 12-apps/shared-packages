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
 * How far below the line a full row's bases start, in percent of the box: the
 * part of a measure's error the grow takes back (see `columnCells`).
 */
const BASIS_MARGIN = 0.5;

/** One column's cell, once the box is wide: percentages of the box and a grow, never px. */
export interface ColumnCell {
  flexBasis: `${number}%`;
  flexGrow: number;
  maxWidth: `${number}%`;
}

const percent = (value: number): `${number}%` => `${value}%`;

/**
 * Each column's cell in native's flat wrapping row, from the box's measured
 * width. No px from the measure is laid out, so a rounded or stale measure can
 * neither wrap a column early nor pin a box its ancestor sizes by content:
 *
 * - `flexBasis` is the column's share of the line less the gaps, less
 *   `BASIS_MARGIN`. A full row's bases therefore always fit with the gaps,
 *   and one extra child does not, so it wraps to a new line.
 * - `flexGrow` is the share, so the line's free space goes back in the same
 *   proportion as the bases: a full row ends at exactly the grid's widths,
 *   `share / total × (width − gaps)`, whatever the measure's rounding.
 * - `maxWidth` caps a cell at one column (a hair over), so a lone extra child
 *   on the last line is one column wide, as the grid flows it.
 *
 * Under an ancestor with no definite width the percentages do not resolve and
 * the cells are their content's width, which is never narrower than the
 * one-column layout, so a box offered exactly `from` stays wide.
 */
export function columnCells(width: number, shares: readonly number[], gap: number): ColumnCell[] {
  const total = shares.reduce((sum, fraction) => sum + fraction, 0);
  const line = width > 0 ? Math.max(0, (width - gap * (shares.length - 1)) / width) * 100 : 100;
  return shares.map((fraction) => {
    const column = (line * fraction) / total;
    return {
      flexBasis: percent(Math.max(0, Math.floor((column - (BASIS_MARGIN * fraction) / total) * 1000) / 1000)),
      flexGrow: fraction,
      maxWidth: percent((Math.ceil(column * 1000) + 1) / 1000),
    };
  });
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
