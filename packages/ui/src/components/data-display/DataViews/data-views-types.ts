import type { GridColumn, GridSort } from "../DataGrid/DataGrid.types";
// A re-export does not bring the name into local scope, and the state/query
// types below are written in terms of it.
import type { RangeValue } from "./data-views-range-types";
import { readStoredViewState, storedPillsOf, storedRangesOf } from "./data-views-wire";

/**
 * Shared types for the reusable admin "DataViews" table (FUT-88): a filter bar
 * (search-across-all + typed multi-select pills + column visibility) whose full
 * state — filters + sort + visible columns — a saved view (FUT-89) can capture
 * and restore. Each table declares its own columns + filter fields.
 */

export type { CardAspectRatio, DataViewCardSelection, RowAction } from "./data-views-types.base";
export { CARD_ASPECT_RATIOS } from "./data-views-types.base";

/** One selectable value inside a filter pill. */
export interface FilterOption {
  value: string;
  label: string;
  /**
   * Parent option's `value`, for a hierarchical field (`control: "category"`).
   * Ignored by the flat controls, so one option list serves both.
   */
  parentId?: string | null;
}

/** A typed, multi-select filter pill's configuration for a table. */
export interface FilterFieldConfig<T extends Record<string, unknown>> {
  /** Stable id; also the default row key when no `accessor` is given. */
  id: string;
  label: string;
  options: FilterOption[];
  /**
   * How the field renders in the filter panel. `checkboxes` (default) is best for
   * a few fixed options; `multiselect` is a compact dropdown for long option
   * lists; `category` is the hierarchical picker, for an option set that nests
   * via {@link FilterOption.parentId} — it renders parents as headings and
   * their children as the selectable rows, rather than flattening the tree into
   * one indistinguishable list.
   */
  control?: "checkboxes" | "multiselect" | "category";
  /**
   * Lets a `control: "category"` pill select a PARENT category, not just its
   * children. Off by default, which keeps the leaf-only reading: the parent is
   * a heading and its subcategories are the rows you tick.
   *
   * Turn it on where "the whole category" is a filter a user would reach for —
   * selecting a parent then selects every subcategory under it, and the chip
   * tray collapses that back to one chip bearing the category's name.
   *
   * A category with NO children is selectable either way: it is itself the
   * leaf, so the flag has nothing to gate there.
   */
  allowParentSelection?: boolean;
  /**
   * Forces this filter to render as a searchable multi-select dropdown with the
   * search box always shown, regardless of how many options are currently
   * loaded. Use it when the option set can grow unbounded (e.g. a filter backed
   * by a relation such as Roles or Categories). Omit it for a closed value set
   * (an enum), which keeps the plain checkbox / "search only when long"
   * behavior.
   */
  searchEnabled?: boolean;
  /**
   * Reads the row's value(s) for this field. A row matches the pill when any of
   * its values is selected. Defaults to `String(row[id])`.
   */
  accessor?: (row: T) => string | string[];
  /** Never on the bar, always behind "Mais" (beside quick chips); still counted, saved, cleared. */
  inMore?: boolean;
  /**
   * Binds this pill to the table's SCOPES: one selection, two controls. The pill
   * then picks any number of scopes; with one its tab is lit, with none the first
   * tab is, and with two or more no tab is and the pill names them. The option
   * values must be the declared scope ids after the first (checked in
   * development); the labels are free. The table's query then carries
   * {@link DataViewQuery.scopes} instead of `scope`, and never this field in
   * `pills`. One pill per table, and not with `control: "category"`.
   */
  bindsScopes?: true;
}

/**
 * The range and quick-chip types live in their own modules (this file outgrew
 * the size gate); re-exported so `data-views-types` stays the one import.
 */
export type { QuickFilterConfig } from "./data-views-quick-types";
export type { DayRangeFieldConfig, NumberRangeFieldConfig, RangeFieldConfig } from "./data-views-range-types";
export type { RangeFieldKind, RangePreset, RangeValue } from "./data-views-range-types";

/** A grid column that can join the search scan and the column-visibility menu. */
export interface DataViewColumn<T extends Record<string, unknown>> extends GridColumn<T> {
  /** Included in "search across all columns" (needs a resolvable value). */
  searchable?: boolean;
  /** Toggleable in the column-visibility menu. Defaults to true; set false for
   *  structural columns (image thumbnail, actions kebab) that must always show. */
  hideable?: boolean;
}

/**
 * The DataViews layout (view type): the dense "Tabela" grid, the "Grade" of
 * cards, the "Lista" of full-width rows, or the "Quadro" board of state columns.
 * Lives with the state types rather than with the toggle because a saved view
 * CAPTURES it — see {@link DataViewState.layout}.
 */
export type DataViewsLayout = "cards" | "list" | "board" | "table";

/** The full, serializable state a view captures. */
/**
 * A view-state patch: the fields to merge, or an updater given the CURRENT
 * state. Use the updater whenever the patch derives from state it also changes
 * — a render-scoped snapshot would let two calls in one tick read the same
 * `prev` and the second overwrite the first, which is exactly what a control
 * emitting one call per changed value does.
 */
export type DataViewStatePatch =
  | Partial<DataViewState>
  | ((prev: DataViewState) => Partial<DataViewState>);

export interface DataViewState {
  /** Free text matched across every `searchable` column. */
  search: string;
  /** fieldId → selected option values (empty/absent = no constraint). */
  pills: Record<string, string[]>;
  /** fieldId → selected numeric range (min/max). Absent/empty = no constraint. */
  ranges?: Record<string, RangeValue>;
  sortBy: GridSort[];
  /** Column ids kept visible; a hideable column not listed here is hidden. */
  visibleColumns: string[];
  /**
   * Column ids in READING ORDER. Absent ⇒ the order the table declared them in.
   *
   * Order is view state for the same reason visibility is: reordering columns is
   * an operator deciding what to read FIRST, and a saved view that restored the
   * columns but not their order would restore half a decision. Ids the table no
   * longer declares are ignored at render, and ids missing from a stale list
   * fall in after it — so a column added since the view was saved appears rather
   * than disappearing.
   */
  order?: string[];
  /**
   * The active SCOPE id — the page-level partition the scope tabs select (see
   * `ScopeConfig`). Optional, so a table that declares no scopes is untouched
   * and no view persisted before scopes existed breaks.
   *
   * Stored raw and RESOLVED at read time: the declared scopes change underneath
   * a saved view, and a view naming a scope that has since been removed must
   * fall back at render rather than break.
   */
  scope?: string;
  /**
   * The active scope ids when there are TWO OR MORE, which only a table with a
   * bound pill ({@link FilterFieldConfig.bindsScopes}) stores. One is stored in
   * {@link scope}, as in every view saved before this key existed, and none in
   * neither. When both keys are set, this one is read. A host may seed it with a
   * list of any length. Stored raw, and read as {@link scope} is: an id no longer
   * declared is dropped at render.
   */
  scopes?: string[];
  /**
   * The layout the view was saved in. Optional — absent means "whatever the user
   * is currently using", which is the pre-existing behaviour.
   *
   * A LAYOUT FALLBACK IS NOT A LAYOUT CHANGE: a table rendered as stacked rows
   * on a phone still has `"table"` stored here, so the view round-trips the
   * stored layout regardless of the device that opened it.
   */
  layout?: DataViewsLayout;
}

/** A pristine view state showing every given column and no filters/sort. */
export function emptyViewState(visibleColumns: string[]): DataViewState {
  return { search: "", pills: {}, ranges: {}, sortBy: [], visibleColumns };
}

/**
 * The URL-driven slice of {@link DataViewState} — the controls a server-mode host
 * mirrors from the address bar (search / pills / ranges / sort), WITHOUT
 * `visibleColumns`. Supplying it re-applies those controls when its reference
 * changes (e.g. browser back/forward or a deep-link on the same route), merging
 * over the current state so a user's show/hide column choices are preserved —
 * unlike `appliedState`, which fully replaces the state to apply a saved view.
 */
export type DataViewSyncState = Pick<
  DataViewState,
  "search" | "pills" | "ranges" | "sortBy" | "scope" | "scopes"
>;

/**
 * The query a SERVER-mode table emits whenever its filter/sort/page changes
 * (FUT-180). The host translates this into a backend request (see
 * `@12-apps/shared-helpers/search`) — in server mode the grid never filters,
 * sorts, or paginates in the browser; it renders exactly the page the server
 * returned. `page` is 1-based to match the backend contract.
 */
export interface DataViewQuery {
  search: string;
  pills: Record<string, string[]>;
  ranges: Record<string, RangeValue>;
  sortBy: GridSort[];
  /**
   * The RESOLVED active scope (see `resolveScope`), when the table declares
   * scopes. The KEY IS ABSENT for a table that declares none — not present-and-
   * undefined — so a host that never opted in sees a byte-identical query.
   *
   * It carries the resolved id, never the stored one: a deep link or a saved
   * view naming a scope the table no longer declares must not put that id on the
   * wire, where the backend would reject it and replace the page with an error.
   */
  scope?: string;
  /**
   * The active scopes of a table with a bound pill ({@link FilterFieldConfig.bindsScopes}),
   * in the declared order: `[]` is the first scope, "all". Always present on such
   * a table, INSTEAD of {@link scope}; the key is absent on every other one.
   * Resolved, like `scope`: never an id the table does not declare.
   */
  scopes?: string[];
  page: number;
  pageSize: number;
}

/**
 * Server-mode wiring for a DataViews table. Its PRESENCE flips the table from
 * in-browser filtering/sorting/pagination to backend-driven: the rows handed in
 * are already the current page, `totalCount` is the unpaginated total, and
 * `onQueryChange` fires (search debounced by the host) whenever the user changes
 * a filter, the sort, or the page. This is the ONLY way an admin list should run
 * (see the app-side `DataViewsTable` wrapper, which requires it).
 */
export interface DataViewServer {
  /** Total matched rows across all pages (drives the counter + page count). */
  totalCount: number;
  /** Current 1-based page. */
  page: number;
  /** Rows per page. */
  pageSize: number;
  /** Fired when the effective query changes; the host re-fetches the page. */
  onQueryChange: (query: DataViewQuery) => void;
  /**
   * Per-scope totals for the scope tabs: `scopeId → count`. THE ONLY PIECE OF
   * THIS CONTRACT THAT CANNOT BE DONE CLIENT-SIDE — a count computed from the
   * loaded page is wrong the moment there is a second page, which is the
   * concrete bug scopes exist to fix.
   *
   * Compute it over search + pills + ranges while IGNORING the active scope.
   * Computed WITH the scope applied, every inactive tab reads zero, which is
   * worse than no counts at all.
   *
   * Omit it and the tabs render with no numbers. Nothing is ever invented from
   * the loaded rows to fill the gap.
   */
  scopeCounts?: Record<string, number>;
}

/**
 * Coerce an opaque persisted state (a saved view's JSON) into a valid
 * DataViewState, filling any missing part with a sane default. Guards against
 * legacy/older shapes so applying a saved view never renders an empty grid.
 * `pills` and `ranges` are read in either stored shape — the legacy maps or the
 * keyed lists of `toDataViewStateWire` (FUT-4867).
 */
export function coerceViewState(raw: unknown, allColumnIds: string[]): DataViewState {
  const value = (raw ?? {}) as Partial<DataViewState>;
  return {
    search: typeof value.search === "string" ? value.search : "",
    pills: storedPillsOf(value.pills),
    ranges: storedRangesOf(value.ranges),
    sortBy: Array.isArray(value.sortBy) ? value.sortBy : [],
    visibleColumns: Array.isArray(value.visibleColumns) ? value.visibleColumns : allColumnIds,
    order: Array.isArray(value.order) ? value.order : undefined,
    // Carried through UNVALIDATED against the declared scopes on purpose: a view
    // written before scopes existed has none (⇒ undefined ⇒ the first declared
    // scope at render), and one naming a since-removed scope keeps its stored id
    // here and falls back at READ time. Resolving here would rewrite the view.
    scope: typeof value.scope === "string" ? value.scope : undefined,
    // Only when stored, so a view with no list reads exactly as before.
    ...(Array.isArray(value.scopes)
      ? { scopes: value.scopes.filter((id): id is string => typeof id === "string") }
      : {}),
    layout: isLayout(value.layout) ? value.layout : undefined,
  };
}

/** Every layout this build knows how to render — the guard's single source. */
export const DATA_VIEWS_LAYOUTS: readonly DataViewsLayout[] = ["cards", "list", "board", "table"];

/** Is this a layout this build knows how to render? Guards persisted JSON. */
function isLayout(value: unknown): value is DataViewsLayout {
  return DATA_VIEWS_LAYOUTS.includes(value as DataViewsLayout);
}

/** A saved view as consumed by the DataViews UI (FUT-89), with ownership flag. */
export interface SavedViewSummary {
  id: string;
  name: string;
  description: string | null;
  state: DataViewState;
  shared: boolean;
  pinned: boolean;
  isDefault: boolean;
  /** True when the current user owns the view (may edit/delete/pin/share it). */
  isOwner: boolean;
}

/** A saved-view repository record (opaque `state`), as returned to server pages. */
interface SavedViewRecordLike {
  id: string;
  name: string;
  description: string | null;
  state: unknown;
  shared: boolean;
  pinned: boolean;
  isDefault: boolean;
  isOwner: boolean;
}

/**
 * Map a repository record to the client summary (opaque state → DataViewState).
 * The stored state may be in either shape — legacy maps or the keyed lists of
 * `toDataViewStateWire` (FUT-4867) — and comes back as the in-memory one.
 */
export function toSavedViewSummary(record: SavedViewRecordLike): SavedViewSummary {
  return { ...record, state: readStoredViewState(record.state ?? {}) };
}

/**
 * Dependency-injection contracts for the framework-agnostic DataViewsTableBase:
 * the host app supplies saved-view persistence + router side-effects so the ui
 * component imports neither a backend (server actions) nor a framework router.
 */

/** A saved view's editable fields, as the host persists them. */
export interface DataViewSaveInput {
  name: string;
  description: string;
  state: DataViewState;
  shared: boolean;
  pinned: boolean;
  isDefault: boolean;
}

/** Result of a persistence call — mirrors the app's `Result` without importing it. */
export type DataViewMutationResult = { ok: true } | { ok: false; error: string };

/** Injected saved-view persistence (create/update/delete), wired by the host. */
export interface DataViewPersistence {
  create: (input: DataViewSaveInput) => Promise<DataViewMutationResult>;
  update: (id: string, input: DataViewSaveInput) => Promise<DataViewMutationResult>;
  remove: (id: string) => Promise<DataViewMutationResult>;
}

/** Injected router side-effects: sync the `?view=` param and re-fetch on change. */
export interface DataViewRouter {
  syncViewParam: (viewId: string | null) => void;
  refresh: () => void;
}
