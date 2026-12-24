"use client";

import { useEffect, useRef } from "react";

import { resolveScope } from "./data-views-scopes.core";
import type { ScopeConfig } from "./data-views-scopes.core";
import type { DataViewServer, DataViewState, DataViewSyncState } from "./data-views-types";

/** One comparable string for the effective server query (the page aside). */
function serverQueryKey(state: DataViewState, scope: string | undefined): string {
  return JSON.stringify({
    q: state.search,
    pills: state.pills,
    ranges: state.ranges ?? {},
    sort: state.sortBy,
    // The RESOLVED scope, so a deep link naming a removed scope re-fetches
    // once for the fallback rather than looping on the stored id.
    scope,
  });
}

/**
 * The query key a newly merged `syncState` will produce, armed for ONE emit.
 *
 * A `syncState` is the host's URL speaking: the host already fetches by it, so
 * the grid must not send it back through `onQueryChange`. Sending it back made
 * a second writer of the URL, whose debounced echo of an older value could land
 * after a newer write by the host's own control and undo it (FUT-8766: the team
 * screen's search box typed `NOVA`, and the grid's late echo put `zzz` back).
 * Computed from the state the merge runs over, in the effect beside it.
 */
function useSyncedKey(
  server: DataViewServer | undefined,
  state: DataViewState,
  syncState: DataViewSyncState | undefined,
  scopes: ScopeConfig[],
): { current: string | null } {
  const syncedKey = useRef<string | null>(null);
  const seenSync = useRef(syncState);
  useEffect(() => {
    if (seenSync.current === syncState) return;
    seenSync.current = syncState;
    if (!server || !syncState) return;
    const merged = { ...state, ...syncState };
    const resolved = resolveScope(scopes, merged.scope);
    // An unknown scope id falls back: the URL did not say the resolved one, so
    // the grid emits it and the backend gets an id it declares.
    if (merged.scope !== undefined && resolved !== merged.scope) return;
    syncedKey.current = serverQueryKey(merged, resolved);
    // Only a new `syncState` arms it; `state` is read as the merge sees it.
  }, [syncState]);
  return syncedKey;
}

/**
 * Server-mode wiring extracted from {@link useDataViewsState} (keeps it within
 * the size/complexity budget): re-fetch on every effective-query change (page
 * resets to 1) and expose `changePage` for the pagination control. Read the
 * latest `state`/`server` at fire time so an inline `server` object per render
 * doesn't loop the effect. A query change that only merging `syncState`
 * produced is not emitted (see {@link useSyncedKey}); a change made in the grid is.
 */
export function useServerQuery(
  server: DataViewServer | undefined,
  state: DataViewState,
  scope: string | undefined,
  syncState?: DataViewSyncState,
  scopes: ScopeConfig[] = [],
): {
  changePage: (page: number) => void;
} {
  const emit = (page: number): void => {
    if (!server) return;
    server.onQueryChange({
      search: state.search,
      pills: state.pills,
      ranges: state.ranges ?? {},
      sortBy: state.sortBy,
      // Spread rather than `scope: scope`: a table declaring no scopes must emit
      // a query with NO `scope` key at all, not one present-and-undefined that
      // every host would then have to know to ignore.
      ...(scope !== undefined ? { scope } : {}),
      page,
      pageSize: server.pageSize,
    });
  };
  const queryKey = server ? serverQueryKey(state, scope) : "";
  const syncedKey = useSyncedKey(server, state, syncState, scopes);
  const firstQuery = useRef(true);
  useEffect(() => {
    if (!server) return;
    if (firstQuery.current) {
      firstQuery.current = false;
      return;
    }
    const fromUrl = syncedKey.current === queryKey;
    syncedKey.current = null;
    if (fromUrl) return;
    emit(1);
    // Emit only when the query key changes; `emit` reads fresh state at fire time.
  }, [queryKey]);
  return { changePage: (page: number) => emit(page) };
}

/** The controller's server-mode derived fields (or client-mode defaults). */
export function serverDerived(
  server: DataViewServer | undefined,
  fallbackCount: number,
): { serverMode: boolean; serverPage: number; serverPageCount: number; serverTotalCount: number } {
  if (!server) {
    return { serverMode: false, serverPage: 1, serverPageCount: 1, serverTotalCount: fallbackCount };
  }
  return {
    serverMode: true,
    serverPage: server.page,
    serverPageCount: Math.max(1, Math.ceil(server.totalCount / server.pageSize)),
    serverTotalCount: server.totalCount,
  };
}

