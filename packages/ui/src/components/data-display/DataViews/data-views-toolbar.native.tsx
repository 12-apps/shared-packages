/**
 * The toolbar band on the native renderer (the web's is `data-views-toolbar.tsx`):
 * selection chrome, the result counter, Exibir, Exportar and the filter funnel,
 * on the native `ContentToolbar`. Pinning it is the screen's ScrollView's job
 * (`stickyToolbarProps`); `sticky` here only gives it the page's ground so rows
 * scrolling under it do not show through.
 */
import type * as React from "react";

import { useDataViewsCopy } from "./data-views-copy-context";
import { DataViewsDisplayPanel } from "./data-views-display-panel.native";
import type { DisplayPanelView } from "./data-views-display-panel.types";
import { DataViewsExportMenu } from "./data-views-export.native";
import type { DataViewExport } from "./data-views-export.core";
import { BulkActions } from "./data-views-grid-helpers.native";
import type { OverflowSplit } from "./data-views-overflow.native";
import type { RowAction } from "./data-views-types";
import type { DataViewsController } from "./use-data-views-state.core";
import type { InlineLevel } from "../../../platform/inline-level";
import type { SortFieldDefinition } from "../../layout/ContentToolbar/ContentToolbar.types";
import { ContentToolbar, FilterTrigger } from "../../layout/ContentToolbar/index.native";
import { Box } from "../../layout/Box/Box.native";
import { Text } from "../../typography/Text/Text.native";
import { useUiTheme } from "../../../provider/use-ui-theme.native";
import { useCompact } from "../../layout/useCompact/useCompact.native";
import { TOOLBAR_BAND_INSET } from "./data-views-toolbar-band";

/** The web's `GridToolbarProps`, with the native split's `measureProps` for the DOM-only `barRef`. */
export interface GridToolbarProps<T extends Record<string, unknown>> {
  testIdPrefix: string;
  selectedRows: T[];
  selectAll: () => void;
  clearSelection: () => void;
  rowActions?: RowAction<T>[];
  bulkActions?: (selectedRows: T[], clearSelection: () => void) => React.ReactNode;
  /** A control between the count and the actions menu — see `selectionExtra`. */
  selectionExtra?: React.ReactNode;
  /** Every row on the page is ticked: the select-all box reads checked, else partial. */
  allOnPageSelected?: boolean;
  sortFields: SortFieldDefinition[];
  activeSortField: string;
  activeSortOrder: "asc" | "desc";
  onChangeSort: (field: string, order: "asc" | "desc") => void;
  matchedCount: number;
  totalCount: number;
  toolbarRightSlot?: React.ReactNode;
  /** What Exportar names: the shown columns in the operator's order (`exportColumns`). */
  exportColumns: { id: string; label: string }[];
  onToggleColumn: (id: string, visible: boolean) => void;
  filterOpen: boolean;
  setFilterOpen: (open: boolean) => void;
  activeFilterCount: number;
  /** Hide the "Filtros" trigger (compact layout shows filters inline). */
  showFilterTrigger?: boolean;
  /** Search + filter controls, rendered ON the toolbar line. */
  filterControls?: React.ReactNode;
  /** The controller, so "Exibir" can drive sort, columns, order and format. */
  c: DataViewsController<T>;
  /** Per-sort-field value kind, so directions read in the column's own terms. */
  sortKinds?: Record<string, string>;
  /** The saved-view chrome bracketing the Exibir panel, when the host has views. */
  displayView?: DisplayPanelView;
  /** Injected export. Absent ⇒ no Exportar control. */
  exportConfig?: DataViewExport;
  /** Step 2 of the degradation ladder: Exibir/Exportar as icons only. */
  compactControls?: boolean;
  /** Step 5, the floor: the counter is dropped so the controls still fit one line. */
  counterHidden?: boolean;
  /** The band takes the page's ground; the ScrollView pins it (`stickyToolbarProps`). */
  sticky?: boolean;
  /**
   * The overflow ladder's measure (`useFilterOverflow`), spread on the controls
   * row INSIDE the band's padding: `onLayout` reports the border box, and the
   * web's `barRef` ResizeObserver reads the content box, so both measure the
   * unpadded row.
   */
  measureProps?: OverflowSplit<T>["measureProps"];
  /** The leading strip's measure, spread by `ContentToolbar` on that strip — see `OverflowSplit.stripMeasureProps`. */
  stripMeasureProps?: OverflowSplit<T>["stripMeasureProps"];
}

/** The result counter (`copy.display.counter`), then the rule dividing the reading of the list from the controls. */
function Counter({
  matched,
  total,
  testIdPrefix,
}: {
  matched: number;
  total: number;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <>
      <Text variant="caption" fade={false} noWrap testID={`${testIdPrefix}-counter`}>
        {copy.display.counter(matched, total)}
      </Text>
      <Box mx={0.5} height={20} bordered="left" borderColor="divider" />
    </>
  );
}

/** The right-aligned controls: the counter, the host's slot, Exibir, Exportar, the funnel. */
function ToolbarRightControls<T extends Record<string, unknown>>(props: GridToolbarProps<T>): React.JSX.Element {
  const { testIdPrefix, filterOpen, setFilterOpen } = props;
  return (
    <>
      {props.counterHidden ? null : (
        <Counter matched={props.matchedCount} total={props.totalCount} testIdPrefix={testIdPrefix} />
      )}
      {props.toolbarRightSlot}
      <DataViewsDisplayPanel
        c={props.c}
        testIdPrefix={testIdPrefix}
        sortKinds={props.sortKinds}
        view={props.displayView}
        compact={props.compactControls}
      />
      {props.exportConfig ? (
        <DataViewsExportMenu
          config={props.exportConfig}
          query={props.c.currentQuery}
          totalCount={props.totalCount}
          selectedIds={[...props.c.selectedIds]}
          columns={props.exportColumns}
          testIdPrefix={testIdPrefix}
          compact={props.compactControls}
        />
      ) : null}
      {props.showFilterTrigger === false ? null : (
        <FilterTrigger
          open={filterOpen}
          onOpenChange={setFilterOpen}
          activeCount={props.activeFilterCount}
          data-testid={`${testIdPrefix}-filters-toggle`}
        />
      )}
    </>
  );
}

/** The bordered toolbar band on the native renderer. */
export function GridToolbar<T extends Record<string, unknown>>(props: GridToolbarProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  const theme = useUiTheme();
  const { testIdPrefix, selectedRows } = props;
  // The web's band inset, from the same source (`data-views-toolbar-band`).
  const inset = useCompact(theme.breakpoints.md) ? TOOLBAR_BAND_INSET.compact : TOOLBAR_BAND_INSET.wide;
  return (
    // Top and bottom rules only, as on the web: one side per Box.
    <Box
      mx={-inset}
      bordered="top"
      borderColor="divider"
      bg={props.sticky ? "default" : "transparent"}
      testID={`${testIdPrefix}-toolbar`}
    >
      <Box bordered="bottom" borderColor="divider" py={1.25} px={inset}>
        <Box {...props.measureProps}>
          <ContentToolbar
            selectAllLabel={copy.selection.selectAll}
            selectAllText={copy.selection.selectAllOnPage}
            clearAllText={copy.filters.clearAll}
            hasSelection={selectedRows.length > 0}
            selectedCount={selectedRows.length}
            selectedCountLabel={copy.selection.selectedCount}
            selectAll={props.selectAll}
            clearSelection={props.clearSelection}
            selectAllTestId={`${testIdPrefix}-select-all`}
            clearAllTestId={`${testIdPrefix}-clear-all`}
            selectionExtra={props.selectionExtra}
            allSelected={props.allOnPageSelected}
            actions={
              <BulkActions
                rowActions={props.rowActions}
                bulkActions={props.bulkActions}
                selectedRows={selectedRows}
                clearSelection={props.clearSelection}
                testIdPrefix={testIdPrefix}
              />
            }
            leadingControls={props.filterControls}
            leadingMeasureProps={props.stripMeasureProps}
            // Selection takes the whole line: no search, filters, Exibir or Exportar once a row is ticked.
            exclusiveSelection
            rightControls={<ToolbarRightControls {...props} />}
          />
        </Box>
      </Box>
    </Box>
  );
}
(GridToolbar as InlineLevel).inlineLevel = false;
