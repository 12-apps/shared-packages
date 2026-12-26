/**
 * The toolbar band fed from the controller, on the native renderer (the web's
 * is `data-views-shell-toolbar.tsx`): pure forwarding, kept apart from the
 * shell for its size.
 */
import type * as React from "react";

import type { DisplayPanelView } from "./data-views-display-panel.types";
import { exportColumns, type DataViewExport } from "./data-views-export.core";
import type { OverflowSplit } from "./data-views-overflow.native";
import { GridToolbar } from "./data-views-toolbar.native";
import type { RowAction } from "./data-views-types";
import type { DataViewsController } from "./use-data-views-state.core";
import type { InlineLevel } from "../../../platform/inline-level";

/** What the shell hands the toolbar band (the web's, with `measureProps` for the DOM-only `barRef`). */
export interface ShellToolbarProps<T extends Record<string, unknown>> {
  /** The band takes the page's ground; the ScrollView pins it. */
  sticky?: boolean;
  c: DataViewsController<T>;
  rows: T[];
  testIdPrefix: string;
  sortKinds?: Record<string, string>;
  displayView?: DisplayPanelView;
  exportConfig?: DataViewExport;
  rowActions?: RowAction<T>[];
  bulkActions?: (selectedRows: T[], clearSelection: () => void) => React.ReactNode;
  /** Already resolved by the shell, which is the party that knows the page. */
  selectionExtra?: React.ReactNode;
  /** Every row on the page is ticked: the select-all box reads checked, else partial. */
  allOnPageSelected?: boolean;
  toolbarRightSlot?: React.ReactNode;
  /** Search + filters, rendered on the toolbar line (see `GridToolbar`). */
  filterControls?: React.ReactNode;
  showInline: boolean;
  /** Step 2 of the ladder: Exibir/Exportar as icons only. */
  compactControls?: boolean;
  /** Step 5, last resort: drop the counter so the row still fits one line. */
  counterHidden?: boolean;
  /** The overflow ladder's measure, for the band's unpadded controls row (see `GridToolbar`). */
  measureProps?: OverflowSplit<T>["measureProps"];
  /** The leading strip's measure — see `OverflowSplit.stripMeasureProps`. */
  stripMeasureProps?: OverflowSplit<T>["stripMeasureProps"];
  /** The counter text's measure — see `OverflowSplit.counterMeasureProps`. */
  counterMeasureProps?: OverflowSplit<T>["counterMeasureProps"];
}

/** The toolbar band, fed from the controller. */
export function ShellToolbar<T extends Record<string, unknown>>({
  c,
  rows,
  testIdPrefix,
  rowActions,
  bulkActions,
  selectionExtra,
  allOnPageSelected,
  toolbarRightSlot,
  showInline,
  compactControls,
  counterHidden,
  sortKinds,
  displayView,
  exportConfig,
  filterControls,
  sticky = false,
  measureProps,
  stripMeasureProps,
  counterMeasureProps,
}: ShellToolbarProps<T>): React.JSX.Element {
  return (
    <GridToolbar
      c={c}
      sortKinds={sortKinds}
      displayView={displayView}
      exportConfig={exportConfig}
      filterControls={filterControls}
      sticky={sticky}
      measureProps={measureProps}
      stripMeasureProps={stripMeasureProps}
      counterMeasureProps={counterMeasureProps}
      compactControls={compactControls}
      counterHidden={counterHidden}
      testIdPrefix={testIdPrefix}
      selectedRows={c.selectedRows}
      selectAll={c.selectAll}
      clearSelection={c.clearSelection}
      rowActions={rowActions}
      bulkActions={bulkActions}
      selectionExtra={selectionExtra}
      allOnPageSelected={allOnPageSelected}
      sortFields={c.resolvedSortFields}
      activeSortField={c.activeSortField}
      activeSortOrder={c.activeSortOrder}
      onChangeSort={(field, order) => c.patch({ sortBy: [{ id: field, dir: order }] })}
      matchedCount={c.matched.length}
      totalCount={c.serverMode ? c.serverTotalCount : rows.length}
      toolbarRightSlot={toolbarRightSlot}
      exportColumns={exportColumns(c.columnOrder, c.state.visibleColumns, c.gridColumns)}
      onToggleColumn={c.toggleColumn}
      filterOpen={c.filterOpen}
      setFilterOpen={c.setFilterOpen}
      activeFilterCount={c.activeFilterCount}
      showFilterTrigger={!showInline}
    />
  );
}
(ShellToolbar as InlineLevel).inlineLevel = false;
