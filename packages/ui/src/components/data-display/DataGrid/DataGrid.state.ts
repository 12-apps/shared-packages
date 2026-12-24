/**
 * The DataGrid's NEUTRAL state: everything both renderers derive the same way.
 *
 * The row pipeline (filter, sort, pin, page), the controlled-or-internal sort,
 * the selection and expansion flags and the row-height arithmetic hold no DOM
 * and no MUI, so the web model (`DataGrid.model.ts`) and the native build
 * (`DataGrid.native.tsx`) both read them from here; neither keeps a copy.
 *
 * Controlled/uncontrolled is resolved in ONE place per feature: a caller that
 * passes `sorting.sortBy` owns the sort, and a caller that does not gets the
 * internal state — the component never holds a second, divergent copy.
 */
import { useCallback, useMemo, useState } from 'react';

import { rowIdWithFallback } from '../../../utils/row-identity';

import {
  GRID_COMPACT_MIN_ROW,
  GRID_COMPACT_RATIO,
  GRID_ROW_HEIGHT,
  GRID_SPACIOUS_RATIO,
} from './DataGrid.metrics';
import { processRows } from './DataGrid.rows';
import type {
  DataGridProps,
  GridColumn,
  GridDensity,
  GridFilter,
  GridSort,
  SortDirection,
} from './DataGrid.types';

export const DEFAULT_PAGE_SIZE = 50;
/** Below this many rows, virtualization costs more than it saves. */
export const VIRTUALIZATION_THRESHOLD = 100;
const NEVER_PINNED = (): boolean => false;

/** The props the neutral state reads, shared by the web and native prop types. */
export type GridStateProps<T extends Record<string, unknown>> = Pick<
  DataGridProps<T>,
  | 'rows'
  | 'getRowId'
  | 'columns'
  | 'pinnedRowId'
  | 'filtering'
  | 'sorting'
  | 'pagination'
  | 'virtualizeRows'
  | 'selection'
  | 'expansion'
  | 'onRequestData'
  | 'density'
  | 'rowHeight'
>;

/** Selection and expansion, each resolved once against its controlled prop. */
export interface GridRowFlags {
  selectedRowIds: Array<string | number>;
  selectedRowIdsSet: ReadonlySet<string | number>;
  expandedRowIdsSet: ReadonlySet<string | number>;
  setSelectedRowIds: (ids: Array<string | number>) => void;
  onToggleRow: (rowId: string | number, isSelected: boolean) => void;
  onToggleExpansion: (rowId: string | number) => void;
}

/** What both renderers need, and nothing either has to derive. */
export interface GridState<T extends Record<string, unknown>> extends GridRowFlags {
  /**
   * The density this render actually used: `props.density`, else
   * `'comfortable'` — the grid's own normal density, never re-picked from the
   * theme (FUT-2886).
   */
  density: GridDensity;
  /** A row's height in design px, density applied, before any type scale. */
  designRowHeight: number;
  visibleColumns: GridColumn<T>[];
  processedRows: T[];
  /**
   * The id of the processed row at `index`: `rowIdOf` with the row's index in
   * the caller's `rows` as its fallback (one per copy of an object listed
   * twice), so a row with no id keeps its id through a sort, a filter, a page
   * and fresh but equal row objects.
   */
  rowIdAt: (row: T, index: number) => string | number;
  /** Is this the row `pinnedRowId` resolved to? Always false when none is pinned. */
  isPinnedRow: (row: T) => boolean;
  virtualized: boolean;
  sortBy: readonly GridSort[];
  onSort: (columnId: string) => void;
}

/**
 * A row's selection and expansion id: `getRowId(row, index)`, else `row.id`
 * when it is present (`0` and `''` included), else the NUL-prefixed
 * `\u0000row-<sourceIndex>`, which no caller id equals (FUT-8608).
 * `sourceIndex` is the row's index in the caller's `rows`, before the grid's
 * own sort, filter and page, so the id stays on the row through them and
 * through fresh but equal row objects; it defaults to `index`. Its React key
 * is `rowReactKey` of it.
 */
export function rowIdOf<T>(
  row: T,
  index: number,
  getRowId?: (row: T, index: number) => string | number,
  sourceIndex: number = index,
): string | number {
  if (getRowId) return getRowId(row, index);
  return rowIdWithFallback(row, sourceIndex);
}

/**
 * `rowIdOf` bound to this render's `rows`, `getRowId` and processed rows: the
 * id of the processed row at `index`. Each row object's indices in the
 * caller's `rows` are listed once per `rows`; the ids are then resolved once
 * per processed rows, the k-th drawn copy of an object taking its k-th index
 * (the filter keeps order and the sort is stable), so an object listed twice
 * gets two ids, as it gets two rows.
 */
function useRowIdAt<T extends Record<string, unknown>>(
  props: GridStateProps<T>,
  processedRows: readonly T[],
): (row: T, index: number) => string | number {
  const { rows, getRowId } = props;
  const sourceIndices = useMemo(() => {
    if (getRowId) return undefined;
    const map = new Map<T, number[]>();
    rows.forEach((row, index) => {
      const list = map.get(row);
      if (list) list.push(index);
      else map.set(row, [index]);
    });
    return map;
  }, [rows, getRowId]);
  const ids = useMemo(() => {
    if (!sourceIndices) return undefined;
    const handedOut = new Map<T, number>();
    return processedRows.map((row, index) => {
      const nth = handedOut.get(row) ?? 0;
      handedOut.set(row, nth + 1);
      return rowIdOf(row, index, undefined, sourceIndices.get(row)?.[nth] ?? index);
    });
  }, [processedRows, sourceIndices]);
  return useCallback(
    (row: T, index: number) => {
      const id = ids?.[index];
      if (id !== undefined && processedRows[index] === row) return id;
      return rowIdOf(row, index, getRowId);
    },
    [getRowId, ids, processedRows],
  );
}

/** The row height a density implies, in design px. */
export function densityHeight(base: number, density: GridDensity | undefined): number {
  if (density === 'compact') return Math.max(base * GRID_COMPACT_RATIO, GRID_COMPACT_MIN_ROW);
  if (density === 'spacious') return base * GRID_SPACIOUS_RATIO;
  return base;
}

/**
 * The pinned-row test for {@link processRows}, or undefined when no row is
 * pinned. The row is resolved ONCE against the caller's `rows` (ids compared
 * as strings, so `7` pins the row whose id is `"7"`), and the test is object
 * identity — the sort and the page slice keep row objects, never copy them.
 */
function usePinnedTest<T extends Record<string, unknown>>(props: GridStateProps<T>): ((row: T) => boolean) | undefined {
  const { rows, getRowId, pinnedRowId } = props;
  return useMemo(() => {
    if (pinnedRowId === undefined || pinnedRowId === null) return undefined;
    const wanted = String(pinnedRowId);
    const pinned = rows.find((row, index) => {
      const id = getRowId ? getRowId(row, index) : (row as { id?: unknown }).id;
      return id !== undefined && String(id) === wanted;
    });
    return pinned === undefined ? undefined : (row: T) => row === pinned;
  }, [rows, getRowId, pinnedRowId]);
}

/** The rows this render should show, with every client-mode step resolved. */
function useProcessedRows<T extends Record<string, unknown>>(
  props: GridStateProps<T>,
  columnMap: ReadonlyMap<string, GridColumn<T>>,
  sortBy: readonly GridSort[],
  filters: readonly GridFilter[],
  isPinned: ((row: T) => boolean) | undefined,
): T[] {
  const { rows, filtering = {}, sorting = {}, pagination, virtualizeRows = true } = props;
  const pageIndex = pagination?.pageIndex ?? 0;
  const pageSize = pagination?.pageSize ?? DEFAULT_PAGE_SIZE;
  return useMemo(
    () =>
      processRows({
        rows,
        columnMap,
        filters,
        sortBy,
        needsFiltering: filtering.mode === 'client' && filters.length > 0,
        needsSorting: sorting.mode === 'client' && sortBy.length > 0,
        // Virtualization already slices; doing both would page a page.
        needsPagination: pagination?.mode === 'client' && !virtualizeRows,
        isPinned,
        pageIndex,
        pageSize,
      }),
    [
      rows,
      columnMap,
      filters,
      sortBy,
      filtering.mode,
      sorting.mode,
      pagination?.mode,
      virtualizeRows,
      isPinned,
      pageIndex,
      pageSize,
    ],
  );
}

/** The next `sortBy` for a header press: asc → desc → unsorted. */
export function nextSortBy(current: readonly GridSort[], columnId: string): GridSort[] {
  const existing = current.find((sort) => sort.id === columnId);
  let dir: SortDirection = 'asc';
  if (existing?.dir === 'asc') dir = 'desc';
  else if (existing?.dir === 'desc') dir = null;
  return dir ? [{ id: columnId, dir }] : current.filter((sort) => sort.id !== columnId);
}

/** Selection + expansion, each resolved once against its controlled prop. */
function useRowFlags<T extends Record<string, unknown>>(props: GridStateProps<T>): GridRowFlags {
  const { selection = { mode: 'none' }, expansion } = props;
  const [internalSelected, setInternalSelected] = useState(selection.defaultSelectedRowIds ?? []);
  const [internalExpanded, setInternalExpanded] = useState(expansion?.defaultExpandedRowIds ?? []);
  const selectedRowIds = selection.selectedRowIds ?? internalSelected;
  const expandedRowIds = expansion?.expandedRowIds ?? internalExpanded;

  const commitSelected = useCallback(
    (ids: Array<string | number>) => {
      if (selection.onChangeSelected) selection.onChangeSelected(ids);
      else setInternalSelected(ids);
    },
    [selection],
  );

  return {
    selectedRowIds,
    selectedRowIdsSet: useMemo(() => new Set(selectedRowIds), [selectedRowIds]),
    expandedRowIdsSet: useMemo(() => new Set(expandedRowIds), [expandedRowIds]),
    setSelectedRowIds: commitSelected,
    onToggleRow: (rowId, isSelected) => {
      if (selection.mode === 'single') commitSelected(isSelected ? [rowId] : []);
      else if (selection.mode === 'multi') {
        commitSelected(
          isSelected
            ? [...selectedRowIds, rowId]
            : selectedRowIds.filter((id) => id !== rowId),
        );
      }
    },
    onToggleExpansion: (rowId) => {
      if (!expansion) return;
      const next = expandedRowIds.includes(rowId)
        ? expandedRowIds.filter((id) => id !== rowId)
        : [...expandedRowIds, rowId];
      if (expansion.onChangeExpanded) expansion.onChangeExpanded(next);
      else setInternalExpanded(next);
    },
  };
}

/**
 * A header press, routed to whoever owns the sort: the server (which must
 * re-query — sorting the current page locally would reorder one page of a
 * dataset and call it sorted), the caller's `onChangeSortBy`, or internal state.
 */
function useSortHandler<T extends Record<string, unknown>>(
  props: GridStateProps<T>,
  sortBy: readonly GridSort[],
  filters: readonly GridFilter[],
  setInternalSortBy: (next: GridSort[]) => void,
): (columnId: string) => void {
  const { sorting = {}, pagination, onRequestData } = props;
  return useCallback(
    (columnId: string) => {
      const next = nextSortBy(sortBy, columnId);
      if (sorting.mode === 'server' && onRequestData) {
        onRequestData({
          pageIndex: pagination?.pageIndex ?? 0,
          pageSize: pagination?.pageSize ?? DEFAULT_PAGE_SIZE,
          sortBy: next,
          filters: [...filters],
        });
        return;
      }
      if (sorting.onChangeSortBy) sorting.onChangeSortBy(next);
      else setInternalSortBy(next);
    },
    [sortBy, sorting, onRequestData, pagination, filters, setInternalSortBy],
  );
}

/** Sort and filter, each resolved ONCE against its controlled prop. */
function useSortAndFilter<T extends Record<string, unknown>>(props: GridStateProps<T>): {
  sortBy: readonly GridSort[];
  filters: readonly GridFilter[];
  setInternalSortBy: (next: GridSort[]) => void;
} {
  const { sorting = {}, filtering = {} } = props;
  const [internalSortBy, setInternalSortBy] = useState<GridSort[]>(sorting.defaultSortBy ?? []);
  const [internalFilters] = useState<GridFilter[]>(filtering.defaultFilters ?? []);
  return {
    sortBy: sorting.sortBy ?? internalSortBy,
    filters: filtering.filters ?? internalFilters,
    setInternalSortBy,
  };
}

/** The grid's neutral state, read by the web model and the native build. */
export function useGridState<T extends Record<string, unknown>>(props: GridStateProps<T>): GridState<T> {
  const { columns } = props;
  const { sortBy, filters, setInternalSortBy } = useSortAndFilter(props);
  // An explicit `density` prop wins; otherwise the grid's own normal density,
  // never from the theme (FUT-2886) — each renderer's own scale applies once.
  const density = props.density ?? 'comfortable';
  const designRowHeight = densityHeight(props.rowHeight ?? GRID_ROW_HEIGHT, density);
  const columnMap = useMemo(
    () => new Map(columns.map((column) => [column.id, column])),
    [columns],
  );
  const visibleColumns = useMemo(() => columns.filter((column) => !column.hidden), [columns]);
  const isPinned = usePinnedTest(props);
  const processedRows = useProcessedRows(props, columnMap, sortBy, filters, isPinned);
  const virtualized =
    (props.virtualizeRows ?? true) && processedRows.length > VIRTUALIZATION_THRESHOLD;
  const onSort = useSortHandler(props, sortBy, filters, setInternalSortBy);
  const rowIdAt = useRowIdAt(props, processedRows);

  return {
    density,
    designRowHeight,
    visibleColumns,
    processedRows,
    rowIdAt,
    isPinnedRow: isPinned ?? NEVER_PINNED,
    virtualized,
    sortBy,
    onSort,
    ...useRowFlags(props),
  };
}
