"use client";

import { useRef } from "react";

import { TableFilter } from "../../layout/TableFilter";
import { Stack } from "../../../mui/Stack";

import {
  DataViewsLayoutProvider,
  useDataViewsLayout,
  type DataViewsLayout,
} from "./data-views-layout-context";
import { FilterDialog, GridFilterPanel } from "./data-views-filter-panel";
import { GridMain } from "./data-views-grid-bodies";
import type { ListGroupConfig } from "./list-card-rails";
import { InlineFilterControls } from "./data-views-inline-bar";
import { toOverflowFields, useFilterOverflow, type OverflowSplit } from "./data-views-overflow";
import { GridHeaderRow } from "./data-views-header-row";
import { allOnPageSelected, resolveSelectionExtra, type SelectionExtraRender } from "./data-views-selection-extra";
import { ShellToolbar } from "./data-views-shell-toolbar";
import type { DisplayPanelView } from "./data-views-display-panel";
import type { DataViewExport } from "./data-views-export";
import { useDataViewsCopy } from "./data-views-copy-context";
import { ShellEmpty } from "./data-views-empty";
import { DataViewsPagination } from "./data-views-pagination";
import type { BoardConfig } from "./DataViewsBoard";
import { type ScopeConfig } from "./data-views-scopes";
import { ScopeTabsSlot } from "./data-views-scope-tabs";
import { SHELL_PROPS, useStickyBarTop } from "./data-views-sticky-head";
import {
  buildFilterSurfaceProps,
  isInlineBarVisible,
  useLayoutStateSync,
  useOpenControls,
  type FilterSurfaceProps,
  type GridShellFiltersArgs,
} from "./data-views-grid-shell.core";
import type {
  DataViewCardSelection,
  FilterFieldConfig,
  QuickFilterConfig,
  RangeFieldConfig,
  RowAction,
} from "./data-views-types";
import type { DataViewRowDetail } from "./data-views-row-detail";
import type { DataViewsController } from "./use-data-views-state";

/* ── Layout ⇄ view-state mirror ──────────────────────────────────────────── */

/** Reads the layout inside the provider and mirrors it — see `useLayoutStateSync`. */
function LayoutStateSync<T extends Record<string, unknown>>({
  c,
}: {
  c: DataViewsController<T>;
}): null {
  useLayoutStateSync(c, useDataViewsLayout().layout);
  return null;
}

/* ── Shell (composes toolbar + body + panel) ─────────────────────────────── */

/**
 * Derives the responsive filter state (which surface to show at this width) and
 * the filter-mutation handlers from the controller — pulled out of `GridShell`
 * so the component body stays under the size/complexity budget. The neutral
 * half lives in `data-views-grid-shell.core`; the measurement is this renderer's.
 */
function useGridShellFilters<T extends Record<string, unknown>>(
  args: GridShellFiltersArgs<T>,
): {
  showInline: boolean;
  useModal: boolean;
  inlineVisible: boolean;
  filterProps: FilterSurfaceProps<T>;
  split: OverflowSplit<T>;
  /** The counter is off: the host turned it off, or the ladder shed it. */
  counterHidden: boolean;
  onControlOpenChange: (open: boolean) => void;
} {
  const { c, inlineFilters, fields, rangeFields, hasExport, quickFilters, showCounter } = args;
  const { frozen, onControlOpenChange } = useOpenControls();
  // ONE measurement for the whole shell: the filter row decides which controls
  // it can keep, and the TOOLBAR needs the same answer to drop its labels.
  // Measuring twice would let the two disagree at the crossover width.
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
  // THE BAR RENDERS AT EVERY WIDTH. It used to be swapped for a full-screen
  // filter MODAL below `lg`, which was the responsive strategy before the
  // measured ladder existed — and the two now do the same job, badly together:
  // the modal took the bar away at 1199px, and with it the very degradation
  // (labels off, search collapsed, filters into "Mais") that exists to make a
  // narrow bar work. So a 900px window got no bar and no ladder, and the
  // operator lost the search entirely rather than gaining a compact one.
  //
  // The ladder is measured, so it already covers every width the modal did.
  const showInline = inlineFilters;
  const useModal = false;
  return {
    showInline,
    useModal,
    inlineVisible: isInlineBarVisible(args),
    filterProps: buildFilterSurfaceProps(args),
    split,
    counterHidden: !showCounter || (showInline && split.counterHidden),
    onControlOpenChange,
  };
}

interface GridShellProps<T extends Record<string, unknown>> {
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
  bulkActions?: (selectedRows: T[], clearSelection: () => void) => React.ReactNode;
  /** A widening control beside the selection count — see `resolveSelectionExtra`. */
  selectionExtra?: SelectionExtraRender<T>;
  /** Opt-in "Grade" (cards) layout: renders each row as an entity-supplied card.
   *  Omit ⇒ table only (no layout toggle). */
  renderCard?: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  /**
   * Opt-in "Quadro" (board) layout. Needs `renderCard` too — the board reuses
   * the entity's card, so a board config without one simply offers no board
   * rather than failing: that is a config gap, not a runtime error.
   */
  board?: BoardConfig<T>;
  /** Opt-in "Lista" layout: one full-width, entity-rendered row per record. */
  renderListRow?: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  /** The Lista's shared columns, so its rows line up by construction. */
  listGroup?: ListGroupConfig<T>;
  /** Opt-in expandable rows, drawn by the table layout only. */
  rowDetail?: DataViewRowDetail<T>;
  /** Row selection, on by default. False ⇒ no checkboxes in any layout, no select-all. */
  selectable?: boolean;
  /** The page-level partition rendered as tabs under the toolbar. */
  scopes?: ScopeConfig[];
  /**
   * The row field the scopes partition by. Compared against the board's
   * `groupBy` so the two are not shown as the same partition twice.
   */
  scopeFieldId?: string;
  /** Per-sort-field value kind, so directions read in the column's own terms. */
  sortKinds?: Record<string, string>;
  /** The saved-view chrome bracketing the Exibir panel. */
  displayView?: DisplayPanelView;
  /** Injected export — the host re-queries; the grid never fetches. */
  exportConfig?: DataViewExport;
  /** Page title in the grid's own header row, above the scopes + toolbar. */
  title?: string;
  /** Primary page actions rendered at the header row's right. */
  headerActions?: React.ReactNode;
  /** Which layout to show first when the user has expressed no preference (default "table"). */
  defaultLayout?: DataViewsLayout;
  /** Pin to `defaultLayout`, ignoring the remembered preference (stories/docs). */
  ignoreStoredLayout?: boolean;
  /**
   * Opt into the responsive inline filter UX: a collapsible filter row below the
   * toolbar on wide screens and a modal on narrow ones. When false (default),
   * keep the classic slide-in filter panel opened by the "Filtros" button.
   */
  inlineFilters?: boolean;
  /**
   * Keep the inline search box on screen even with no filter fields and no
   * active search. Without it a grid whose only filter IS the search (`fields`
   * empty) can never OFFER one: the row renders only once a search exists, so
   * the operator would have to hand-edit the URL to start one. Default false —
   * every grid that ships filter fields already shows the row.
   */
  alwaysShowSearch?: boolean;
  /** Draw no search box — see `DataViewsGrid`. */
  hideSearch?: boolean;
  /** One-click toggle chips at the head of the bar — see `QuickFilterConfig`. */
  quickFilters?: QuickFilterConfig[];
  /** Pin the toolbar and the table header while the page scrolls. */
  stickyToolbar?: boolean;
  /** Hide the "N de N" counter — see `DataViewsGrid`. */
  showCounter?: boolean;
  /** Screen-reader text for the pinned row (the pin itself is applied in `c.matched`). */
  pinnedRowLabel?: string;
}

/** The scrollable content region: scope tabs, toolbar, filter bar, body, pager. */
function ShellStack<T extends Record<string, unknown>>({
  props,
  filters,
}: {
  props: GridShellProps<T>;
  filters: ReturnType<typeof useGridShellFilters<T>>;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  const { c, testIdPrefix, dataTestId, scopes = [], emptyState, inlineFilters = false } = props;
  const { showInline, useModal, inlineVisible, filterProps, split, onControlOpenChange } = filters;
  const shellRef = useRef<HTMLDivElement>(null);
  useStickyBarTop(shellRef, props.stickyToolbar === true);
  const body = <ShellEmpty c={c} emptyState={emptyState} testIdPrefix={testIdPrefix} />;
  return (
    <TableFilter
      copy={copy.tableFilter} open={c.filterOpen} onOpenChange={c.setFilterOpen}
      hasActiveFilters={c.activeFilterCount > 0}
    >
      <Stack ref={shellRef} spacing={0} data-testid={dataTestId ? `${dataTestId}-container` : undefined} {...(props.stickyToolbar ? SHELL_PROPS : {})}>
        <GridHeaderRow title={props.title} headerActions={props.headerActions} testIdPrefix={testIdPrefix} />
        <ShellToolbar
          c={c}
          rows={props.rows}
          sortKinds={props.sortKinds}
          displayView={props.displayView}
          exportConfig={props.exportConfig}
          filterControls={
            inlineVisible ? (
              <InlineFilterControls
                {...filterProps} split={split} activeFilterCount={c.activeFilterCount}
                onControlOpenChange={onControlOpenChange}
              />
            ) : undefined
          }
          barRef={split.barRef}
          testIdPrefix={testIdPrefix}
          rowActions={props.rowActions}
          bulkActions={props.bulkActions}
          selectionExtra={resolveSelectionExtra(props)}
          allOnPageSelected={allOnPageSelected(c, props.getRowId)}
          toolbarRightSlot={props.toolbarRightSlot}
          compactControls={showInline && split.compactControls}
          counterHidden={filters.counterHidden}
          showInline={showInline}
          sticky={props.stickyToolbar === true}
        />
        <ScopeTabsSlot
          scopes={scopes} scopeFieldId={props.scopeFieldId} board={props.board}
          value={c.scopeTab} onChange={c.setScope} counts={c.scopeCounts}
          testIdPrefix={testIdPrefix}
        />
        <TableFilter.Layout>
          <TableFilter.Main>
            <GridMain
              c={c}
              getRowId={props.getRowId}
              renderCard={props.renderCard}
              renderListRow={props.renderListRow}
              listGroup={props.listGroup}
              board={props.board}
              rowDetail={props.rowDetail} selectable={props.selectable !== false}
              pinnedRowLabel={props.pinnedRowLabel}
              dataTestId={dataTestId}
              testIdPrefix={testIdPrefix}
              emptyState={body}
              stickyHead={props.stickyToolbar === true}
            />
            <DataViewsPagination c={c} testIdPrefix={testIdPrefix} />
          </TableFilter.Main>
          {inlineFilters ? null : <GridFilterPanel {...filterProps} />}
        </TableFilter.Layout>
        {useModal && <FilterDialog open={c.filterOpen} onClose={() => c.setFilterOpen(false)} {...filterProps} />}
      </Stack>
    </TableFilter>
  );
}

export function GridShell<T extends Record<string, unknown>>(props: GridShellProps<T>): React.JSX.Element {
  const {
    c,
    fields,
    rangeFields,
    testIdPrefix,
    renderCard,
    renderListRow,
    board,
    defaultLayout,
    ignoreStoredLayout,
    inlineFilters = false,
    alwaysShowSearch = false,
    hideSearch = false,
  } = props;
  const filters = useGridShellFilters({
    c,
    inlineFilters,
    fields,
    rangeFields,
    testIdPrefix,
    alwaysShowSearch,
    hideSearch,
    hasExport: props.exportConfig !== undefined,
    quickFilters: props.quickFilters ?? [],
    showCounter: props.showCounter !== false,
  });
  return (
    <DataViewsLayoutProvider
      canUseCards={Boolean(renderCard)}
      canUseList={Boolean(renderListRow)}
      // The board reuses the entity's card, so it needs BOTH — a `board` with no
      // `renderCard` offers no board rather than throwing.
      canUseBoard={Boolean(board && renderCard)}
      defaultLayout={defaultLayout}
      ignoreStoredLayout={ignoreStoredLayout}
      viewLayout={c.state.layout}
    >
    <LayoutStateSync c={c} />
    <ShellStack props={props} filters={filters} />
    </DataViewsLayoutProvider>
  );
}
