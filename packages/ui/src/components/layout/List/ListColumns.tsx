import MuiBox from '@mui/material/Box/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { LIST_TEST_ID, type ListColumns, type ListTrack } from './List.base';
import type { ListCellProps, ListItemProps, ListProps } from './List.types';
import { listTemplate, listTracks, rowLook, trackIndex } from './ListColumns.metrics';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme';
import type { UiTheme } from '../../../tokens/theme';
import { COLUMNS_BOX_FILL, isColumnsWide } from '../Columns/Columns.metrics';
import { thresholdPx } from '../Columns/threshold';
import { useMeasure } from '../WidthQuery/useMeasure';

interface Rows {
  tracks: readonly ListTrack[];
  /** The columns are on: the list is wide enough. */
  aligned: boolean;
  /** The space between stacked cells, as a CSS length. */
  stackGap: string;
}

/** The columns of the list a row belongs to; `null` in a list that declares none. */
export const RowsContext = React.createContext<Rows | null>(null);

/** Whether the list, measured, is wide enough for its columns; `false` until it is measured. */
function useAligned(from: number | undefined, list: React.RefObject<HTMLUListElement | null>, width: number | null): boolean {
  const theme = useTheme();
  if (from === undefined) return true;
  return width !== null && list.current !== null && isColumnsWide(width, thresholdPx(theme, from, list.current));
}

/**
 * The web list with columns: the `<ul>` is the grid and owns the tracks, and
 * every `<li>` is a subgrid of it, so an `auto` column is one width in every
 * row with nothing measured but the list itself (`useMeasure`, before the
 * first paint, as `Columns` does).
 */
export function ColumnsList({ children, gap = 0, columns, 'aria-label': ariaLabel, ...ids }: Omit<ListProps, 'bullets'> & { columns: ListColumns }): React.JSX.Element {
  const theme = useUiTheme();
  const { ref, width } = useMeasure<HTMLUListElement>();
  const aligned = useAligned(columns.from, ref, width);
  const tracks = listTracks(columns);
  const space = `${theme.spacing(gap)}px`;
  return (
    <MuiBox
      component="ul"
      ref={ref}
      aria-label={ariaLabel}
      data-testid={resolveTestId(ids, LIST_TEST_ID)}
      sx={{
        ...COLUMNS_BOX_FILL,
        margin: 0,
        padding: 0,
        listStyle: 'none',
        display: 'grid',
        gridTemplateColumns: aligned ? listTemplate(tracks) : 'minmax(0, 1fr)',
        // `auto` columns stay as wide as their cells even where no share takes the rest.
        justifyContent: 'start',
        columnGap: `${theme.spacing(columns.gap ?? 0)}px`,
        rowGap: space,
        // Every row is a full line, a `Card as="li"` too.
        '& > *': { gridColumn: '1 / -1' },
      }}
    >
      <RowsContext.Provider value={{ tracks, aligned, stackGap: `${theme.spacing(columns.stackGap ?? 0)}px` }}>{children}</RowsContext.Provider>
    </MuiBox>
  );
}

/** `rowLook` for `sx`, its padding as a CSS length: `sx` reads a bare number as spacing units. */
export function rowSx({ py, bordered }: Pick<ListItemProps, 'py' | 'bordered'>, theme: UiTheme) {
  const hairline = rowLook({ bordered }, theme);
  if (py === undefined) return hairline;
  const space = `${theme.spacing(py)}px`;
  return { ...hairline, paddingTop: space, paddingBottom: space };
}

/** A row's `<li>` in a list with columns: the list's own tracks, or its cells one under another. */
export function ColumnsItem({ children, py, bordered, rows, ...ids }: ListItemProps & { rows: Rows }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <MuiBox
      component="li"
      data-testid={resolveTestId(ids)}
      sx={{
        ...rowSx({ py, bordered }, theme),
        ...(rows.aligned
          ? { display: 'grid', gridTemplateColumns: 'subgrid', alignItems: 'center' }
          : { display: 'flex', flexDirection: 'column', gap: rows.stackGap }),
      }}
    >
      {children}
    </MuiBox>
  );
}

/**
 * One cell of a row, placed in its column by number, so a cell the row lacks
 * leaves its column empty. In a share the content fills the column; in an
 * `'auto'` column it keeps its own width, from the column's start. A word
 * wider than the column breaks inside it.
 */
export function ListCell({ column, children, ...ids }: ListCellProps): React.JSX.Element {
  const rows = React.useContext(RowsContext);
  const index = rows === null ? 0 : trackIndex(rows.tracks, column);
  return (
    <MuiBox
      data-testid={resolveTestId(ids)}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: rows?.tracks[index] === 'auto' ? 'flex-start' : 'stretch',
        minWidth: 0,
        overflowWrap: 'anywhere',
        ...(rows?.aligned ? { gridColumn: index + 1, gridRow: 1 } : {}),
      }}
    >
      {children}
    </MuiBox>
  );
}
