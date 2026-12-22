import * as React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { LIST_TEST_ID, type ListColumns, type ListTrack } from './List.base';
import type { ListCellProps, ListItemProps, ListProps } from './List.types.native';
import { autoColumnsFit, emptyBefore, listTracks, rowLook, trackIndex, widestCells } from './ListColumns.metrics';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { COLUMNS_BOX_FILL, isColumnsWide } from '../Columns/Columns.metrics';
import { useMeasure } from '../WidthQuery/useMeasure.native';

interface CellWidths {
  /** The widest cell of each `'auto'` column, once measured. */
  widths: readonly (number | undefined)[];
  /** A cell's own content width in its column; `null` when the cell leaves it. */
  report: (cell: string, column: number, width: number | null) => void;
}

interface Rows extends CellWidths {
  tracks: readonly ListTrack[];
  /** The columns are on: the list is wide enough. */
  aligned: boolean;
  gap: number;
  stackGap: number;
}

interface Row {
  /** The columns this row has a cell in. */
  present: readonly number[];
  /** Says a cell sits in `column`; the returned function takes it back. */
  enter: (column: number) => () => void;
}

/** The columns of the list a row belongs to; `null` in a list that declares none. */
export const RowsContext = React.createContext<Rows | null>(null);
const RowContext = React.createContext<Row | null>(null);

const sameWidths = (a: readonly (number | undefined)[], b: readonly (number | undefined)[]): boolean =>
  a.length === b.length && a.every((width, index) => width === b[index]);

/**
 * The widest cell of each column across the rows, following a cell that grows,
 * shrinks, comes or goes. A cell reports the width of its CONTENT, which the
 * shared width only pads (`minWidth`). Stacked, the list's own width limits it
 * too: `useContentWidth` keeps that limit from being taken for a narrow cell.
 */
function useCellWidths(): CellWidths {
  const cells = React.useRef(new Map<string, { column: number; width: number }>());
  const [widths, setWidths] = React.useState<readonly (number | undefined)[]>([]);
  // As `useMeasure`: a report that changes no shared width sets nothing, so renders nothing.
  const kept = React.useRef(widths);
  const report = React.useCallback((cell: string, column: number, width: number | null) => {
    if (width === null) cells.current.delete(cell);
    else cells.current.set(cell, { column, width });
    const next = widestCells(cells.current.values());
    if (sameWidths(kept.current, next)) return;
    kept.current = next;
    setWidths(next);
  }, []);
  return { widths, report };
}

/**
 * The native list with columns. Yoga has no grid, so the list measures itself
 * and every `'auto'` cell (`onLayout`) and hands each row the widest cell of
 * each column. Until it is measured, below `from`, and where the `'auto'`
 * columns would leave the shares no room, a row's cells are one under another.
 */
export function ColumnsList({ children, gap = 0, columns, 'aria-label': ariaLabel, ...ids }: Omit<ListProps, 'bullets'> & { columns: ListColumns }): React.JSX.Element {
  const theme = useUiTheme();
  const { width, onLayout } = useMeasure<View>();
  const { widths, report } = useCellWidths();
  const tracks = listTracks(columns);
  const space = theme.spacing(columns.gap ?? 0);
  const aligned = width !== null && isColumnsWide(width, columns.from ?? 0) && autoColumnsFit(tracks, widths, space, width);
  return (
    <View
      role="list"
      aria-label={ariaLabel}
      testID={resolveTestId(ids, LIST_TEST_ID)}
      onLayout={onLayout}
      style={[COLUMNS_BOX_FILL, { flexDirection: 'column', gap: theme.spacing(gap) }]}
    >
      <RowsContext.Provider value={{ tracks, aligned, gap: space, stackGap: theme.spacing(columns.stackGap ?? 0), widths, report }}>{children}</RowsContext.Provider>
    </View>
  );
}

/** Which columns the row has a cell in, from the cells themselves, so a cell inside a component of its own counts. */
function useRow(): Row {
  const [entered, setEntered] = React.useState<readonly number[]>([]);
  const enter = React.useCallback((column: number) => {
    setEntered((columns) => [...columns, column]);
    return () =>
      setEntered((columns) => {
        const at = columns.indexOf(column);
        return columns.filter((_, index) => index !== at);
      });
  }, []);
  return React.useMemo(() => ({ present: entered, enter }), [entered, enter]);
}

/** A share's slot takes its part of what the `'auto'` columns leave; the percentage basis is the content's width where the list has no definite width. */
const shareStyle = (share: number) => ({ flexBasis: '0%', flexGrow: share, flexShrink: 1, minWidth: 0 }) as const;

/** The places of the columns a row has no cell in, each as wide as the column. */
function EmptyColumns({ rows, columns }: { rows: Rows; columns: readonly number[] }): React.JSX.Element {
  return (
    <>
      {columns.map((index) => {
        const track = rows.tracks[index];
        return <View key={index} aria-hidden style={typeof track === 'number' ? shareStyle(track) : { width: rows.widths[index] ?? 0, flexShrink: 0 }} />;
      })}
    </>
  );
}

/** A row in a list with columns: a line of slots as wide as the list's columns, or its cells one under another. */
export function ColumnsItem({ children, py, bordered, rows, ...ids }: ListItemProps & { rows: Rows }): React.JSX.Element {
  const theme = useUiTheme();
  const row = useRow();
  return (
    <View
      role="listitem"
      testID={resolveTestId(ids)}
      style={[
        rowLook({ py, bordered }, theme),
        rows.aligned ? { flexDirection: 'row', alignItems: 'center', columnGap: rows.gap } : { flexDirection: 'column', gap: rows.stackGap },
      ]}
    >
      <RowContext.Provider value={row}>{children}</RowContext.Provider>
      {rows.aligned ? <EmptyColumns rows={rows} columns={emptyBefore(row.present, rows.tracks.length)} /> : null}
    </View>
  );
}

/**
 * Reports an `'auto'` cell's content width to the list, and forgets it with the
 * cell. When the columns did not fit and the row stacks, the list may limit the
 * content; reported, that width would fit, and the row would flip for ever. So
 * the cell asks for its stacked width once and says it to nobody: the width it
 * had in the columns stands until a layout gives another one, which only a new
 * content or a new list width does.
 */
function useContentWidth({ aligned, report }: Rows, index: number) {
  const cell = React.useId();
  const ref = React.useRef<View>(null);
  const last = React.useRef<number | null>(null);
  const stacked = React.useRef<number | 'asked' | null>(null);
  React.useLayoutEffect(() => {
    // A cell moved to another column keeps its size, so no layout event says it again.
    if (last.current !== null) report(cell, index, last.current);
    return () => report(cell, index, null);
  }, [cell, index, report]);
  React.useLayoutEffect(() => {
    // A cell not measured yet has no width from the columns to keep.
    if (aligned || last.current === null) return;
    stacked.current = 'asked';
    ref.current?.measure((_x, _y, width) => {
      stacked.current = width;
    });
  }, [aligned]);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    if (stacked.current === 'asked' || stacked.current === width) return;
    stacked.current = null;
    last.current = width;
    report(cell, index, width);
  };
  return { ref, onLayout };
}

/** An `'auto'` cell's content at its own width, and never wider than a stacked row. */
function MeasuredContent({ rows, index, children }: { rows: Rows; index: number; children?: React.ReactNode }): React.JSX.Element {
  const measured = useContentWidth(rows, index);
  return (
    <View {...measured} style={[{ alignSelf: 'flex-start' }, rows.aligned ? null : { maxWidth: '100%' }]}>
      {children}
    </View>
  );
}

/** How a cell's slot is laid out: nothing of its own while the row is stacked. */
function slotStyle(rows: Rows, index: number) {
  if (!rows.aligned) return undefined;
  const track = rows.tracks[index];
  return typeof track === 'number' ? shareStyle(track) : { flexShrink: 0, minWidth: rows.widths[index] ?? 0 };
}

function PlacedCell({ column, children, rows, row, ...ids }: ListCellProps & { rows: Rows; row: Row }): React.JSX.Element {
  const index = trackIndex(rows.tracks, column);
  const { enter } = row;
  React.useLayoutEffect(() => enter(index), [enter, index]);
  return (
    <>
      {rows.aligned ? <EmptyColumns rows={rows} columns={emptyBefore(row.present, index)} /> : null}
      <View testID={resolveTestId(ids)} style={slotStyle(rows, index)}>
        {rows.tracks[index] === 'auto' ? (
          <MeasuredContent rows={rows} index={index}>
            {children}
          </MeasuredContent>
        ) : (
          children
        )}
      </View>
    </>
  );
}

/**
 * One cell of a row, in the column it names. In a share the content fills the
 * column; in an `'auto'` column it keeps its own width, from the column's
 * start. The columns the row lacks before it hold their places.
 */
export function ListCell({ children, ...props }: ListCellProps): React.JSX.Element {
  const rows = React.useContext(RowsContext);
  const row = React.useContext(RowContext);
  if (rows === null || row === null) return <View testID={resolveTestId(props)}>{children}</View>;
  return (
    <PlacedCell {...props} rows={rows} row={row}>
      {children}
    </PlacedCell>
  );
}
