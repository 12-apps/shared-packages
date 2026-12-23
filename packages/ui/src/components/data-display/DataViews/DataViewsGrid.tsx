"use client";

import { useEffect, useRef } from "react";

import { type SortFieldDefinition } from "../../layout/ContentToolbar";

import { GridShell } from "./data-views-grid-parts";
import type { SelectionExtraRender } from "./data-views-selection-extra";
import type { ListGroupConfig } from "./list-card-rails";
import type { DisplayPanelView } from "./data-views-display-panel";
import type { BoardConfig } from "./DataViewsBoard";
import type { DataViewExport } from "./data-views-export";
import type { ScopeConfig } from "./data-views-scopes";
import type { DataViewCardSelection } from "./data-views-types";
import {
  type DataViewColumn,
  type DataViewsLayout,
  type DataViewServer,
  type DataViewState,
  type DataViewSyncState,
  type FilterFieldConfig,
  type QuickFilterConfig,
  type RangeFieldConfig,
  type RowAction,
} from "./data-views-types";
import type { DataViewRowDetail } from "./data-views-row-detail";
import { useDataViewsState } from "./use-data-views-state";

interface DataViewsGridProps<T extends Record<string, unknown>> {
  rows: T[];
  columns: DataViewColumn<T>[];
  fields: FilterFieldConfig<T>[];
  /** Optional numeric min/max range filters (advanced "filter by amount"). */
  rangeFields?: RangeFieldConfig<T>[];
  getRowId: (row: T) => string | number;
  /** Row click opens the row; clicks in the actions column are ignored. */
  onRowClick?: (row: T) => void;
  emptyState?: React.ReactNode;
  dataTestId?: string;
  testIdPrefix?: string;
  /** Seed/replace the view state. A NEW reference re-applies (used to apply a saved view). */
  appliedState?: DataViewState;
  /**
   * URL-driven controls (search/pills/ranges/sort) that RE-APPLY on reference
   * change while preserving column visibility — for server-mode lists that keep
   * their filter/sort/page in the address bar (see {@link DataViewSyncState}).
   */
  syncState?: DataViewSyncState;
  /** Notified on every view-state change (so a save-view modal can read it). */
  onStateChange?: (state: DataViewState) => void;
  /**
   * Notified with the currently-visible (search + filter matched) rows whenever
   * they change — so a page-level Export exports what the user sees, not the
   * full dataset.
   */
  onVisibleRowsChange?: (rows: T[]) => void;
  /** Saved-views UI injected into the toolbar (FUT-89). */
  toolbarRightSlot?: React.ReactNode;
  /**
   * The saved-view chrome for the Exibir panel: its VISÃO header (with the
   * views dropdown) and its Redefinir / Salvar visão footer. Supplied by
   * `DataViewsTableBase`; without it the panel is tabs only.
   */
  displayView?: DisplayPanelView;
  /** Big page title in the header row (next to the funnel + gear). */
  title?: string;
  /** Primary page actions rendered at the header's right. */
  headerActions?: React.ReactNode;
  /**
   * Sort options for the toolbar's "Sort By" dropdown. Defaults to the sortable
   * columns (asc/desc each) when omitted.
   */
  sortFields?: SortFieldDefinition[];
  /**
   * Per-sort-field VALUE KIND (`"currency" | "number" | "date" | "text"`), so the
   * Exibir panel phrases the direction in that column's own terms. "Crescente"
   * on a currency column is a puzzle; "Menor → maior" is not. Defaults to text.
   */
  sortKinds?: Record<string, string>;
  /**
   * Opt-in "Exportar" control. The grid hands the host the current query,
   * UNPAGINATED, and the host re-queries — the grid never fetches, and an
   * export therefore follows the filters rather than the loaded page.
   */
  exportConfig?: DataViewExport;
  /**
   * A single, reusable list of row actions that drives BOTH the per-row "⋮"
   * kebab AND the bulk-actions menu (tabwoah model). When provided, the grid
   * appends a kebab actions column automatically (unless the page already
   * defines one) and shows an "Ações" bulk menu when rows are selected.
   */
  rowActions?: RowAction<T>[];
  /**
   * Extra leading control rendered in the auto kebab column, before the "⋮"
   * (e.g. a favourite star). Only used when `rowActions` is set.
   */
  rowActionsLeading?: (row: T) => React.ReactNode;
  /**
   * Low-level override for the selection bulk control. Prefer `rowActions`.
   * Receives the selected rows + a `clearSelection` callback.
   */
  bulkActions?: (selectedRows: T[], clearSelection: () => void) => React.ReactNode;
  /**
   * A control rendered beside the "N selected" count, for changing WHAT is
   * selected rather than what happens to it — a "select all N matching the
   * filter" widening, above all.
   *
   * Called only while something is selected, and handed
   * {@link SelectionExtraContext.allOnPageSelected} so the control can follow
   * the convention operators already know: the widening appears once the whole
   * page is ticked, and not before.
   */
  selectionExtra?: SelectionExtraRender<T>;
  /**
   * Render a bespoke per-row menu in the actions column instead of the auto
   * kebab — typically an entity's self-contained 3-dots menu that owns its own
   * popups, so the SAME menu component drives both the table row and the card.
   * `rowActions`/`bulkActions` still drive the multi-row bulk menu.
   */
  renderRowMenu?: (row: T) => React.ReactNode;
  /**
   * Row selection — on by default. `false` opts the grid out entirely: no
   * checkbox column in the table (and no width reserved for one), no checkbox
   * or checkbox gutter on cards and list rows, no select-all strip and no
   * count. With nothing selectable, the toolbar's selection mode never takes
   * over the search, the filter pills and Exportar. For a grid with no bulk
   * action, where a selection could only hide the toolbar. Row click and the
   * row menu are unaffected.
   */
  selectable?: boolean;
  /**
   * Opt-in expandable rows (table layout only): a chevron in a leading column
   * opens `render(row)` under the row. See {@link DataViewRowDetail}.
   */
  rowDetail?: DataViewRowDetail<T>;
  /**
   * Opt-in "Grade" (cards) layout. When provided, a Grade/Tabela toggle appears in
   * the toolbar and the cards body renders each visible row via this function
   * (reusing the same search/filter/sort). Omit ⇒ table only (unchanged).
   */
  renderCard?: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  /**
   * Opt-in "Quadro" (board) layout: the loaded page laid out as columns of one
   * grouping field. Reuses `renderCard`, so supplying a board WITHOUT one simply
   * offers no board. Best when the groups are states in a state machine — derive
   * these groups and `scopes` from ONE definition so the two cannot drift.
   */
  board?: BoardConfig<T>;
  /**
   * Opt-in "Lista" layout (FUT-733): one FULL-WIDTH row per record, rendered by
   * the entity — a marker, a title, a subtitle and a value on the right. Sits
   * between the table (compare columns) and the cards (browse); omit ⇒ not
   * offered, exactly as `renderCard` gates the cards.
   */
  renderListRow?: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  /**
   * The Lista's SHARED COLUMNS — declared once for the list, obeyed by every row.
   *
   * This is what makes a list line up by construction rather than by convention.
   * Omit it and each row still resolves its own tracks from its own config,
   * which agrees with its neighbours right up until one row carries an unusually
   * wide value.
   */
  listGroup?: ListGroupConfig<T>;
  /**
   * The page-level partition rendered as an exclusive tab strip above the
   * toolbar, with server-supplied counts. Requires `server`: a scope is applied
   * at the backend, never in the browser.
   */
  scopes?: ScopeConfig[];
  /** The row field the scopes partition by — used only to reject a pill over the same field. */
  scopeFieldId?: string;
  /** Which layout to show first when the user has expressed no preference (default "table"). */
  defaultLayout?: DataViewsLayout;
  /**
   * Ignore the remembered cross-screen layout preference and pin to
   * `defaultLayout`. For tables that exist to SHOW a layout — stories, docs,
   * screenshots — not for real screens.
   */
  ignoreStoredLayout?: boolean;
  /**
   * Opt into the responsive inline filter UX (collapsible filter row on wide
   * screens, modal on narrow). Default `false` keeps the classic slide-in panel.
   */
  inlineFilters?: boolean;
  /** Keep the inline search visible with no filter fields and no active search. */
  alwaysShowSearch?: boolean;
  /**
   * Draw no search box, for a screen that owns the search itself and drives this
   * grid's through `syncState`. Default false.
   */
  hideSearch?: boolean;
  /**
   * One-click filters drawn as toggle chips at the head of the toolbar, each
   * applying one value of a declared pill field. See {@link QuickFilterConfig}.
   */
  quickFilters?: QuickFilterConfig[];
  /**
   * Pin the toolbar to the top of the page's scroll area, and the table's
   * header row right under it, while the rows scroll past. For a list that IS
   * the page: what sits above the grid (title, summaries, notices) scrolls
   * away, and the controls and column names stay in reach. The table keeps its
   * own sideways scroll, which is why the header follows the page scroll
   * rather than relying on `position: sticky` (see `useStickyTableHead`).
   */
  stickyToolbar?: boolean;
  /**
   * Show the "N de N" counter (default `true`). `false` removes it from the
   * bar AND from the ladder's budget, so nothing is shed to make room for it —
   * for a list whose rows are not all records (section headings handed in as
   * rows would be counted as results).
   */
  showCounter?: boolean;
  /** Server-mode wiring; when set the grid is backend-driven (no client filter/sort/paginate). */
  server?: DataViewServer;
  /**
   * Pin ONE row first and mark it with the theme's primary colour (FUT-4745) —
   * e.g. the record the user has just added or edited. The id is compared, as
   * a string, with `getRowId`. The row leads whatever the sort, survives the
   * client-side search and filters, and is shown ONCE: it leaves its sorted
   * place rather than appearing twice. In server mode it is pinned within the
   * page the host passes. An id matching no row in `rows` pins nothing.
   * Omitted or `null`: the grid is exactly as before. Every layout draws a
   * leading accent bar and a faint fill (the grouped Lista: the label only).
   *
   * While it is set the row counts as SHOWN: the counter, select-all, bulk
   * actions, `onVisibleRowsChange` and Exportar include it, and it stands in
   * for the empty state. So the HOST clears it once the moment has passed —
   * on the next search, filter or sort change, or on navigation.
   */
  pinnedRowId?: string | number | null;
  /**
   * Screen-reader text for the pinned row (e.g. "Saved just now"), rendered
   * visually hidden inside it. The host's words: the package has none.
   */
  pinnedRowLabel?: string;
}

/**
 * Surface the visible (filtered) rows so a page-level Export matches the view.
 *
 * Pages pass inline column/field arrays, so `matched` is a fresh reference on
 * every render even when its contents are unchanged. The guard is a signature
 * over the rows' *contents* (not just their ids), so the callback — and the
 * parent `useState` it usually drives — fires only when the visible data
 * actually changes. Ids alone are not enough: a server refresh can change a
 * visible row's values while keeping its id, and the export must reflect them.
 * Content-equal renders keep the same signature, so this never loops.
 */
function useVisibleRowsNotifier<T>(matched: T[], onVisibleRowsChange?: (rows: T[]) => void): void {
  const visibleSignature = JSON.stringify(matched);
  const lastSignature = useRef<string | null>(null);
  useEffect(() => {
    if (lastSignature.current === visibleSignature) return;
    lastSignature.current = visibleSignature;
    onVisibleRowsChange?.(matched);
  }, [visibleSignature, matched, onVisibleRowsChange]);
}

/**
 * The reusable admin DataViews table (FUT-88): the shared ContentToolbar +
 * TableFilter panel over `@12-apps/ui` DataGrid. State + derived data live in
 * {@link useDataViewsState}; the render lives in `GridShell`. This component just
 * connects the two. Reused across every admin list page.
 */
export function DataViewsGrid<T extends Record<string, unknown>>(
  props: DataViewsGridProps<T>,
): React.JSX.Element {
  // Forwarded as a whole rather than restated name-by-name twice: this component
  // only ADDS the controller, and a 25-name destructure repeated in the JSX is
  // where a newly added prop silently stops being passed on.
  const { rangeFields = [], testIdPrefix = "table" } = props;
  const controller = useDataViewsState({ ...props, rangeFields, testIdPrefix });
  useVisibleRowsNotifier(controller.matched, props.onVisibleRowsChange);
  return <GridShell {...props} c={controller} rangeFields={rangeFields} testIdPrefix={testIdPrefix} />;
}
