import { useEffect, useMemo, useRef } from "react";

import { isDevelopment, resolveScope, useScopeConfigChecks, type ScopeConfig } from "./data-views-scopes.core";
import type { DataViewState, DataViewStatePatch, FilterFieldConfig } from "./data-views-types";

/**
 * SCOPE PICKS: more than one active scope, for a table whose filter pill is
 * bound to its scopes (`FilterFieldConfig.bindsScopes`, FUT-8568).
 *
 * One selection, two controls. The state stores the picked scope ids and nothing
 * else; the bound pill's selection is a PROJECTION of them (see
 * `projectBoundPill`), so the pill and the tabs cannot disagree. None picked is
 * the first declared scope, one is that tab, two or more light no tab and the
 * pill names them.
 *
 * A table with no bound pill goes through the same functions and gets what it
 * always got: the state itself, and the one resolved `scope`.
 */

type Fields<T extends Record<string, unknown>> = Pick<FilterFieldConfig<T>, "id" | "bindsScopes" | "options">[];

/** The id of the filter field bound to the scopes, or `undefined` when none is. */
export function boundFieldId(fields: { id: string; bindsScopes?: true | undefined }[]): string | undefined {
  return fields.find((field) => field.bindsScopes)?.id;
}

/** The scope ids a state stores, whichever of its two keys holds them. */
export function storedScopes(state: Pick<DataViewState, "scope" | "scopes">): string[] {
  return state.scopes ?? (state.scope === undefined ? [] : [state.scope]);
}

/**
 * The picked scopes: in the declared order, once each, without the first one
 * (which is "all", so picking it is picking none) and without any id the table
 * no longer declares. Dropped when it READS, as `resolveScope` does and for its
 * reason: the stored view is not rewritten.
 */
export function scopePicks(scopes: ScopeConfig[], state: Pick<DataViewState, "scope" | "scopes">): string[] {
  const stored = storedScopes(state);
  return scopes
    .slice(1)
    .map((scope) => scope.id)
    .filter((id) => stored.includes(id));
}

/** `state` with these picks stored: one in `scope`, as every view saved before; several in `scopes`. */
export function stateWithPicks(scopes: ScopeConfig[], state: DataViewState, picks: string[]): DataViewState {
  const { scope: _scope, scopes: _scopes, ...rest } = state;
  const next = scopePicks(scopes, { scopes: picks });
  if (next.length === 0) return rest;
  return next.length === 1 ? { ...rest, scope: next[0] } : { ...rest, scopes: next };
}

/**
 * `change` merged over `prev`. The two scope keys are ONE value: a change that
 * carries either replaces both, or a URL with one scope would merge under a
 * stored list and lose to it.
 */
export function mergeState(prev: DataViewState, change: Partial<DataViewState>): DataViewState {
  const several = prev.scopes !== undefined || change.scopes !== undefined;
  if (!several || !("scope" in change || "scopes" in change)) return { ...prev, ...change };
  const { scope: _scope, scopes: _scopes, ...rest } = prev;
  return { ...rest, ...change };
}

/** What the scopes say about a state, for the query, the rows and the strip. */
export interface ScopeReading {
  /** The state the query is built from: the bound pill never travels in `pills`. */
  state: DataViewState;
  /** The query's scope part: `scope`, `scopes`, or no key at all. */
  part: { scope?: string; scopes?: string[] };
  /** The lit tab: `null` when several scopes light none, `undefined` with no scopes. */
  tab: string | null | undefined;
  /** The state names a scope the table does not declare. */
  unknown: boolean;
}

/** The lit tab for these picks. */
function litTab(scopes: ScopeConfig[], picks: string[]): string | null | undefined {
  return picks.length > 1 ? null : (picks[0] ?? scopes[0]?.id);
}

/** `state` without the bound pill's own key, which a view saved before the opt-in may hold. */
function withoutPill(state: DataViewState, boundId: string): DataViewState {
  if (!(boundId in state.pills)) return state;
  const { [boundId]: _bound, ...pills } = state.pills;
  return { ...state, pills };
}

/** Read a state's scopes. Opted out (`boundId` undefined), exactly the one resolved scope. */
export function readScopes(scopes: ScopeConfig[], boundId: string | undefined, state: DataViewState): ScopeReading {
  if (boundId === undefined) {
    const tab = resolveScope(scopes, state.scope);
    const unknown = state.scope !== undefined && tab !== state.scope;
    return { state, part: tab === undefined ? {} : { scope: tab }, tab, unknown };
  }
  const picks = scopePicks(scopes, state);
  const unknown = storedScopes(state).some((id) => !scopes.some((scope) => scope.id === id));
  return { state: withoutPill(state, boundId), part: { scopes: picks }, tab: litTab(scopes, picks), unknown };
}

/**
 * What a state or a URL slice READS as, for comparing two of them: the picks,
 * whichever key or unknown id stored them, and no key of the bound pill's own.
 * A one-scope table stored `scope: "all"`, which a bound one never writes back,
 * so comparing the stored ids calls the same view changed. Opted out, the slice
 * itself.
 */
export function asRead<S extends Pick<DataViewState, "pills" | "scope" | "scopes">>(
  scopes: ScopeConfig[],
  boundId: string | undefined,
  slice: S,
): S {
  if (boundId === undefined) return slice;
  const { [boundId]: _bound, ...pills } = slice.pills ?? {};
  return { ...slice, pills, scope: undefined, scopes: scopePicks(scopes, slice) };
}

/** `state` as the filter controls see it: the picks are the bound pill's selection. */
function projectBoundPill(scopes: ScopeConfig[], boundId: string, state: DataViewState): DataViewState {
  return { ...state, pills: { ...state.pills, [boundId]: scopePicks(scopes, state) } };
}

/**
 * A patch from any filter control, applied to a table with a bound pill: what it
 * writes to that pill goes to the scopes. A patch that leaves the picks as they
 * were leaves the stored ids alone, so typing a search never rewrites a view.
 */
export function patchBoundState(
  scopes: ScopeConfig[],
  boundId: string,
  prev: DataViewState,
  next: DataViewStatePatch,
): DataViewState {
  const change = typeof next === "function" ? next(projectBoundPill(scopes, boundId, prev)) : next;
  const merged = mergeState(prev, change);
  if (change.pills === undefined) return merged;
  const picks = scopePicks(scopes, { scopes: change.pills[boundId] ?? [] });
  const stripped = withoutPill(merged, boundId);
  return picks.join() === scopePicks(scopes, prev).join() ? stripped : stateWithPicks(scopes, stripped, picks);
}

/**
 * Reject a bound pill that cannot say what the tabs say: its option values must
 * be the declared scopes after the first, and only one pill may be bound. In
 * development only, for the reason `assertNoScopePillOverlap` gives.
 */
export function assertBoundPill<T extends Record<string, unknown>>(scopes: ScopeConfig[], fields: Fields<T>): void {
  const bound = fields.filter((field) => field.bindsScopes);
  const field = bound[0];
  if (!field || !isDevelopment()) return;
  if (bound.length > 1) {
    throw new Error(`DataViews: only one field may set \`bindsScopes\` (found ${bound.map(({ id }) => id).join(", ")}).`);
  }
  const wanted = scopes.slice(1).map((scope) => scope.id);
  const values = field.options.map((option) => option.value);
  const wrong = [...values.filter((id) => !wanted.includes(id)), ...wanted.filter((id) => !values.includes(id))];
  if (wrong.length === 0) return;
  throw new Error(
    `DataViews: the field "${field.id}" sets \`bindsScopes\`, so its option values must be the ` +
      `declared scopes after the first (${wanted.join(", ")}). These are on one side only: ${wrong.join(", ")}.`,
  );
}

/** What {@link useBoundScopes} hands the state hook. */
interface BoundScopes {
  /** The bound pill's field id, when the table opted in. */
  boundId: string | undefined;
  /** The state's scopes, and the state the query is built from. */
  reading: ScopeReading;
  /** The state the filter controls read. */
  shown: DataViewState;
  /** Reads the scopes of any other state the same way. */
  read: (state: DataViewState) => ScopeReading;
  /** How a patch lands when a pill is bound; `undefined` keeps the plain merge. */
  apply: ((prev: DataViewState, next: DataViewStatePatch) => DataViewState) | undefined;
}

/**
 * The scopes of a table that may have bound a pill to them. Keyed on the
 * declared ids, because hosts pass the scopes as an inline literal. Also runs the
 * scopes' configuration checks, where a bound pill is the overlap guard's one
 * exception.
 */
export function useBoundScopes<T extends Record<string, unknown>>(
  scopes: ScopeConfig[],
  fields: FilterFieldConfig<T>[],
  state: DataViewState,
  { scopeFieldId, hasServer }: { scopeFieldId: string | undefined; hasServer: boolean },
): BoundScopes {
  const unboundIds = fields.filter((field) => !field.bindsScopes).map((field) => field.id);
  useScopeConfigChecks(scopes, unboundIds, scopeFieldId, hasServer);
  const ids = scopes.map((scope) => scope.id).join();
  const values = fields.map((field) => (field.bindsScopes ? field.options.map(({ value }) => value).join() : "")).join("|");
  useMemo(() => assertBoundPill(scopes, fields), [ids, values]);
  const boundId = boundFieldId(fields);
  return useMemo(
    () => ({
      boundId,
      reading: readScopes(scopes, boundId, state),
      shown: boundId === undefined ? state : projectBoundPill(scopes, boundId, state),
      read: (from: DataViewState) => readScopes(scopes, boundId, from),
      apply:
        boundId === undefined
          ? undefined
          : (prev: DataViewState, next: DataViewStatePatch) => patchBoundState(scopes, boundId, prev, next),
    }),
    [ids, boundId, state],
  );
}

/**
 * Selecting a scope with its tab: record it, then DROP the selection.
 *
 * A scope change renders a different result set. A selection that survived it
 * would let a bulk action run against rows the user can no longer see — the
 * same reason changing any other part of the query clears it. With a bound pill
 * the tab writes that pill: its one value, or nothing for the first scope.
 */
function makeSetScope(
  scopes: ScopeConfig[],
  boundId: string | undefined,
  patch: (next: DataViewStatePatch) => void,
  clearSelection: () => void,
): (id: string) => void {
  return (id) => {
    if (boundId === undefined) patch({ scope: id });
    else patch(({ pills }) => ({ pills: { ...pills, [boundId]: id === scopes[0]?.id ? [] : [id] } }));
    clearSelection();
  };
}

/**
 * Drop the row selection when the bound pill, or the URL, changes the scopes:
 * the rule a tab follows in {@link makeSetScope}. Never fires for a table that
 * did not opt in, whose reading carries no `scopes`.
 */
function useClearOnPicks(picks: string[] | undefined, clearSelection: () => void): void {
  const key = picks?.join();
  const last = useRef(key);
  useEffect(() => {
    if (last.current === key) return;
    last.current = key;
    clearSelection();
    // Only a change of picks clears; `clearSelection` is read when it fires.
  }, [key]);
}

/** What the scope strip reads and calls; see the same keys on `DataViewsController`. */
interface ScopeControls {
  scope: string | undefined;
  scopeTab: string | null | undefined;
  setScope: (id: string) => void;
}

/** The strip's controls, with the row selection dropped on every change of scopes. */
export function useScopeControls(
  scopes: ScopeConfig[],
  { boundId, reading }: Pick<BoundScopes, "boundId" | "reading">,
  patch: (next: DataViewStatePatch) => void,
  clearSelection: () => void,
): ScopeControls {
  useClearOnPicks(reading.part.scopes, clearSelection);
  return {
    scope: reading.tab ?? undefined,
    scopeTab: reading.tab,
    setScope: makeSetScope(scopes, boundId, patch, clearSelection),
  };
}
