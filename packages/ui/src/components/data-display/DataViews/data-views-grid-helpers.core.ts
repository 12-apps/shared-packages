import type { GridColumn } from "../DataGrid/DataGrid.types";
import type { SortFieldDefinition } from "../../layout/ContentToolbar/ContentToolbar.types";
import type { DropdownMenuItem } from "../../navigation/DropdownMenu/DropdownMenu.base";

import type { DataViewsGridCopy } from "./data-views-copy";
import type {
  DataViewColumn,
  DataViewState,
  FilterFieldConfig,
  RangeFieldConfig,
  RowAction,
} from "./data-views-types";

/*
 * The DataViews grid helpers that draw nothing: pure functions shared by the
 * web grid (data-views-grid-helpers.tsx re-exports them) and the native build.
 * No MUI, no DOM (ADR 0497: moved here, never copied).
 */

/** Is this the non-clickable actions column? */
export function isActionsColumn<T extends Record<string, unknown>>(col: GridColumn<T>): boolean {
  return col.type === "actions" || col.id === "actions";
}

/**
 * Sort options derived from the sortable columns when a page supplies none,
 * each offering the two orders in the host's words.
 */
export function defaultSortFields<T extends Record<string, unknown>>(
  columns: DataViewColumn<T>[],
  copy: Pick<DataViewsGridCopy, "sortAscending" | "sortDescending">,
): SortFieldDefinition[] {
  return columns
    .filter(
      (col) =>
        col.enableSort !== false &&
        col.type !== "actions" &&
        col.id !== "actions" &&
        typeof col.header === "string" &&
        col.header !== "",
    )
    .map((col) => ({
      value: col.id,
      label: col.header as string,
      orderOptions: [
        { value: "asc", label: copy.sortAscending },
        { value: "desc", label: copy.sortDescending },
      ],
    }));
}

/** Count active filters (search + selected pills + bounded ranges) for the badge. */
export function computeActiveFilterCount<T extends Record<string, unknown>>(
  state: DataViewState,
  fields: FilterFieldConfig<T>[],
  rangeFields: RangeFieldConfig<T>[],
): number {
  const ranges = state.ranges ?? {};
  const pillCount = fields.reduce((n, field) => n + ((state.pills[field.id]?.length ?? 0) > 0 ? 1 : 0), 0);
  const rangeCount = rangeFields.reduce((n, field) => {
    const range = ranges[field.id];
    return n + (range && (range.min != null || range.max != null) ? 1 : 0);
  }, 0);
  return (state.search.trim() ? 1 : 0) + pillCount + rangeCount;
}

/** The bulk menu's items: each bulk action, on the selected rows it applies to. */
export function bulkMenuItems<T extends Record<string, unknown>>(
  rowActions: RowAction<T>[],
  selectedRows: T[],
  clearSelection: () => void,
): DropdownMenuItem[] {
  return rowActions
    .filter((action) => action.bulk !== false)
    .map((action) => {
      // State-machine guards: the action runs only on the rows it applies to,
      // and disappears from the menu when none of the selection qualifies.
      const targets = action.isVisible ? selectedRows.filter(action.isVisible) : selectedRows;
      return { action, targets };
    })
    .filter(({ targets }) => targets.length > 0)
    .map(({ action, targets }) => ({
      id: action.id,
      label: action.label,
      color: action.color,
      onClick: () => {
        // Run the (possibly async) handler on the captured selection, then clear
        // it — but only once the work settles. On failure keep the selection so
        // the user can see which rows still need action and retry.
        const result = action.onSelect(targets);
        if (result instanceof Promise) {
          void result.then(
            () => clearSelection(),
            () => {
              /* keep the selection on failure so the user can retry */
            },
          );
        } else {
          clearSelection();
        }
      },
    }));
}

/**
 * The built-in row kebab's items for one row, from `rowActions` already
 * narrowed to the row ones (`row !== false`): an action hidden for this row
 * (`isVisible`) is left out, and each runs on that row alone. One mapping for
 * both renderers; an empty list draws no kebab.
 */
export function rowMenuItems<T extends Record<string, unknown>>(kebabActions: RowAction<T>[], row: T): DropdownMenuItem[] {
  return kebabActions
    .filter((action) => action.isVisible?.(row) ?? true)
    .map((action) => ({
      id: action.id,
      label: action.rowLabel ? action.rowLabel(row) : action.label,
      color: action.color,
      onClick: () => void action.onSelect([row]),
    }));
}

/** Toggle a single value in a pill's selected-list (returns the next list). */
export function togglePillValues(current: string[] | undefined, value: string, checked: boolean): string[] {
  const list = current ?? [];
  return checked ? [...list, value] : list.filter((v) => v !== value);
}
