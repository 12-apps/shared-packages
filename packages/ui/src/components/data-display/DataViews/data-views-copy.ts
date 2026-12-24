import type { CategorySelectCopy, ConfirmActionCopy, DataGridCopy, TableFilterCopy } from "../../../copy";
import type { CalendarLabels } from "../../../copy/labels";
import type { SavedViewsLabels } from "../../layout/ContentToolbar/ContentToolbar.types";
/**
 * Every word the DataViews family renders, as REQUIRED host config (FUT-760).
 *
 * Nineteen files in this one component tree carried pt-BR — the saved-view
 * dialogs, the display tabs, the column and filter panels, the selection strip,
 * the nav. A design system shipping product copy is the leak at its most
 * expensive: `@12-apps/ui` is the package every host renders, so its Portuguese
 * reached every adopter of every OTHER package too.
 *
 * ONE object threaded through a context rather than a prop per component,
 * because these nineteen files are a single surface a host mounts once, and
 * `data-views-layout-context.tsx` already establishes that shape here for
 * layout. A prop per leaf would make a host thread words through components it
 * never names.
 */

/** What the board's per-page footnote says about counts and sums. */
export interface DataViewsBoardCopy {
  countOnPage(label: string, count: number): string;
  /** A board column with no cards in it. */
  emptyColumn: string;
  onThisPage(count: number): string;
  pageSum(sum: string): string;
  /** Why the figures below are not the whole set. */
  pageScopeNote: string;
}

export interface DeleteViewCopy {
  title: string;
  /**
   * WHICH view is about to go, named. The name is quoted rather than
   * emphasised with markup: a quote delimits it unambiguously in any language
   * and needs no markup grammar in a design-system package.
   */
  target(viewName: string): string;
  /** Shown only when the view is shared with the team. */
  sharedWarning: string;
  /** `entityLabel` is the host's own noun for the rows — never this package's. */
  rowsUnaffected(entityLabel: string): string;
  /** `entityLabel` when the host names no noun for its rows: "The records". */
  entityFallback: string;
  confirm: string;
  /** The way out, beside the destructive button. */
  cancel: string;
}

export interface ManageViewsCopy {
  title: string;
  empty: string;
  /** The per-row action that reopens a saved view for editing. */
  edit: string;
  defaultTag: string;
  otherUserTag: string;
  deleteTitle: string;
  deleteBody: string;
  deleteConfirm: string;
}

export interface SaveViewCopy {
  sharedDescription: string;
  setDefaultTitle: string;
  setDefaultDescription: string;
  previewHeading: string;
  /** The view would be identical to the unsaved default. */
  previewUnchanged: string;
  sortRowLabel: string;
  saveFailed: string;
  titleEditing: string;
  titleCreating: string;
  descriptionLabel: string;
  descriptionPlaceholder: string;
  submitEditing: string;
  submitCreating: string;
  nameLabel: string;
  /** The dialog's way out, beside the submit. */
  cancel: string;
  /** The pin toggle. Its share twin reuses `sharedDescription` below. */
  pinnedTitle: string;
  pinnedDescription: string;
  sharedTitle: string;
  /** An example of a view worth saving, in the host's own domain. */
  namePlaceholder: string;
  /** The two rows of the preview block. */
  previewFilters: string;
  previewHiddenColumns: string;
}

export interface DataViewsColumnsCopy {
  visibleCount(visible: number, total: number): string;
  reset: string;
  showAll: string;
  /** How the list is reordered, for anyone who cannot see the drag handles. */
  dragHint: string;
  /** The keyboard route to the same reordering, named per column. */
  moveUp(columnLabel: string): string;
  moveDown(columnLabel: string): string;
}

export interface DataViewsDisplayCopy {
  /** The three tabs of the display panel. */
  sortTab: string;
  columnsTab: string;
  panelTab: string;
  direction: string;
  /** What each layout is good for, keyed by layout id. */
  layoutHints: Readonly<Record<string, string>>;
  /**
   * What density MEANS in each layout — same three values, three different
   * questions. A table's is how tall its rows are, a card grid's is how many
   * fit on a line, a board's is how wide its columns are.
   */
  densityHeadings: Readonly<Record<string, string>>;
  /**
   * Density words per layout. They differ by layout on purpose: "Baixa" density
   * on a table and "Muitos" cards describe the same setting from the reader's
   * side, which is the register this surface is written in.
   */
  densityLabels: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** The board layout needs stages, and this screen declares none. */
  boardUnavailable: string;
  /** Density is unavailable because the viewport only fits one card per row. */
  densityUnavailableNarrow: string;
  /** The control that opens this panel. */
  trigger: string;
  /** The two column headings inside the panel: which field, and in what shape. */
  fieldHeading: string;
  formatHeading: string;
  /** The card-grid zoom slider, which carries a glyph at each end and no label. */
  cardZoom: string;
  /** The toolbar's result counter: how many rows match, of how many there are. */
  counter(matchedCount: number, totalCount: number): string;
}

export interface DataViewsExportCopy {
  /** Format labels and hints, keyed by format id. */
  formats: Readonly<Record<string, { label: string; hint: string }>>;
  /**
   * The panel's first line: what the export will contain. The selection when
   * there is one (`selectedCount > 0`), otherwise every row the filters leave
   * (`totalCount`). The whole line, verb included — it was a pt-BR literal, so
   * an en-US host read "Exportando 3 itens selecionados".
   */
  scopeLine(selectedCount: number, totalCount: number): string;
  visibleColumns(columnCount: number): string;
  /** The control that opens the menu. */
  trigger: string;
  /**
   * The word ON that control when the bar has room for it. `trigger` is its
   * accessible name and its compact tooltip; this is what the eye reads, and
   * it was a literal — so a host could set one and not the other.
   */
  triggerLabel: string;
  /** The menu's line when the host's export failed; the menu reopens on it so the operator can try again. */
  failed: string;
}

/**
 * The table layout's own `<DataGrid>`, which this surface mounts but does not
 * own — so it carries the grid's full `DataGridCopy` (its sortable headers,
 * its row/select-all checkboxes, its expand chevron, its own accessible name)
 * alongside the words DataViews renders around it.
 */
export interface DataViewsGridCopy extends DataGridCopy {
  /** The per-row kebab's accessible name. */
  rowActions: string;
  bulkActions(selectedCount: number): string;
  /**
   * The FILTERED empty state, which is a different claim from the host's own
   * "nothing here yet" and must never be worded as one.
   *
   * The grid renders this itself because it is the only party that knows a
   * filter is applied; the way out sits under it, which is the whole point.
   */
  emptyFilteredTitle: string;
  emptyFilteredHint: string;
  emptyFilteredAction: string;
  /**
   * The two orders every sortable column offers when a page supplies no sort
   * fields of its own.
   */
  sortAscending: string;
  sortDescending: string;
}

/**
 * The words of the range calendar a day filter shows under its typed boxes.
 * Month names, weekday initials and each day's spoken name come from `Intl` in
 * `locale`; only the sentences below are copy.
 */
export interface DataViewsDayCalendarCopy {
  /** BCP-47 tag the calendar names its months and days in. */
  locale: string;
  /** The calendar's accessible name, from the filter's own label ("Data"). */
  label(fieldLabel: string): string;
  /** Under the calendar while no day, or a whole period, is chosen. */
  pickStart: string;
  /** Under the calendar once the first day is chosen and the last is not. */
  pickEnd: string;
  /** The month/year caption's names — `UI_LABELS[locale].calendar`. */
  caption: CalendarLabels;
}

export interface DataViewsFiltersCopy {
  moreFilters(count: number): string;
  moreFiltersApplied(count: number, appliedCount: number): string;
  /**
   * The overflow control's own two words: the one ON the button, and the
   * heading of the sheet it opens. `moreFilters` is the accessible name and
   * counts; these are what the eye reads.
   */
  moreTriggerLabel: string;
  moreHeading: string;
  overflowNote: string;
  rangeEnd: string;
  rangeInvalid: string;
  /**
   * A day range includes BOTH endpoints, which a reader cannot tell from two
   * dates alone — and getting it wrong silently drops or adds a day's rows.
   */
  rangeInclusiveNote: string;
  /** The FROM half of a range, in the box itself. */
  rangeStart: string;
  /**
   * The day field's mask, which IS its placeholder — so the expected ORDER is
   * on screen before the first keystroke rather than discovered by getting it
   * wrong. `dd/mm/aaaa` is one locale's order and one locale's letters.
   */
  dayMask: string;
  /**
   * Under a day field holding eight digits that name no day (`31/02/2026`).
   * Without it the field kept the previous filter and said nothing, so the
   * list read like an answer to a date nobody could have meant (FUT-4144).
   */
  dayInvalid: string;
  /**
   * The range calendar under a day range's `De`/`Até` boxes (FUT-4144). Optional
   * so a host that builds its own copy keeps compiling; without it the calendar
   * speaks the en-US pack's words.
   */
  dayCalendar?: DataViewsDayCalendarCopy;
  /** Drop every applied filter, spelled out in the panel where there is room. */
  clearAllFilters: string;
  /**
   * The presets asked as a select, where the row is too narrow for them as
   * one line of equal parts (ADR 0190, FUT-4144). Optional: a host copy
   * without it gets the en-US pack's words.
   */
  presetSelect?: {
    /** The select's label. */
    label: string;
    /** The empty option: no preset — picking it clears an applied one. */
    none: string;
  };
  /** The day-range presets' labels, keyed by preset id. */
  rangePresets: Readonly<Record<string, string>>;
  scopesLabel: string;
  /** The slide-in panel, and the button that opens it. */
  panelTitle: string;
  /** Drop every applied filter. Two spellings: the bar has room for one word. */
  clear: string;
  clearAll: string;
  /**
   * Drop ONE named filter — a range pill or a multi-select chip alike.
   *
   * Named for the range because that is where it started; it is the same
   * sentence and the same job for every named filter control, and the
   * multi-select pills use it rather than spelling a second copy of it.
   */
  clearRange(label: string): string;
  /** The multi-select dropdowns this surface mounts. */
  allOption: string;
  optionSearchPlaceholder: string;
  optionsEmpty: string;
  /**
   * The heading over a dropdown's EXTRA toggles — the section below the option
   * list, not the list itself. It only appears when a pill supplies extras.
   */
  optionsHeading: string;
}

export interface DataViewsSelectionCopy {
  selectAllOnPage: string;
  clearSelection: string;
  selectAll: string;
  onThisPage(count: number): string;
  /**
   * The toolbar's count while rows are ticked: "1 selecionado". A plural, so a
   * function. Keep it SHORT: at 320 it shares line 1 with the clear button and
   * has about 118px — "20 itens selecionados" (135px) wrapped and stranded the
   * divider before it; "20 selecionados" fits.
   */
  selectedCount(count: number): string;
  /** One row's checkbox, which carries no visible label of its own. */
  selectRow: string;
  /**
   * The row's disclosure button, in its two states. It carries a glyph and no
   * text, so this pair IS the only name a screen reader ever reads for it.
   */
  expandRow: string;
  collapseRow: string;
}

export interface DataViewsNavCopy {
  mainView: string;
  defaultTag: string;
  /** The glyphs' names beside a view that is pinned, or shared with the team. */
  pinnedTag: string;
  sharedTag: string;
  viewOptions(viewName: string): string;
  emptyHint: string;
  setDefault: string;
  deleteView: string;
  unsavedChanges: string;
  label: string;
  update: string;
  save: string;
  /** Store the current state as a NEW view rather than over the applied one. */
  saveAs: string;
  /** Drop the unsaved changes and return to the applied view. */
  reset: string;
  /** The inline error when a view could not be refreshed or saved. */
  updateFailed: string;
  /** The dismiss on that failure's alert — a glyph with no visible label. */
  dismissError: string;
  /** The filter panel's back arrow — a glyph with no visible label. */
  goBack: string;
  /** The label in front of the page-size select. */
  pageSize: string;
  saveFailed: string;
  /** Reopen the save dialog over an existing view. */
  editView: string;
  pinToSidebar: string;
  shareWithTeam: string;
}

/** The search box on the toolbar, and the one inside the filter panel. */
export interface DataViewsSearchCopy {
  placeholder: string;
  /** The input's accessible name — it says what the term is matched against. */
  allColumnsLabel: string;
  /** The panel's keyword box, which commits on Enter rather than as you type. */
  keywordPlaceholder: string;
  /** The icon button that reveals the input on a narrow bar. */
  open: string;
  close: string;
  clear: string;
}

/** Every word this component family renders, in one object a host passes once. */
export interface DataViewsCopy {
  /**
   * The words of the components this surface RENDERS but does not own — the
   * saved-views menu, the confirm dialog behind a delete, the category pill.
   *
   * Here rather than threaded as props because this surface already carries a
   * copy context: a host mounting DataViews should pass one object, not one per
   * leaf it never names. Each of those components still takes its own copy when
   * mounted standalone.
   */
  savedViewsMenu: SavedViewsLabels;
  confirmAction: ConfirmActionCopy;
  categorySelect: CategorySelectCopy;
  /**
   * The filter shell's own words. DataViews mounts three of its parts — the
   * panel, the keyword box and the numeric range field — so all five are on
   * screen; the range's two ends are `Mínimo`/`Máximo` rather than the day
   * range's `De`/`Até`, which is why this cannot be derived from `filters`.
   */
  tableFilter: TableFilterCopy;
  board: DataViewsBoardCopy;
  deleteView: DeleteViewCopy;
  manageViews: ManageViewsCopy;
  saveView: SaveViewCopy;
  columns: DataViewsColumnsCopy;
  display: DataViewsDisplayCopy;
  export: DataViewsExportCopy;
  grid: DataViewsGridCopy;
  filters: DataViewsFiltersCopy;
  selection: DataViewsSelectionCopy;
  nav: DataViewsNavCopy;
  search: DataViewsSearchCopy;
}
