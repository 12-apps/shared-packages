/**
 * What the web and native `DataViewsTableBase` share: its props, the initial
 * view, the Exibir panel's view chrome and the unsaved-changes flag. No MUI, no
 * DOM, no React Native: each renderer's table imports these.
 */
import { useEffect, useRef, useState } from "react";

import type { SortFieldDefinition } from "../../layout/ContentToolbar/ContentToolbar.types";

import type { BoardConfig } from "./data-views-board.core";
import { viewStateKey } from "./data-views-dirty";
import type { DisplayPanelView } from "./data-views-display-panel.types";
import type { DataViewExport } from "./data-views-export.core";
import type { DataViewRowDetail } from "./data-views-row-detail";
import type { ScopeConfig } from "./data-views-scopes.core";
import type { SelectionExtraRender } from "./data-views-selection-extra";
import type {
  DataViewCardSelection,
  DataViewColumn,
  DataViewPersistence,
  DataViewRouter,
  DataViewServer,
  DataViewState,
  DataViewSyncState,
  DataViewsLayout,
  FilterFieldConfig,
  QuickFilterConfig,
  RangeFieldConfig,
  RowAction,
  SavedViewSummary,
} from "./data-views-types";
import { asRead, boundFieldId } from "./data-views-scope-picks.core";
import { useUrlEchoGuard, useUrlSyncState, type UrlSlice } from "./data-views-url-echo";
import type { ListGroupConfig } from "./list-card-rails.core";
import type { SaveViewPayload } from "./save-view-payload";
import { useSavedViewsController, type SavedViewsController } from "./use-saved-views-controller";

export interface DataViewsTableBaseProps<T extends Record<string, unknown>> {
  /** The applied-view id read from the URL (`?view=`) on load, or null. */
  initialViewId?: string | null;
  /** Injected saved-view persistence (create/update/delete). */
  persistence: DataViewPersistence;
  /** Injected router side-effects (URL sync + refresh). */
  router: DataViewRouter;
  rows: T[];
  columns: DataViewColumn<T>[];
  fields: FilterFieldConfig<T>[];
  /** Optional numeric min/max range filters (advanced "filter by amount"). */
  rangeFields?: RangeFieldConfig<T>[];
  getRowId: (row: T) => string | number;
  onRowClick?: (row: T) => void;
  emptyState?: React.ReactNode;
  dataTestId?: string;
  testIdPrefix?: string;
  /** The user's + shared views for this table (from the server). */
  views: SavedViewSummary[];
  /** Big page title in the table header, beside the funnel + gear (GTA layout). */
  title?: string;
  /** Primary page actions (e.g. "Novo produto") rendered at the header's right. */
  headerActions?: React.ReactNode;
  /** Sort options for the toolbar's "Sort By" dropdown (defaults to sortable columns). */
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
  /** Notified with the currently-visible (filtered) rows, so Export matches the view. */
  onVisibleRowsChange?: (rows: T[]) => void;
  /** Reusable row actions driving both the row "⋮" kebab and the bulk menu. */
  rowActions?: RowAction<T>[];
  /** Leading control in the auto kebab column (e.g. a favourite star). */
  rowActionsLeading?: (row: T) => React.ReactNode;
  /** Low-level bulk-action override; prefer `rowActions`. */
  bulkActions?: (selectedRows: T[], clearSelection: () => void) => React.ReactNode;
  /** A selection-widening control beside the count (e.g. "select all matching"). */
  selectionExtra?: SelectionExtraRender<T>;
  /** Bespoke per-row menu (an entity's self-contained 3-dots menu) instead of the auto kebab. */
  renderRowMenu?: (row: T) => React.ReactNode;
  /**
   * Row selection, default `true`. `false` draws no checkbox in any layout and
   * no select-all, so the toolbar's selection mode can never hide the search,
   * the pills and Exportar — for a grid with no bulk action. Row click and the
   * row menu are unaffected.
   */
  selectable?: boolean;
  /** Opt-in expandable rows (table layout only) — see {@link DataViewRowDetail}. */
  rowDetail?: DataViewRowDetail<T>;
  /** Opt-in "Grade" (cards) layout — a card renderer per row; adds a Grade/Tabela toggle. */
  renderCard?: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  /** Opt-in "Quadro" (board) layout — the loaded page as columns of one field. Needs `renderCard`. */
  board?: BoardConfig<T>;
  /** Opt-in "Lista" layout — one full-width, entity-rendered row per record (FUT-733). */
  renderListRow?: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  /** The Lista's shared columns, so its rows line up by construction not convention. */
  listGroup?: ListGroupConfig<T>;
  /** The page-level partition rendered as tabs under the toolbar (server mode only); several at once with `bindsScopes`. */
  scopes?: ScopeConfig[];
  /** The row field the scopes partition by — used only to reject an unbound pill over the same field. */
  scopeFieldId?: string;
  /** Which layout to show first when the user has expressed no preference (default "table"). */
  defaultLayout?: DataViewsLayout;
  /**
   * Ignore the remembered cross-screen layout preference and pin to
   * `defaultLayout`. For tables that exist to SHOW a layout — stories, docs,
   * screenshots — not for real screens.
   */
  ignoreStoredLayout?: boolean;
  /** Opt into the responsive inline filter UX (collapsible row / modal). Default keeps the panel. */
  inlineFilters?: boolean;
  /** Keep the inline search visible with no filter fields and no active search. */
  alwaysShowSearch?: boolean;
  /** Draw no search box — see `DataViewsGrid`. */
  hideSearch?: boolean;
  /** One-click toggle chips at the head of the toolbar — see `QuickFilterConfig`. */
  quickFilters?: QuickFilterConfig[];
  /** Pin the toolbar and the table header while the page scrolls — see `DataViewsGrid`. */
  stickyToolbar?: boolean;
  /** Show the "N de N" counter (default `true`) — see `DataViewsGrid`. */
  showCounter?: boolean;
  /** Server-mode wiring (FUT-180): backend-driven rows/total + re-fetch. Omit for client mode. */
  server?: DataViewServer;
  /** Seed the initial view state (search/pills/ranges/sort) from the URL when no saved view applies. */
  initialState?: DataViewState;
  /** Pin one row first, marked in primary — see `DataViewsGrid`'s `pinnedRowId` (FUT-4745). The host clears it. */
  pinnedRowId?: string | number | null;
  /** Screen-reader text for the pinned row; the host's words. */
  pinnedRowLabel?: string;
}

/**
 * Resolve the initial applied view: a `?view=<id>` shortcut (FUT-90) wins, else
 * the user's default view, else none. Drives the seed state + trigger label.
 */
export function resolveInitialView(
  views: SavedViewSummary[],
  requestedId: string | null,
): SavedViewSummary | undefined {
  const requested = requestedId ? views.find((view) => view.id === requestedId) : undefined;
  return requested ?? views.find((view) => view.isDefault);
}

/**
 * The Exibir panel's view chrome, assembled from the saved-views controller.
 * Extracted so {@link DataViewsTableBase} stays inside its size budget.
 */
export function buildDisplayView({
  ctl,
  views,
  activeView,
  dirty,
  onRequestDelete,
}: {
  ctl: SavedViewsController;
  views: SavedViewSummary[];
  activeView: SavedViewSummary | undefined;
  dirty: boolean;
  /** Opens the confirmation; the delete itself happens on confirm. */
  onRequestDelete: (view: SavedViewSummary) => void;
}): DisplayPanelView {
  return {
    activeViewName: ctl.activeViewName,
    dirty,
    onReset: () => (activeView ? ctl.applyView(activeView) : ctl.selectMain()),
    // Only offer "Atualizar" when there IS a view to update — otherwise the
    // single footer button is a plain "Salvar visão".
    onUpdate: activeView ? () => ctl.openUpdate(activeView) : undefined,
    onSaveAs: ctl.openCreate,
    // The views themselves, not a dropdown: the panel renders them in its own
    // body (see `data-views-view-nav`), so there is no second popover to clip
    // the row actions.
    nav: {
      views,
      activeViewId: activeView?.id ?? null,
      onSelectView: (id) => {
        const next = id === null ? null : views.find((view) => view.id === id);
        if (next) ctl.applyView(next);
        else ctl.selectMain();
      },
      onEditView: ctl.openEdit,
      onPatchView: (view, changes) => void ctl.patchView(view, changes),
      onDeleteView: onRequestDelete,
    },
  };
}

/**
 * "Are there unsaved changes?" — the dot on Exibir, and whether Redefinir and
 * Salvar visão are live.
 *
 * Two things it gets right that the inline version did not. It compares
 * NORMALISED states (`viewStateKey`), so a filter applied and then removed is
 * clean again rather than clean-looking but flagged; and it re-baselines after
 * a SAVE, because the state just written is the clean one from that point.
 *
 * The baseline is the first state the grid emits for a view, not the view
 * itself: the grid normalises what it is handed — resolving visible columns,
 * filling in layout — so the applied view is never byte-identical to the state
 * it produces.
 *
 * `read` is what a state reads as on this table (`asRead`), run on both sides
 * when they are compared, so a bound pill that appears later compares alike.
 */
export function useDirtyTracking(
  ctl: SavedViewsController,
  read: (state: DataViewState) => DataViewState,
): {
  dirty: boolean;
  noteState: (state: DataViewState) => void;
  markSaved: () => void;
} {
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState(0);
  const baseline = useRef<DataViewState | null>(null);
  const appliedKey = JSON.stringify(ctl.applied ?? null);

  useEffect(() => {
    baseline.current = null;
    setDirty(false);
  }, [appliedKey, savedAt]);

  return {
    dirty,
    noteState: (state) => {
      ctl.currentRef.current = state;
      if (baseline.current === null) {
        baseline.current = state;
        setDirty(false);
        return;
      }
      const next = viewStateKey(read(state)) !== viewStateKey(read(baseline.current));
      setDirty((prev) => (prev === next ? prev : next));
    },
    markSaved: () => setSavedAt((tick) => tick + 1),
  };
}


/** What a renderer's save + manage saved-view dialogs are handed. */
export interface ViewDialogsWiring<T extends Record<string, unknown>> {
  saveOpen: boolean;
  onCloseSave: () => void;
  currentState: DataViewState;
  fields: FilterFieldConfig<T>[];
  columns: DataViewColumn<T>[];
  editing: SavedViewSummary | null;
  onSave: (payload: SaveViewPayload) => Promise<void>;
  manageOpen: boolean;
  onCloseManage: () => void;
  views: SavedViewSummary[];
  onEditFromManage: (view: SavedViewSummary) => void;
  onDelete: (view: SavedViewSummary) => void;
  testIdPrefix: string;
}

/** Everything a renderer's `DataViewsTableBase` draws from: only its JSX is its own. */
export interface TableBaseController<T extends Record<string, unknown>> {
  ctl: SavedViewsController;
  testIdPrefix: string;
  /** The server the grid is handed: the host's, recording what the grid writes to the URL. */
  server: DataViewServer | undefined;
  syncState: DataViewSyncState | undefined;
  noteState: (state: DataViewState) => void;
  displayView: DisplayPanelView;
  dialogs: ViewDialogsWiring<T>;
  /** The view a delete waits to be confirmed for, or null. */
  pendingDelete: SavedViewSummary | null;
  onCloseDelete: () => void;
  onConfirmDelete: (view: SavedViewSummary) => void;
}

/**
 * The saved-views sequence both renderers' tables run: the controller, the
 * unsaved-changes flag, the delete confirmation, the Exibir panel's view chrome
 * and the URL sync. One copy, so a new step lands on web and native at once.
 */
export function useTableBaseController<T extends Record<string, unknown>>(
  props: DataViewsTableBaseProps<T>,
): TableBaseController<T> {
  const { persistence, router, columns, fields, views, server, initialState } = props;
  const testIdPrefix = props.testIdPrefix ?? "table";
  const initialView = resolveInitialView(views, props.initialViewId ?? null);
  const columnIds = columns.map((col) => col.id);
  const ctl = useSavedViewsController(persistence, router, columnIds, views, initialView, initialState);
  // Unsaved-changes flag for the Exibir panel. Set from `onStateChange` rather
  // than derived in render because the live state lives in a REF (the grid owns
  // it); the equality bail-out in `setDirty` is what stops the update loop.
  const boundId = boundFieldId(fields);
  const read = <S extends UrlSlice>(slice: S): S => asRead(props.scopes ?? [], boundId, slice);
  const { dirty, noteState, markSaved } = useDirtyTracking(ctl, read);
  // Deleting a saved view is confirmed, not immediate — see `DeleteViewDialog`.
  const [pendingDelete, setPendingDelete] = useState<SavedViewSummary | null>(null);
  // The view the panel's "Redefinir" restores: the applied one, or the built-in
  // "Visão principal" when none is.
  const activeView = views.find((view) => view.name === ctl.activeViewName);
  const displayView = buildDisplayView({ ctl, views, activeView, dirty, onRequestDelete: setPendingDelete });
  // Server-mode lists re-apply URL-derived controls on back/forward (not just
  // the mount seed), but never the grid's own query echoing back through the URL.
  const echo = useUrlEchoGuard(server, read);
  const syncState = useUrlSyncState(echo.server, initialState, echo.consumeEcho);
  return {
    ctl,
    testIdPrefix,
    server: echo.server,
    syncState,
    noteState,
    displayView,
    dialogs: viewDialogsWiring(ctl, fields, columns, views, testIdPrefix, markSaved),
    pendingDelete,
    onCloseDelete: () => setPendingDelete(null),
    onConfirmDelete: (view) => {
      void ctl.handleDelete(view);
      setPendingDelete(null);
    },
  };
}

/** The save + manage saved-view dialogs' props, read off the controller. */
function viewDialogsWiring<T extends Record<string, unknown>>(
  ctl: SavedViewsController,
  fields: FilterFieldConfig<T>[],
  columns: DataViewColumn<T>[],
  views: SavedViewSummary[],
  testIdPrefix: string,
  onSaved: () => void,
): ViewDialogsWiring<T> {
  return {
    saveOpen: ctl.saveOpen,
    onCloseSave: ctl.closeSave,
    currentState: ctl.stateToSave(),
    fields,
    columns,
    editing: ctl.editing,
    onSave: async (payload) => {
      await ctl.handleSave(payload);
      // The saved state is the clean one from here on.
      onSaved();
    },
    manageOpen: ctl.manageOpen,
    onCloseManage: () => ctl.setManageOpen(false),
    views,
    onEditFromManage: ctl.editFromManage,
    onDelete: (view) => void ctl.handleDelete(view),
    testIdPrefix,
  };
}
