"use client";

import type { Theme } from "@mui/material/styles/index.js";

import { useDataViewsCopy } from "./data-views-copy-context";
import type { GridColumn } from "../DataGrid/DataGrid.types";
import { Box } from "../../../mui/Box";
import { rem, sxRem } from "../../../tokens/relative";
import { Button } from "../../form/Button";
import { DropdownMenu, type DropdownMenuItem } from "../../navigation/DropdownMenu";

import { bulkMenuItems, isActionsColumn } from "./data-views-grid-helpers.core";

import type { DataViewColumn, RowAction } from "./data-views-types";

export {
  bulkMenuItems,
  computeActiveFilterCount,
  defaultSortFields,
  isActionsColumn,
  togglePillValues,
} from "./data-views-grid-helpers.core";

/**
 * Map the DataView columns to grid columns, applying visibility and — when a row
 * click handler is present — making each non-actions cell, padding included, open the row.
 */
export function buildGridColumns<T extends Record<string, unknown>>(
  columns: DataViewColumn<T>[],
  visibleColumns: string[],
  onRowClick: ((row: T) => void) | undefined,
): GridColumn<T>[] {
  return columns.map((col) => {
    const hidden = col.hideable !== false && !visibleColumns.includes(col.id);
    if (!onRowClick || isActionsColumn(col)) return { ...col, hidden };
    return {
      ...col,
      hidden,
      // On the cell, not a wrapper inside it: its padding opens the row too.
      onCellClick: onRowClick,
      cell: (ctx) => {
        const content = col.cell ? col.cell(ctx) : ctx.value == null ? "" : String(ctx.value);
        return (
          <Box sx={{ width: "100%", height: "100%", display: "flex", alignItems: "center" }}>
            {content}
          </Box>
        );
      },
    };
  });
}

interface ActionsColumnConfig<T extends Record<string, unknown>> {
  /** Whose type scale the column's width is drawn at. */
  theme: Theme;
  /** Actions that build the auto "⋮" kebab. Ignored when `renderRowMenu` is set. */
  rowActions: RowAction<T>[];
  /** Optional leading slot (e.g. a favourite star) rendered before the kebab. */
  leading?: (row: T) => React.ReactNode;
  testIdPrefix: string;
  getRowId: (row: T) => string | number;
  /**
   * Escape hatch: render a bespoke per-row menu (e.g. an entity's self-contained
   * 3-dots menu that owns its own popups) INSTEAD of the auto kebab built from
   * `rowActions`. This is how the table row and the card share ONE menu component.
   * `rowActions`/`bulkActions` still drive the multi-row bulk menu, which a
   * single-row menu intentionally does not replace.
   */
  renderRowMenu?: (row: T) => React.ReactNode;
}

/**
 * The auto "⋮" kebab actions column built from the reusable `rowActions` — the
 * SAME definitions that feed the bulk menu, so the two never drift. Each item
 * acts on just this row; `rowLabel` provides a per-row label when set. An
 * optional `leading` slot (e.g. a favourite star) renders before the kebab.
 * When `renderRowMenu` is supplied, the cell renders that bespoke menu instead.
 */
export function buildRowActionsColumn<T extends Record<string, unknown>>(
  config: ActionsColumnConfig<T>,
): DataViewColumn<T> {
  const { theme, rowActions, leading, testIdPrefix, getRowId, renderRowMenu } = config;
  const kebabActions = rowActions.filter((action) => action.row !== false);
  return {
    id: "actions",
    header: "",
    type: "actions",
    enableSort: false,
    hideable: false,
    // Narrow: the column only holds the "⋮" kebab (plus an optional leading icon),
    // so it needs room for just one or two icons — 72 or 44 design px.
    width: rem(theme, leading ? 72 : 44),
    cell: ({ row }) => (
      <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: sxRem(2), justifyContent: "flex-end" }}>
        {leading?.(row)}
        {renderRowMenu
          ? renderRowMenu(row)
          : renderAutoKebab(kebabActions, row, testIdPrefix, getRowId)}
      </Box>
    ),
  };
}

/** The built-in kebab menu for one row, derived from `rowActions`. */
function renderAutoKebab<T extends Record<string, unknown>>(
  kebabActions: RowAction<T>[],
  row: T,
  testIdPrefix: string,
  getRowId: (row: T) => string | number,
): React.ReactNode {
  const copy = useDataViewsCopy();
  const items: DropdownMenuItem[] = kebabActions
    .filter((action) => action.isVisible?.(row) ?? true)
    .map((action) => ({
      id: action.id,
      label: action.rowLabel ? action.rowLabel(row) : action.label,
      color: action.color,
      onClick: () => void action.onSelect([row]),
    }));
  if (items.length === 0) return null;
  return (
    <DropdownMenu
      size="sm"
      items={items}
      trigger={
        <Button variant="text" size="sm" dataTestId={`${testIdPrefix}-actions-${getRowId(row)}`} aria-label={copy.grid.rowActions}>
          ⋮
        </Button>
      }
    />
  );
}

interface RenderBulkArgs<T extends Record<string, unknown>> {
  rowActions: RowAction<T>[] | undefined;
  bulkActions: ((selectedRows: T[], clearSelection: () => void) => React.ReactNode) | undefined;
  selectedRows: T[];
  clearSelection: () => void;
  testIdPrefix: string;
}

/**
 * The selection bulk control shown in the toolbar. Prefers the reusable
 * `rowActions` (an "Ações" dropdown mirroring the row kebab); falls back to the
 * low-level `bulkActions` render prop. Renders nothing with no selection.
 */
export function renderBulkActions<T extends Record<string, unknown>>({
  rowActions,
  bulkActions,
  selectedRows,
  clearSelection,
  testIdPrefix,
}: RenderBulkArgs<T>): React.ReactNode {
  const copy = useDataViewsCopy();
  if (selectedRows.length === 0) return undefined;
  if (rowActions) {
    const items = bulkMenuItems(rowActions, selectedRows, clearSelection);
    if (items.length === 0) return undefined;
    return (
      <DropdownMenu
        size="sm"
        items={items}
        trigger={
          <Button variant="outline" size="sm" dataTestId={`${testIdPrefix}-bulk-actions`}>
            {copy.grid.bulkActions(selectedRows.length)}
          </Button>
        }
      />
    );
  }
  return bulkActions ? bulkActions(selectedRows, clearSelection) : undefined;
}

/**
 * The card grid's `grid-template-columns`, as an sx fragment.
 *
 * One rule at every width: each card asks for `targetWidth` and `auto-fill`
 * decides how many fit. Density moves the target, so it changes the count at
 * every size — which the previous column-count cap could not do, because its
 * track floor bottomed out at a constant shared by all three densities.
 *
 * Below `sm` this is a single column, and no target changes that. That is why
 * the density control hides itself there rather than offering three settings
 * that all draw the same thing. Its minimum is 0, not the content's: a bare
 * `1fr` grew to the longest unbroken title, so the title never reached its own
 * ellipsis and the column ran past the screen.
 */
export function cardGridTracks(targetWidth: number) {
  return {
    gridTemplateColumns: (theme: Theme) => ({
      xs: "minmax(0, 1fr)",
      sm: `repeat(auto-fill, minmax(${rem(theme, targetWidth)}, 1fr))`,
    }),
  };
}
