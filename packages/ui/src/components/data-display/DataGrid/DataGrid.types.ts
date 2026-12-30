import type React from 'react';

import type { DataGridCopy } from '../../../copy';
import type { BoxContainerLine } from '../../layout/Box/box-below-entry';

export type GridSizeMode = 'auto' | 'fixed' | 'fill';
export type GridDensity = 'compact' | 'comfortable' | 'spacious';
export type SortDirection = 'asc' | 'desc' | null;
export type GridSelectionMode = 'none' | 'single' | 'multi';
export type PaginationMode = 'client' | 'server';
export type SortMode = 'client' | 'server';
export type FilterMode = 'client' | 'server';
export type EditMode = 'none' | 'cell' | 'row';

/**
 * A column's `width` once a container is wide enough, as in `Box` `below`: a
 * share of the table on a desktop, the text's own width in a narrow one.
 */
export interface GridColumnWidthFrom {
  /** The container's width from which it applies: design px through the type scale, or `'px(800)'`, that very px. */
  from: BoxContainerLine;
  /** The `Box container` to measure. Unset, the nearest one; with none round the grid, `width` stays. */
  container?: string;
  /** What `width` becomes there, in the same words. */
  size: number | string;
}

export interface GridColumn<T = Record<string, unknown>> {
  /** Unique column id (stable across renders) */
  id: string;
  /** Column header label (string or node) */
  header: React.ReactNode;
  /** Accessor: key or function to derive value from row */
  accessor?: keyof T | ((row: T) => unknown);
  /** Column type influences default formatting and editors */
  type?: 'text' | 'number' | 'date' | 'datetime' | 'boolean' | 'currency' | 'actions';
  /**
   * Width hint and min/max constraints. A number is design px, scaled with the
   * theme's type scale (1 or less is a fraction of the table, as in `sx`); a
   * string (`'312px'`, `'20%'`) is used as given.
   */
  width?: number | string;
  minWidth?: number | string;
  maxWidth?: number | string;
  /**
   * Native only: the column is never narrower than this many characters of its
   * cells' text, at the reader's text size, plus the cell's padding. A device
   * has no `<table>` to widen a column to its longest word. The web does that
   * by itself and ignores this.
   */
  minChars?: number;
  /** Another `width` where the grid has the room: see {@link GridColumnWidthFrom}. */
  widthFrom?: GridColumnWidthFrom;
  /** Column is initially hidden */
  hidden?: boolean;
  /** Pin to left/right (sticky) */
  pin?: 'left' | 'right';
  /** Enable/disable sort, filter, resize, reorder, edit per column */
  enableSort?: boolean;
  enableFilter?: boolean;
  enableResize?: boolean;
  enableReorder?: boolean;
  enableEdit?: boolean;
  /** Custom renderers */
  cell?: (ctx: { value: unknown; row: T; rowIndex: number; col: GridColumn<T> }) => React.ReactNode;
  /**
   * Fired by a click anywhere in the cell, its padding included. Opening a row
   * from a wrapper inside the content left the padding dead: a strip either
   * side of every column that showed the hover and did nothing (FUT-3849).
   */
  onCellClick?: (row: T) => void;
  headerCell?: (col: GridColumn<T>) => React.ReactNode;
  /** Cell editor renderer (edit mode) */
  editor?: (ctx: {
    value: unknown;
    row: T;
    onChange: (next: unknown) => void;
    commit: () => void;
    cancel: () => void;
  }) => React.ReactNode;
  /** Column-specific filter UI and predicate (client mode) */
  filterComponent?: (ctx: {
    value: unknown;
    setValue: (next: unknown) => void;
    col: GridColumn<T>;
  }) => React.ReactNode;
  filterPredicate?: (value: unknown, filterValue: unknown, row: T) => boolean;
  /** Accessibility label for header button controls */
  ariaLabel?: string;
}

export interface GridSort {
  id: string; // column id
  dir: SortDirection; // asc | desc | null
}

export interface GridFilter {
  id: string; // column id
  value: unknown; // opaque filter value per column type
}

export interface GridRowExpansion<T = Record<string, unknown>> {
  /** Render expanded content */
  render: (row: T, rowIndex: number) => React.ReactNode;
  /** Controlled expanded row ids */
  expandedRowIds?: Array<string | number>;
  /** Uncontrolled defaults */
  defaultExpandedRowIds?: Array<string | number>;
  /** Row id equality uses `getRowId` */
  onChangeExpanded?: (ids: Array<string | number>) => void;
  /**
   * Which rows HAVE a detail. Omitted, every row does. A row it refuses keeps
   * the (empty) chevron cell, so the columns still line up, but offers no
   * toggle — a chevron that opens onto nothing is a promise the row cannot keep.
   */
  isRowExpandable?: (row: T) => boolean;
  /** The chevron's accessible name while the row is collapsed. Defaults to `copy.expandRow`. */
  expandLabel?: string;
  /** The chevron's accessible name while the row is expanded. Defaults to `copy.collapseRow`. */
  collapseLabel?: string;
}

export interface GridSelection {
  mode?: GridSelectionMode; // none | single | multi
  selectedRowIds?: Array<string | number>; // controlled
  defaultSelectedRowIds?: Array<string | number>;
  onChangeSelected?: (ids: Array<string | number>) => void;
}

export interface GridPagination {
  mode?: PaginationMode; // client | server
  pageIndex?: number; // controlled, 0-based
  pageSize?: number; // rows per page
  rowCount?: number; // total rows (server)
  onChangePage?: (nextIndex: number) => void;
  onChangePageSize?: (nextSize: number) => void;
}

export interface GridSorting {
  mode?: SortMode; // client | server
  sortBy?: GridSort[]; // controlled
  defaultSortBy?: GridSort[];
  onChangeSortBy?: (next: GridSort[]) => void;
}

export interface GridFiltering {
  mode?: FilterMode; // client | server
  filters?: GridFilter[]; // controlled
  defaultFilters?: GridFilter[];
  onChangeFilters?: (next: GridFilter[]) => void;
}

export interface GridEditing<T = Record<string, unknown>> {
  mode?: EditMode; // none | cell | row
  /** Called when a cell (or row) attempts to commit a value */
  onEditCommit?: (ctx: {
    rowId: string | number;
    colId: string;
    value: unknown;
    row: T;
  }) => Promise<void> | void;
  /** Validation error message per cell (controlled) */
  getCellError?: (rowId: string | number, colId: string) => string | undefined;
}

export interface DataGridProps<T = Record<string, unknown>> extends React.HTMLAttributes<HTMLElement> {
  /**
   * What an empty result reads as. REQUIRED — the fallback was the English
   * "No data available", on the package every host renders.
   */
  emptyText: string;
  /**
   * Every fallback word the grid's own chrome renders — a sortable header's
   * name, a row's selection checkbox, the select-all checkbox, the expand
   * chevron's two states, and the grid's own accessible name. REQUIRED — the
   * fallbacks were English literals with no way to localise them. A caller's
   * `column.ariaLabel`, `expansion.expandLabel`/`collapseLabel` and the grid's
   * own `ariaLabel` still win over it wherever both are given.
   */
  copy: DataGridCopy;
  /** Dataset (client mode uses this array; server mode renders current page) */
  rows: T[];
  /**
   * Stable row id accessor. Without it a row's id is its `id` when present
   * (`0` and `''` included), else `"\u0000row-<i>"`, where `i` is the row's
   * index in this `rows` array (before the grid's own sort, filter and page),
   * which no caller id equals. That id stays on the row through the grid's
   * own sort and when the parent passes new but equal row objects, but moves
   * with the row's position when the caller reorders, inserts or removes rows:
   * give such rows an `id` or pass `getRowId`. Selection, expansion and the
   * editing callbacks hold that id; the number `1` and the string `"1"` are
   * two ids.
   */
  getRowId?: (row: T, index: number) => string | number;
  /** Column definitions */
  columns: GridColumn<T>[];

  /** Sizing, density, and layout */
  sizeMode?: GridSizeMode; // auto | fixed | fill
  /**
   * compact | comfortable | spacious. Defaults to `'comfortable'` — NOT the
   * host theme's density: a theme density still scales row height, but only
   * once, through `rem()` (FUT-2886). Pass this explicitly for a deliberate,
   * per-grid density on top of that.
   */
  density?: GridDensity;
  /** Row height (default 52) — design px, scaled with the theme's type scale; `density` scales it first. */
  rowHeight?: number;
  /** Header row height (default 56) — design px, scaled with the theme's type scale. */
  headerHeight?: number;
  footerHeight?: number; // optional

  /** Interaction features */
  selection?: GridSelection;
  pagination?: GridPagination;
  sorting?: GridSorting;
  filtering?: GridFiltering;
  expansion?: GridRowExpansion<T>;
  editing?: GridEditing<T>;

  /** Virtualization toggles */
  virtualizeRows?: boolean; // default: true for large datasets
  virtualizeColumns?: boolean; // optional; default: false

  /** Sticky headers/footers and pinned columns */
  stickyHeader?: boolean;
  stickyFooter?: boolean;

  /** Empty/loading/error states */
  loading?: boolean;
  error?: React.ReactNode; // message or node for error state
  emptyState?: React.ReactNode; // custom empty component

  /** Server-fetch hooks (used by server modes) */
  onRequestData?: (params: {
    pageIndex?: number;
    pageSize?: number;
    sortBy?: GridSort[];
    filters?: GridFilter[];
  }) => void;

  /**
   * The id (as `getRowId` returns it) of ONE row to show first and mark with
   * the theme's primary colour (a leading accent bar and a faint fill) — e.g.
   * the record the user has just saved. The
   * row is moved to the top AFTER sorting and BEFORE pagination, so it leads
   * whatever the sort; it is shown once, never also in its sorted place. An id
   * that matches no row pins nothing. Omitted or `null`: rows are untouched.
   * A client `filtering` that excludes the row still hides it: the grid's own
   * filter runs first (DataViews, which filters before handing rows over,
   * keeps the pinned row regardless).
   */
  pinnedRowId?: string | number | null;
  /**
   * Screen-reader text for the pinned row (e.g. "Saved just now"), rendered
   * visually hidden at the start of its first cell. The host supplies it: the
   * grid carries no wording of its own.
   */
  pinnedRowLabel?: string;

  /** Accessibility */
  ariaLabel?: string; // label for entire grid region
  ariaDescription?: string;

  /** Testing id passthrough */
  'data-testid'?: string;
}