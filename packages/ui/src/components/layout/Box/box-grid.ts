import type { BoxBaseProps, BoxColumns, BoxTrack, BoxTrackSize } from './Box.base';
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
  columns: readonly BoxTrack[];
  rows?: readonly BoxTrack[];
  autoRows?: BoxTrack;
}

/** An equal column that never widens for long content: CSS's `minmax(0, 1fr)`. */
const EQUAL_COLUMN: BoxTrack = { min: 0, max: '1fr' };

/** `2` is two equal columns; a list is the columns as given. A count under one is one column. */
export function columnTracks(columns: BoxColumns): readonly BoxTrack[] {
  if (typeof columns !== 'number') return columns.length === 0 ? [EQUAL_COLUMN] : columns;
  const count = Number.isFinite(columns) ? Math.max(1, Math.floor(columns)) : 1;
  return Array.from({ length: count }, () => EQUAL_COLUMN);
}

/** The grid a box's props ask for, or `null` for a box that is not a grid. */
export function resolveBoxGrid(props: Pick<BoxBaseProps, 'columns' | 'rows' | 'autoRows'>): BoxGrid | null {
  if (props.columns === undefined && props.rows === undefined) return null;
  return {
    columns: columnTracks(props.columns ?? 1),
    ...(props.rows === undefined ? {} : { rows: props.rows }),
    ...(props.autoRows === undefined ? {} : { autoRows: props.autoRows }),
  };
}

/** A design px length, as the renderer writes it (`rem` on the web). */
export type LengthOf = (px: number) => string;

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
export function nativeGridCells(grid: BoxGrid, width: number | null, columnGap: number): BoxGridCell[] | null {
  if (width === null) return null;
  const floor = trackFloor(grid.autoRows);
  return columnCells(width, grid.columns.map(trackShare), columnGap).map((cell) => ({
    ...cell,
    flexShrink: 0,
    minWidth: 0,
    ...(floor === undefined ? {} : { minHeight: floor }),
  }));
}
