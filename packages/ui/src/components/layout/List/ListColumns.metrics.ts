import type { ListColumns, ListItemBaseProps, ListTrack } from './List.base';
import type { UiTheme } from '../../../tokens/theme';
import { columnShares } from '../Columns/Columns.metrics';

/** The tracks as drawn: a share that is not a positive number is `1`, no tracks at all is one full column. */
export const listTracks = ({ tracks }: ListColumns): ListTrack[] =>
  tracks.length === 0 ? [1] : tracks.map((track) => (track === 'auto' ? track : (columnShares([track])[0] ?? 1)));

/** The web's `grid-template-columns`: `minmax(0, 1fr) auto auto`. */
export const listTemplate = (tracks: readonly ListTrack[]): string =>
  tracks.map((track) => (track === 'auto' ? 'auto' : `minmax(0, ${track}fr)`)).join(' ');

/** The place, from 0, of the column a cell names from 1; a column the list lacks is the nearest it has. */
export const trackIndex = (tracks: readonly ListTrack[], column: number): number =>
  Math.min(tracks.length, Math.max(1, Math.round(column) || 1)) - 1;

/**
 * The columns with no cell in this row that come right before the cell in
 * column `index` (or, at `tracks.length`, that end the row): native holds
 * their places, since a flex row closes up where a grid leaves a hole.
 */
export function emptyBefore(present: readonly number[], index: number): number[] {
  const previous = Math.max(-1, ...present.filter((column) => column < index));
  return Array.from({ length: index - previous - 1 }, (_, offset) => previous + 1 + offset);
}

/** The widest cell of each column, from every measured cell: `undefined` where a column has none. */
export function widestCells(cells: Iterable<{ column: number; width: number }>): (number | undefined)[] {
  const widths: (number | undefined)[] = [];
  for (const { column, width } of cells) widths[column] = Math.max(widths[column] ?? 0, width);
  return Array.from(widths);
}

/** `true` while the `'auto'` columns and the gaps leave the shares some of the list's width. */
export function autoColumnsFit(tracks: readonly ListTrack[], widths: readonly (number | undefined)[], gap: number, width: number): boolean {
  const autos = tracks.reduce<number>((sum, track, index) => sum + (track === 'auto' ? (widths[index] ?? 0) : 0), 0);
  const taken = autos + gap * (tracks.length - 1);
  return tracks.every((track) => track === 'auto') ? taken <= width : taken < width;
}

/** What the row itself draws, in px: its padding and its hairline, the same on both renderers; nothing unless asked. */
export function rowLook({ py, bordered }: Pick<ListItemBaseProps, 'py' | 'bordered'>, theme: UiTheme) {
  const space = theme.spacing(py ?? 0);
  return {
    ...(py === undefined ? {} : { paddingTop: space, paddingBottom: space }),
    ...(bordered === undefined
      ? {}
      : {
          borderWidth: 0,
          [bordered === 'top' ? 'borderTopWidth' : 'borderBottomWidth']: 1,
          borderStyle: 'solid' as const,
          borderColor: theme.palette.divider,
        }),
  };
}
