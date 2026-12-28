/**
 * The saved-view chrome the "Exibir" panel brackets its tabs with, and the
 * handlers its views drill-down drives. Renderer-neutral, so the web and the
 * native panel read one contract; it used to live in the web panel, which the
 * web view-nav imported back (a type loop, cut here; ADR 0459).
 */
import type { SavedViewSummary } from "./data-views-types";

/** What the panel needs to drive the views without owning any of them. */
export interface ViewNavHandlers {
  views: SavedViewSummary[];
  activeViewId?: string | null;
  /** `null` selects the built-in view named by `copy.nav.mainView`. */
  onSelectView: (id: string | null) => void;
  onEditView: (view: SavedViewSummary) => void;
  onPatchView: (
    view: SavedViewSummary,
    changes: Partial<Pick<SavedViewSummary, "isDefault" | "pinned" | "shared">>,
  ) => void;
  onDeleteView: (view: SavedViewSummary) => void;
}

/** The saved-view chrome the panel brackets its tabs with, when a host supplies it. */
export interface DisplayPanelView {
  /** The applied view's name, or undefined for the built-in "Visão principal". */
  activeViewName?: string;
  /** True when the live state differs from the applied view (or from pristine). */
  dirty: boolean;
  /** Restore the applied view (or the pristine default) — discards local changes. */
  onReset: () => void;
  /** Persist the live state over the applied view. Absent ⇒ no update affordance. */
  onUpdate?: () => void;
  /** Persist the live state as a NEW view. */
  onSaveAs: () => void;
  /**
   * The saved views themselves, rendered INLINE in this panel's body when the
   * VISÃO header is opened — not as a dropdown of their own. The panel stays
   * data-free: the host owns the views and every mutation, this only decides
   * where they appear.
   */
  nav?: ViewNavHandlers;
}
