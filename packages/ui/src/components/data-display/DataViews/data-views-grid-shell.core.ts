/**
 * What the web and native grid shells share about filters and the layout
 * mirror: the filter-surface props, the open-control count, the inline bar's
 * visibility and the layout ⇄ view-state sync. No MUI, no DOM, no React
 * Native: each renderer's `data-views-grid-parts` imports these and keeps only
 * its own `useFilterOverflow` call, which measures with that renderer's layout.
 */
import { useEffect, useRef, useState } from "react";

import { togglePillValues } from "./data-views-grid-helpers.core";
import { toggleQuick } from "./data-views-overflow-fields";
import type {
  DataViewsLayout,
  FilterFieldConfig,
  QuickFilterConfig,
  RangeFieldConfig,
  RangeValue,
} from "./data-views-types";
import type { DataViewsController } from "./use-data-views-state.core";

/* ── Layout ⇄ view-state mirror ──────────────────────────────────────────── */

/**
 * Mirrors the LIVE layout back into the view state, so saving a view captures
 * the layout the user is actually looking at.
 *
 * Called from a component rendered INSIDE the layout provider, because only
 * something inside it can read the layout, and only the controller can write
 * the state. The `stored !== layout` guard is what makes it idempotent: `c` is
 * rebuilt on every render, so an unguarded effect here would patch → re-render
 * → patch.
 *
 * It re-fires when `stored` changes too, which is the case that matters after
 * applying a saved view: `appliedState` REPLACES the state, so a view saved
 * before layouts were captured clears `state.layout`, and the mirror puts the
 * current one back rather than leaving the next save with nothing to store.
 *
 * What it must NOT do is answer a stored layout that changed while the live
 * one did not: that is a saved view being applied, written into the state a
 * render before the provider shows it. Writing the live layout back there
 * undid the view, and the provider and the mirror took turns from then on
 * (FUT-9118). So it writes only when the live layout moved, or when the state
 * holds none.
 */
export function useLayoutStateSync<T extends Record<string, unknown>>(
  c: DataViewsController<T>,
  layout: DataViewsLayout,
): void {
  const stored = c.state.layout;
  const mirrored = useRef(layout);
  useEffect(() => {
    if (mirrored.current === layout && stored !== undefined) return;
    mirrored.current = layout;
    if (stored !== layout) c.patch({ layout });
    // `c` is intentionally out of the deps — see the guard above.
  }, [layout, stored]);
}

/* ── Filter surface ──────────────────────────────────────────────────────── */

/** The shared filter-surface props consumed by the inline bar, panel, and modal. */
export interface FilterSurfaceProps<T extends Record<string, unknown>> {
  testIdPrefix: string;
  search: string;
  hideSearch: boolean;
  fields: FilterFieldConfig<T>[];
  rangeFields: RangeFieldConfig<T>[];
  pills: Record<string, string[]>;
  ranges: Record<string, RangeValue>;
  onSearchChange: (value: string) => void;
  onTogglePill: (fieldId: string, value: string, checked: boolean) => void;
  onChangeRange: (fieldId: string, range: RangeValue) => void;
  onClearField: (fieldId: string) => void;
  onClearAll: () => void;
  /** Changes on every clear-all; the panel's controls are keyed on it. */
  clearKey: number;
  /** Press a quick chip (its field becomes `[value]`), or release the pressed one. */
  onToggleQuick: (quick: QuickFilterConfig) => void;
}

/**
 * What a shell's `useGridShellFilters` reads: grouped rather than positional,
 * since the list had grown past readability.
 */
export interface GridShellFiltersArgs<T extends Record<string, unknown>> {
  c: DataViewsController<T>;
  inlineFilters: boolean;
  fields: FilterFieldConfig<T>[];
  rangeFields: RangeFieldConfig<T>[];
  testIdPrefix: string;
  alwaysShowSearch: boolean;
  hideSearch: boolean;
  /** Is "Exportar" on the bar? Half the right cluster's cost when it is not. */
  hasExport: boolean;
  quickFilters: QuickFilterConfig[];
  /** Is the "N de N" counter on the bar? Priced at 0 when it is not. */
  showCounter: boolean;
}

/**
 * How many filter controls are open, and the handler each control calls. A
 * COUNT, not a flag: closing one popover by opening another overlaps, and a
 * boolean would unfreeze mid-handover. `frozen` is what the overflow ladder
 * holds its answer on.
 */
export function useOpenControls(): {
  frozen: boolean;
  onControlOpenChange: (open: boolean) => void;
} {
  const [openControls, setOpenControls] = useState(0);
  return {
    frozen: openControls > 0,
    onControlOpenChange: (open) =>
      setOpenControls((count) => Math.max(0, count + (open ? 1 : -1))),
  };
}

/** Is the inline filter bar drawn: inline filters on, and something to put on it. */
export function isInlineBarVisible<T extends Record<string, unknown>>({
  c,
  inlineFilters,
  fields,
  rangeFields,
  alwaysShowSearch,
  hideSearch,
  quickFilters,
}: GridShellFiltersArgs<T>): boolean {
  return (
    inlineFilters &&
    (alwaysShowSearch ||
      fields.length > 0 ||
      rangeFields.length > 0 ||
      quickFilters.length > 0 ||
      (!hideSearch && c.state.search !== ""))
  );
}

/** The filter-surface props and their mutation handlers, read off the controller. */
export function buildFilterSurfaceProps<T extends Record<string, unknown>>({
  c,
  fields,
  rangeFields,
  testIdPrefix,
  hideSearch,
}: GridShellFiltersArgs<T>): FilterSurfaceProps<T> {
  const { state } = c;
  return {
    testIdPrefix,
    search: state.search,
    hideSearch,
    fields,
    rangeFields,
    pills: state.pills,
    ranges: c.ranges,
    onSearchChange: (value) => c.patch({ search: value }),
    // Updater, never the render's `state` — see {@link DataViewStatePatch}.
    onTogglePill: (fieldId, value, checked) =>
      c.patch(({ pills }) => ({ pills: { ...pills, [fieldId]: togglePillValues(pills[fieldId], value, checked) } })),
    onChangeRange: (fieldId, range) => c.patch({ ranges: { ...c.ranges, [fieldId]: range } }),
    onClearField: (fieldId) => c.patch({ pills: { ...state.pills, [fieldId]: [] } }),
    onClearAll: c.clearFilters,
    clearKey: c.clearKey,
    onToggleQuick: (quick) => c.patch(({ pills }) => ({ pills: toggleQuick(pills, quick) })),
  };
}
