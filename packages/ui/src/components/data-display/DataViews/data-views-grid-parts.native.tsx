import { TableFilter } from "../../layout/TableFilter/index.native";
import { Stack } from "../../layout/Stack/index.native";

import type { BoardConfig } from "./data-views-board.core";
import { useDataViewsCopy } from "./data-views-copy-context";
import type { DisplayPanelView } from "./data-views-display-panel.types";
import { ShellEmpty } from "./data-views-empty.native";
import type { DataViewExport } from "./data-views-export.core";
import { GridFilterPanel } from "./data-views-filter-panel.native";
import { GridMain } from "./data-views-grid-bodies.native";
import {
  buildFilterSurfaceProps,
  isInlineBarVisible,
  useLayoutStateSync,
  useOpenControls,
  type FilterSurfaceProps,
  type GridShellFiltersArgs,
} from "./data-views-grid-shell.core";
import { GridHeaderRow } from "./data-views-header-row.native";
import { InlineFilterControls } from "./data-views-inline-bar.native";
import {
  DataViewsLayoutProvider,
  useDataViewsLayout,
} from "./data-views-layout-context.native";
import {
  toOverflowFields,
  useFilterOverflow,
  type OverflowSplit,
} from "./data-views-overflow.native";
import { DataViewsPagination } from "./data-views-pagination.native";
import type { DataViewRowDetail } from "./data-views-row-detail";
import { ScopeTabsSlot } from "./data-views-scope-tabs.native";
import type { ScopeConfig } from "./data-views-scopes.core";
import {
  allOnPageSelected,
  resolveSelectionExtra,
  type SelectionExtraRender,
} from "./data-views-selection-extra";
import { ShellToolbar } from "./data-views-shell-toolbar.native";
import type {
  DataViewCardSelection,
  DataViewsLayout,
  FilterFieldConfig,
  QuickFilterConfig,
  RangeFieldConfig,
  RowAction,
} from "./data-views-types";
import type { ListGroupConfig } from "./list-card-rails.core";
import type { DataViewsController } from "./use-data-views-state.core";

/** Reads the layout inside the provider and mirrors it — see `useLayoutStateSync`. */
function LayoutStateSync<T extends Record<string, unknown>>({
  c,
}: {
  c: DataViewsController<T>;
}): null {
  useLayoutStateSync(c, useDataViewsLayout().layout);
  return null;
}

interface GridShellFilters<T extends Record<string, unknown>> {
  inlineVisible: boolean;
  filterProps: FilterSurfaceProps<T>;
  split: OverflowSplit<T>;
  counterHidden: boolean;
  onControlOpenChange: (open: boolean) => void;
}

/**
 * The filter state and handlers: the neutral half is the shared
 * `data-views-grid-shell.core`; the measurement is this renderer's.
 */
function useGridShellFilters<T extends Record<string, unknown>>(
  args: GridShellFiltersArgs<T>,
): GridShellFilters<T> {
  const {
    c,
    inlineFilters,
    fields,
    rangeFields,
    hasExport,
    quickFilters,
    showCounter,
  } = args;
  const { frozen, onControlOpenChange } = useOpenControls();
  const split = useFilterOverflow(
    toOverflowFields(fields, rangeFields, quickFilters),
    c.state.pills,
    c.ranges,
    frozen,
    hasExport,
    showCounter,
    // The bar draws "Limpar" on the active count, which counts the keyword.
    c.state.search.trim() !== "",
  );
  return {
    inlineVisible: isInlineBarVisible(args),
    filterProps: buildFilterSurfaceProps(args),
    split,
    counterHidden: !showCounter || (inlineFilters && split.counterHidden),
    onControlOpenChange,
  };
}

export interface GridShellProps<T extends Record<string, unknown>> {
  c: DataViewsController<T>;
  rows: T[];
  fields: FilterFieldConfig<T>[];
  rangeFields: RangeFieldConfig<T>[];
  getRowId: (row: T) => string | number;
  testIdPrefix: string;
  dataTestId?: string;
  emptyState?: React.ReactNode;
  toolbarRightSlot?: React.ReactNode;
  rowActions?: RowAction<T>[];
  bulkActions?: (
    selectedRows: T[],
    clearSelection: () => void,
  ) => React.ReactNode;
  selectionExtra?: SelectionExtraRender<T>;
  renderCard?: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  board?: BoardConfig<T>;
  renderListRow?: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  listGroup?: ListGroupConfig<T>;
  rowDetail?: DataViewRowDetail<T>;
  selectable?: boolean;
  scopes?: ScopeConfig[];
  scopeFieldId?: string;
  sortKinds?: Record<string, string>;
  displayView?: DisplayPanelView;
  exportConfig?: DataViewExport;
  title?: string;
  headerActions?: React.ReactNode;
  defaultLayout?: DataViewsLayout;
  ignoreStoredLayout?: boolean;
  inlineFilters?: boolean;
  alwaysShowSearch?: boolean;
  hideSearch?: boolean;
  quickFilters?: QuickFilterConfig[];
  stickyToolbar?: boolean;
  showCounter?: boolean;
  pinnedRowLabel?: string;
}

/** The toolbar band the overflow ladder measures, with the inline filter bar when it shows. */
function ShellToolbarBand<T extends Record<string, unknown>>({
  props,
  filters,
}: {
  props: GridShellProps<T>;
  filters: GridShellFilters<T>;
}): React.JSX.Element {
  const { c, testIdPrefix, inlineFilters = false } = props;
  const { inlineVisible, filterProps, split, onControlOpenChange } = filters;
  return (
    // The ladder measures the band's controls row, as the web measures its bar through `barRef`.
    <ShellToolbar
      measureProps={split.measureProps}
      stripMeasureProps={split.stripMeasureProps}
      // Only a counter the ladder can hide is measured (FUT-9078).
      counterMeasureProps={inlineFilters && props.showCounter !== false ? split.counterMeasureProps : undefined}
      c={c}
      rows={props.rows}
      sortKinds={props.sortKinds}
      displayView={props.displayView}
      exportConfig={props.exportConfig}
      filterControls={
        inlineVisible ? (
          <InlineFilterControls
            {...filterProps}
            split={split}
            activeFilterCount={c.activeFilterCount}
            onControlOpenChange={onControlOpenChange}
          />
        ) : undefined
      }
      testIdPrefix={testIdPrefix}
      rowActions={props.rowActions}
      bulkActions={props.bulkActions}
      selectionExtra={resolveSelectionExtra(props)}
      allOnPageSelected={allOnPageSelected(c, props.getRowId)}
      toolbarRightSlot={props.toolbarRightSlot}
      compactControls={inlineFilters && split.compactControls}
      counterHidden={filters.counterHidden}
      showInline={inlineFilters}
      sticky={props.stickyToolbar === true}
    />
  );
}

/** The body and its pager, beside the filter panel when the bar is not inline. */
function ShellBody<T extends Record<string, unknown>>({
  props,
  filters,
}: {
  props: GridShellProps<T>;
  filters: GridShellFilters<T>;
}): React.JSX.Element {
  const {
    c,
    testIdPrefix,
    dataTestId,
    emptyState,
    inlineFilters = false,
  } = props;
  return (
    <TableFilter.Layout>
      <TableFilter.Main>
        <GridMain
          c={c}
          getRowId={props.getRowId}
          renderCard={props.renderCard}
          renderListRow={props.renderListRow}
          listGroup={props.listGroup}
          board={props.board}
          rowDetail={props.rowDetail}
          selectable={props.selectable !== false}
          pinnedRowLabel={props.pinnedRowLabel}
          testID={dataTestId}
          testIdPrefix={testIdPrefix}
          emptyState={
            <ShellEmpty
              c={c}
              emptyState={emptyState}
              testIdPrefix={testIdPrefix}
            />
          }
          stickyHead={props.stickyToolbar === true}
        />
        <DataViewsPagination c={c} testIdPrefix={testIdPrefix} />
      </TableFilter.Main>
      {inlineFilters ? null : <GridFilterPanel {...filters.filterProps} />}
    </TableFilter.Layout>
  );
}

/** Header row, toolbar, scope tabs, then the body and pager beside the filter panel. */
function ShellStack<T extends Record<string, unknown>>({
  props,
  filters,
}: {
  props: GridShellProps<T>;
  filters: GridShellFilters<T>;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  const { c, testIdPrefix, dataTestId, scopes = [] } = props;
  return (
    <TableFilter
      copy={copy.tableFilter}
      open={c.filterOpen}
      onOpenChange={c.setFilterOpen}
      hasActiveFilters={c.activeFilterCount > 0}
    >
      <Stack testID={dataTestId ? `${dataTestId}-container` : undefined}>
        <GridHeaderRow
          title={props.title}
          headerActions={props.headerActions}
          testIdPrefix={testIdPrefix}
        />
        <ShellToolbarBand props={props} filters={filters} />
        <ScopeTabsSlot
          scopes={scopes}
          scopeFieldId={props.scopeFieldId}
          board={props.board}
          value={c.scopeTab}
          onChange={c.setScope}
          counts={c.scopeCounts}
          testIdPrefix={testIdPrefix}
        />
        <ShellBody props={props} filters={filters} />
      </Stack>
    </TableFilter>
  );
}

/** The native grid's render: the layout state round the shell, as the web's `GridShell`. */
export function GridShell<T extends Record<string, unknown>>(
  props: GridShellProps<T>,
): React.JSX.Element {
  const { c, renderCard, renderListRow, board, inlineFilters = false } = props;
  const filters = useGridShellFilters({
    c,
    inlineFilters,
    fields: props.fields,
    rangeFields: props.rangeFields,
    testIdPrefix: props.testIdPrefix,
    alwaysShowSearch: props.alwaysShowSearch === true,
    hideSearch: props.hideSearch === true,
    hasExport: props.exportConfig !== undefined,
    quickFilters: props.quickFilters ?? [],
    showCounter: props.showCounter !== false,
  });
  return (
    <DataViewsLayoutProvider
      canUseCards={Boolean(renderCard)}
      canUseList={Boolean(renderListRow)}
      // The board reuses the entity's card, so it needs both.
      canUseBoard={Boolean(board && renderCard)}
      defaultLayout={props.defaultLayout}
      ignoreStoredLayout={props.ignoreStoredLayout}
      viewLayout={c.state.layout}
    >
      <LayoutStateSync c={c} />
      <ShellStack props={props} filters={filters} />
    </DataViewsLayoutProvider>
  );
}
