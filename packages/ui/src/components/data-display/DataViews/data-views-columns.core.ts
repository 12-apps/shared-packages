import { useMemo, type ReactNode } from "react";

import type { GridColumn } from "../DataGrid/DataGrid.types";

import { isActionsColumn } from "./data-views-grid-helpers.core";
import type { DataViewColumn, RowAction } from "./data-views-types";

/**
 * Every column derivation the DataViews grid needs, in one place: the auto kebab
 * actions column, the id list that seeds a pristine view state, what the grid
 * actually renders once visibility is applied, and the show/hide menu's list.
 *
 * Shared by the web grid and the native build. What DRAWS a column (the kebab
 * cell, a clickable cell) is the host's, handed in as {@link DataViewsColumnBuilders}:
 * no MUI and no DOM here.
 */

/** A column the user may show/hide via the toolbar's ColumnsMenu. */
export interface HideableColumn {
  id: string;
  label: string;
}

/** What a host's actions-column builder is given. */
export interface ActionsColumnBuild<T extends Record<string, unknown>> {
  /** Actions that build the auto "⋮" kebab. Ignored when `renderRowMenu` is set. */
  rowActions: RowAction<T>[];
  /** Optional leading slot (e.g. a favourite star) rendered before the kebab. */
  leading?: (row: T) => ReactNode;
  testIdPrefix: string;
  getRowId: (row: T) => string | number;
  /** A bespoke per-row menu drawn INSTEAD of the auto kebab. */
  renderRowMenu?: (row: T) => ReactNode;
}

/**
 * The two column builders a host supplies: the web grid draws them with MUI,
 * the native build with its own primitives. Keep the object stable (memoise
 * it): it is a dependency of the derived columns.
 */
export interface DataViewsColumnBuilders {
  /** The auto "⋮" actions column. */
  actionsColumn: <T extends Record<string, unknown>>(build: ActionsColumnBuild<T>) => DataViewColumn<T>;
  /** The DataView columns as grid columns, visibility applied, cells opening the row when `onRowClick` is set. */
  gridColumns: <T extends Record<string, unknown>>(
    columns: DataViewColumn<T>[],
    visibleColumns: string[],
    onRowClick: ((row: T) => void) | undefined,
  ) => GridColumn<T>[];
}

/**
 * The columns the user may show/hide: explicitly hideable (not `hideable:false`,
 * which marks structural columns like the image thumbnail or actions kebab) and
 * carrying a text header to label the checkbox.
 */
function computeHideableColumns<T extends Record<string, unknown>>(
  columns: DataViewColumn<T>[],
): HideableColumn[] {
  return columns
    .filter((col) => col.hideable !== false && typeof col.header === "string" && col.header !== "")
    .map((col) => ({ id: col.id, label: col.header as string }));
}

/** Options {@link appendActionsColumn} needs to build the auto kebab column. */
export type ActionsColumnOpts<T extends Record<string, unknown>> = {
  rowActions?: RowAction<T>[];
  rowActionsLeading?: (row: T) => ReactNode;
  renderRowMenu?: (row: T) => ReactNode;
  testIdPrefix: string;
  getRowId: (row: T) => string | number;
};

/**
 * Append the auto kebab actions column unless the page already defines one. The
 * column is added when there are `rowActions` OR a bespoke `renderRowMenu` (an
 * entity's self-contained menu that owns its own popups).
 */
function appendActionsColumn<T extends Record<string, unknown>>(
  columns: DataViewColumn<T>[],
  opts: ActionsColumnOpts<T>,
  builders: DataViewsColumnBuilders,
): DataViewColumn<T>[] {
  const { rowActions, rowActionsLeading, renderRowMenu, testIdPrefix, getRowId } = opts;
  if ((!rowActions && !renderRowMenu) || columns.some(isActionsColumn)) return columns;
  return [
    ...columns,
    builders.actionsColumn({
      rowActions: rowActions ?? [],
      leading: rowActionsLeading,
      testIdPrefix,
      getRowId,
      renderRowMenu,
    }),
  ];
}

/**
 * The declared columns plus the auto kebab column (unless the page defines its
 * own), and every column id — which is what seeds a pristine view state's
 * `visibleColumns`, so it is derived BEFORE the state exists.
 */
export function useColumnsWithActions<T extends Record<string, unknown>>(
  columns: DataViewColumn<T>[],
  opts: ActionsColumnOpts<T>,
  builders: DataViewsColumnBuilders,
): { columnsWithActions: DataViewColumn<T>[]; allColumnIds: string[] } {
  const { rowActions, rowActionsLeading, renderRowMenu, testIdPrefix, getRowId } = opts;
  const columnsWithActions = useMemo(
    () =>
      appendActionsColumn(
        columns,
        { rowActions, rowActionsLeading, renderRowMenu, testIdPrefix, getRowId },
        builders,
      ),
    [columns, builders, rowActions, rowActionsLeading, renderRowMenu, testIdPrefix, getRowId],
  );
  const allColumnIds = useMemo(() => columnsWithActions.map((col) => col.id), [columnsWithActions]);
  return { columnsWithActions, allColumnIds };
}

/**
 * Apply a stored column ORDER, tolerantly.
 *
 * A stored list goes stale in both directions and neither may lose a column: an
 * id the table no longer declares is dropped, and a column the table declares
 * but the list never mentioned (added since the view was saved) falls in AFTER
 * the ordered ones rather than vanishing. Absent order ⇒ declaration order.
 */
function applyOrder<T extends Record<string, unknown>>(
  columns: DataViewColumn<T>[],
  order: string[] | undefined,
): DataViewColumn<T>[] {
  if (!order || order.length === 0) return columns;
  const byId = new Map(columns.map((column) => [column.id, column]));
  const ordered = order.map((id) => byId.get(id)).filter((c): c is DataViewColumn<T> => Boolean(c));
  const seen = new Set(ordered.map((column) => column.id));
  return [...ordered, ...columns.filter((column) => !seen.has(column.id))];
}

/** What the grid actually renders: order + visibility applied, plus the menu's list. */
export function useRenderedColumns<T extends Record<string, unknown>>(
  columnsWithActions: DataViewColumn<T>[],
  visibleColumns: string[],
  onRowClick: ((row: T) => void) | undefined,
  order: string[] | undefined,
  builders: DataViewsColumnBuilders,
): { gridColumns: GridColumn<T>[]; hideableColumns: HideableColumn[] } {
  const gridColumns = useMemo(
    () => builders.gridColumns(applyOrder(columnsWithActions, order), visibleColumns, onRowClick),
    [builders, columnsWithActions, onRowClick, visibleColumns, order],
  );
  const hideableColumns = useMemo(() => computeHideableColumns(columnsWithActions), [columnsWithActions]);
  return { gridColumns, hideableColumns };
}
