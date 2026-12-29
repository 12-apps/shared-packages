"use client";

import { type Dispatch, type SetStateAction, useState } from "react";

import { mergeState } from "./data-views-scope-picks.core";
import { type DataViewState, type DataViewStatePatch } from "./data-views-types";

/**
 * Add or remove one column id from the visible-columns list.
 *
 * Moved here with its only caller. A visible column is APPENDED rather than
 * restored to its original index, which is what makes re-showing a column put
 * it last — the behaviour the Exibir panel has always had.
 */
function nextVisibleColumns(current: string[], id: string, visible: boolean): string[] {
  const without = current.filter((colId) => colId !== id);
  return visible ? [...without, id] : without;
}

/** A patch merged over the state, the updater form reading the latest one. */
function applyPatch(prev: DataViewState, next: DataViewStatePatch): DataViewState {
  return mergeState(prev, typeof next === "function" ? next(prev) : next);
}

/**
 * The two ways a DataViews state is WRITTEN, spelled once.
 *
 * Both are `setState` with a shape — a whole-state patch, and the one column
 * toggle that has to merge into a list rather than replace a field. They sat
 * inline in `useDataViewsState`, which is permanently at the size gate's
 * ceiling; here they sit next to each other, where the fact that
 * `toggleColumn` is just a `patch` with a merge rule is visible.
 *
 * Extracted for the same reason `useSelection` was: that hook is a COMPOSITION
 * of the pieces below it, and every piece that can be named on its own leaves
 * it reading as what it assembles rather than as how each part works.
 */
export function useStateWriters(
  setState: Dispatch<SetStateAction<DataViewState>>,
  /** How a patch lands; a table with a pill bound to its scopes hands in its own. */
  apply: (prev: DataViewState, next: DataViewStatePatch) => DataViewState = applyPatch,
): {
  patch: (next: DataViewStatePatch) => void;
  toggleColumn: (id: string, visible: boolean) => void;
} {
  return {
    patch: (next) => setState((prev) => apply(prev, next)),
    toggleColumn: (id, visible) =>
      setState((prev) => ({
        ...prev,
        visibleColumns: nextVisibleColumns(prev.visibleColumns, id, visible),
      })),
  };
}

/**
 * "Limpar filtros", from ANY surface — the bar, the slide-in panel, the modal,
 * the empty state — plus a key that changes with every click of it.
 *
 * The filter controls are keyed on `clearKey`, so a clear remounts them. That
 * is what empties a field holding text the filter never applied: a refused day
 * (`31/02/2026`) under a range that was open already. Clearing `{}` to `{}`
 * changes no state, so nothing else would reach that field (FUT-4144).
 */
export function useClearFilters(patch: (next: DataViewStatePatch) => void): {
  clearKey: number;
  clearFilters: () => void;
} {
  const [clearKey, setClearKey] = useState(0);
  return {
    clearKey,
    clearFilters: () => {
      patch({ search: "", pills: {}, ranges: {} });
      setClearKey((n) => n + 1);
    },
  };
}
