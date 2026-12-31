import type { BoxBaseProps } from './Box.base';
import { isBoxGrid } from './box-layout';
import type { BoxColumns, BoxFillColumns, BoxTrack, BoxTrackSize } from './box-track';
import { columnCells, type ColumnCell } from '../Columns/Columns.metrics';

/**
 * A BOX'S GRID, ONCE FOR BOTH RENDERERS.
 *
 * The web writes it as CSS grid (`gridSx` in `Box.tsx`, through `trackCss`);
 * Yoga has no grid, so native lays the same columns out as `Columns` does —
 * a wrapping row of cells sized from the box's measured width
 * (`nativeGridCells`). A design px track goes through `rem` on the web and is
 * dp on native, like every other Box length.
 */
export interface BoxGrid {
  columns: readonly BoxTrack[] | BoxFillColumns;
  rows?: readonly BoxTrack[];
  autoRows?: BoxTrack;
}

/** An equal column that never widens for long content: CSS's `minmax(0, 1fr)`. */
const EQUAL_COLUMN: BoxTrack = { min: 0, max: '1fr' };

/** A count of columns: whole, and one at least. */
const wholeCount = (count: number): number => (Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1);

/** `columns` as many as fit, rather than a count or a list. */
const isFill = (columns: BoxColumns): columns is BoxFillColumns => typeof columns === 'object' && 'min' in columns;

/** `2` is two equal columns; a list is the columns as given. A count under one is one column. */
export function columnTracks(columns: Exclude<BoxColumns, BoxFillColumns>): readonly BoxTrack[] {
  if (typeof columns !== 'number') return columns.length === 0 ? [EQUAL_COLUMN] : columns;
  return Array.from({ length: wholeCount(columns) }, () => EQUAL_COLUMN);
}

/** The grid a box's props ask for, or `null` for a box that is not a grid. */
export function resolveBoxGrid(props: Pick<BoxBaseProps, 'columns' | 'rows' | 'autoRows'>): BoxGrid | null {
  if (!isBoxGrid(props)) return null;
  const columns = props.columns ?? 1;
  return {
    columns: isFill(columns) ? columns : columnTracks(columns),
    ...(props.rows === undefined ? {} : { rows: props.rows }),
    ...(props.autoRows === undefined ? {} : { autoRows: props.autoRows }),
  };
}

/** A design px length, as the renderer writes it (`rem` on the web). */
export type LengthOf = (px: number) => string;
/** So many of a box's own column gaps, side by side, as CSS. */
export type GapsOf = (count: number) => string;

const sizeCss = (size: BoxTrackSize, lengthOf: LengthOf): string => (typeof size === 'number' ? lengthOf(size) : size);

/** One track in CSS: `104px` through `rem`, `1fr`, or `minmax(min-content, 6.5rem)`. */
export function trackCss(track: BoxTrack, lengthOf: LengthOf): string {
  if (typeof track !== 'object') return sizeCss(track, lengthOf);
  // `0` is written bare: `minmax(0, 1fr)`, the floor that lets a column shrink below its content.
  const min = track.min === 0 ? '0' : sizeCss(track.min, lengthOf);
  return `minmax(${min}, ${sizeCss(track.max, lengthOf)})`;
}

/** A track list in CSS, space-separated. */
export const tracksCss = (tracks: readonly BoxTrack[], lengthOf: LengthOf): string =>
  tracks.map((track) => trackCss(track, lengthOf)).join(' ');

/** The px a fill column is at least, on native: a number, or its `em` in the text's px and the px added to it. */
function fillMinPx(min: BoxFillColumns['min'], emPx: number): number {
  if (typeof min === 'number') return min;
  const [em = '', px = '0'] = min.split('+');
  return Number.parseFloat(em) * emPx + Number.parseFloat(px);
}

/**
 * The percentage of the row a column takes at least so that no more than
 * `atMost` fit: a hair over the share one more would leave each. It does not
 * count the gaps, so a wide gap in a narrow box may leave room for fewer.
 */
const widestShare = (atMost: number): number => Math.floor(10000 / (wholeCount(atMost) + 1) + 1) / 100;

/**
 * A grid's columns in CSS. As many as fit is `auto-fill` over `min`, held to
 * the width `atLeast` columns leave each other in the box less the gaps
 * between them (`gapsOf`, that many gaps as CSS), so that many always fit.
 * `atMost` raises that `min` to a share of the row (`widestShare`).
 */
export function columnsCss(columns: BoxColumns, lengthOf: LengthOf, gapsOf: GapsOf): string {
  if (!isFill(columns)) return tracksCss(columnTracks(columns), lengthOf);
  const { min, atLeast = 1, atMost } = columns;
  const count = wholeCount(atLeast);
  const widest = count === 1 ? '100%' : `calc((100% - ${gapsOf(count - 1)}) / ${count})`;
  const least = typeof min === 'number' ? lengthOf(min) : min.includes('+') ? `calc(${min})` : min;
  const column = atMost === undefined ? least : `max(${widestShare(atMost)}%, ${least})`;
  return `repeat(auto-fill, minmax(min(${widest}, ${column}), 1fr))`;
}

/** How many columns `auto-fill` draws on native: what fits the measured width with its gaps, `atLeast` at least and `atMost` at most, as the web's. `emPx` is the text an `em` reads. */
export function fillCount({ min, atLeast = 1, atMost }: BoxFillColumns, width: number, columnGap: number, emPx: number): number {
  const share = atMost === undefined ? 0 : (width * widestShare(atMost)) / 100;
  const column = Math.max(share, fillMinPx(min, emPx));
  return Math.max(wholeCount(atLeast), wholeCount((width + columnGap) / (Math.max(1, column) + columnGap)));
}

/** The share of the row a column takes on native: its `fr` (its range's `fr` maximum), else an equal share. */
export function trackShare(track: BoxTrack): number {
  const size = typeof track === 'object' ? track.max : track;
  if (typeof size !== 'string' || !size.endsWith('fr')) return 1;
  const share = Number(size.slice(0, -2));
  return Number.isFinite(share) && share > 0 ? share : 1;
}

/** The px floor a row keeps on native: a px track, or a range's px minimum. */
export function trackFloor(track: BoxTrack | undefined): number | undefined {
  if (track === undefined) return undefined;
  const size = typeof track === 'object' ? track.min : track;
  return typeof size === 'number' && size > 0 ? size : undefined;
}

/** A native cell: one column's share of the measured row, and the row's floor. */
export type BoxGridCell = ColumnCell & { flexShrink: 0; minWidth: 0; minHeight?: number };

/**
 * Each column's cell in native's wrapping row, from the box's measured width
 * and the gap between columns (`Columns`' own arithmetic: percentages and a
 * grow, never px from the measure). `null` before the first measure: the
 * cells then stack, as a narrow `Columns` does.
 */
export function nativeGridCells({ columns, ...grid }: BoxGrid, width: number | null, columnGap: number, emPx = 16): BoxGridCell[] | null {
  if (width === null) return null;
  const shares = isFill(columns) ? Array.from({ length: fillCount(columns, width, columnGap, emPx) }, () => 1) : columns.map(trackShare);
  const floor = trackFloor(grid.autoRows);
  return columnCells(width, shares, columnGap).map((cell) => ({
    ...cell,
    flexShrink: 0,
    minWidth: 0,
    ...(floor === undefined ? {} : { minHeight: floor }),
  }));
}

/** The horizontal box-model keys of a flattened native style that `contentWidth` reads. */
export interface HorizontalInsets {
  padding?: unknown;
  paddingHorizontal?: unknown;
  paddingLeft?: unknown;
  paddingRight?: unknown;
  paddingStart?: unknown;
  paddingEnd?: unknown;
  borderWidth?: unknown;
  borderLeftWidth?: unknown;
  borderRightWidth?: unknown;
  borderStartWidth?: unknown;
  borderEndWidth?: unknown;
}

/** The first of these that is a number (a percentage or `auto` counts as none), else 0. */
const firstNumber = (...values: unknown[]): number => {
  const found = values.find((value): value is number => typeof value === 'number' && Number.isFinite(value));
  return found ?? 0;
};

/**
 * The CONTENT width of a native box from the width its `onLayout` reports
 * (the outer frame): less the left and right padding and border, as the web's
 * grid and container queries measure the content box. Yoga resolves a cell's
 * percentage basis against this width, not the frame's.
 */
export function contentWidth(width: number | null, style: HorizontalInsets): number | null {
  if (width === null) return null;
  const left = firstNumber(style.paddingLeft, style.paddingStart, style.paddingHorizontal, style.padding)
    + firstNumber(style.borderLeftWidth, style.borderStartWidth, style.borderWidth);
  const right = firstNumber(style.paddingRight, style.paddingEnd, style.paddingHorizontal, style.padding)
    + firstNumber(style.borderRightWidth, style.borderEndWidth, style.borderWidth);
  return Math.max(0, width - left - right);
}
