/**
 * The DataViews grid helpers on the native renderer: the clickable-cell grid
 * columns, the auto "⋮" row kebab, the bulk "Ações" control and the card
 * grid's column count. What they derive is the web's
 * (`data-views-grid-helpers.core.ts`); only the drawing is native.
 */
import type React from 'react';

import type { InlineLevel } from '../../../platform/inline-level';

import { Button } from '../../form/Button/index.native';
import { Box } from '../../layout/Box/Box.native';
import { DropdownMenu } from '../../navigation/DropdownMenu/DropdownMenu.native';
import type { DropdownMenuItem } from '../../navigation/DropdownMenu/DropdownMenu.types.native';
import type { GridColumn } from '../DataGrid/DataGrid.types';
import { BREAKPOINTS } from '../../../tokens/breakpoints';

import type { ActionsColumnBuild } from './data-views-columns.core';
import { useDataViewsCopy } from './data-views-copy-context';
import { bulkMenuItems, isActionsColumn } from './data-views-grid-helpers.core';
import type { DataViewColumn, RowAction } from './data-views-types';

export {
  bulkMenuItems,
  computeActiveFilterCount,
  defaultSortFields,
  isActionsColumn,
  togglePillValues,
} from './data-views-grid-helpers.core';

/**
 * The DataView columns as grid columns, visibility applied. With a row handler,
 * every cell but the actions one opens the row, its padding included, as on
 * the web: the handler is the cell's, not a wrapper's.
 */
export function buildGridColumns<T extends Record<string, unknown>>(
  columns: DataViewColumn<T>[],
  visibleColumns: string[],
  onRowClick: ((row: T) => void) | undefined,
): GridColumn<T>[] {
  return columns.map((col) => {
    const hidden = col.hideable !== false && !visibleColumns.includes(col.id);
    if (!onRowClick || isActionsColumn(col)) return { ...col, hidden };
    return { ...col, hidden, onCellClick: onRowClick };
  });
}

/** The actions column's width in design px: room for the kebab, or the kebab and a leading icon. */
export const ACTIONS_COLUMN_WIDTH = { kebab: 44, withLeading: 72 } as const;

/**
 * The auto "⋮" kebab actions column, built from the same `rowActions` that
 * feed the bulk menu, so the two never drift. `renderRowMenu` draws a bespoke
 * per-row menu instead; `leading` renders before the kebab. The width is a
 * number, design px the native grid scales with the theme.
 */
export function buildRowActionsColumn<T extends Record<string, unknown>>(
  build: ActionsColumnBuild<T>,
): DataViewColumn<T> {
  const { rowActions, leading, testIdPrefix, getRowId, renderRowMenu } = build;
  const kebabActions = rowActions.filter((action) => action.row !== false);
  return {
    id: 'actions',
    header: '',
    type: 'actions',
    enableSort: false,
    hideable: false,
    width: leading ? ACTIONS_COLUMN_WIDTH.withLeading : ACTIONS_COLUMN_WIDTH.kebab,
    cell: ({ row }) => (
      <Box direction="row" align="center" justify="end" gap={0.25}>
        {leading?.(row)}
        {renderRowMenu ? (
          renderRowMenu(row)
        ) : (
          <RowKebab actions={kebabActions} row={row} testID={`${testIdPrefix}-actions-${getRowId(row)}`} />
        )}
      </Box>
    ),
  };
}

/** The built-in kebab for one row; nothing when no action is visible for it. */
function RowKebab<T extends Record<string, unknown>>({
  actions,
  row,
  testID,
}: {
  actions: RowAction<T>[];
  row: T;
  testID: string;
}): React.JSX.Element | null {
  const copy = useDataViewsCopy();
  const items: DropdownMenuItem[] = actions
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
        <Button variant="text" size="sm" dataTestId={testID} aria-label={copy.grid.rowActions}>
          ⋮
        </Button>
      }
    />
  );
}

interface BulkActionsProps<T extends Record<string, unknown>> {
  rowActions: RowAction<T>[] | undefined;
  bulkActions: ((selectedRows: T[], clearSelection: () => void) => React.ReactNode) | undefined;
  selectedRows: T[];
  clearSelection: () => void;
  testIdPrefix: string;
}

/**
 * The selection's bulk control in the toolbar: an "Ações" menu from the
 * reusable `rowActions`, else the host's `bulkActions` render; nothing with no
 * selection. A component on native, where the web calls it as a function.
 */
export function BulkActions<T extends Record<string, unknown>>({
  rowActions,
  bulkActions,
  selectedRows,
  clearSelection,
  testIdPrefix,
}: BulkActionsProps<T>): React.JSX.Element | null {
  const copy = useDataViewsCopy();
  if (selectedRows.length === 0) return null;
  if (rowActions) {
    const items = bulkMenuItems(rowActions, selectedRows, clearSelection);
    if (items.length === 0) return null;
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
  return bulkActions ? <>{bulkActions(selectedRows, clearSelection)}</> : null;
}

/**
 * How many card columns fit, the web's `repeat(auto-fill, minmax(target, 1fr))`
 * as a number: one below `sm` whatever the target, else as many `target`-wide
 * tracks and their gaps as the width holds, never fewer than one. All three in
 * the same unit (dp).
 */
export function cardGridColumns(containerWidth: number, targetWidth: number, gap: number): number {
  if (containerWidth < BREAKPOINTS.sm || targetWidth <= 0) return 1;
  return Math.max(1, Math.floor((containerWidth + gap) / (targetWidth + gap)));
}
(BulkActions as InlineLevel).inlineLevel = true;
