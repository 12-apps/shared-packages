"use client";

import { useEffect, useRef } from "react";

import { mergeState, type ScopeReading } from "./data-views-scope-picks.core";
import type { DataViewQuery, DataViewServer, DataViewState, DataViewSyncState } from "./data-views-types";

/** The query a state asks for, on one page: what `onQueryChange` emits. */
function queryOf({ state, part }: ScopeReading, page: number, pageSize: number): DataViewQuery {
  return {
    search: state.search,
    pills: state.pills,
    ranges: state.ranges ?? {},
    sortBy: state.sortBy,
    // Spread rather than `scope: scope`: a table declaring no scopes must emit
    // a query with NO `scope` key at all, not one present-and-undefined that
    // every host would then have to know to ignore.
    ...part,
    page,
    pageSize,
  };
}

/**
 * The query the grid is currently SHOWING, kept as a value so a host control
 * (Exportar) can re-run it against the backend rather than reading the loaded
 * rows. Client mode has one page, and it is everything that matched.
 */
export function liveQuery(
  reading: ScopeReading,
  server: DataViewServer | undefined,
  matchedCount: number,
): DataViewQuery {
  return queryOf(reading, server?.page ?? 1, server?.pageSize ?? matchedCount);
}

/** One comparable string for the effective server query (the page aside). */
function serverQueryKey({ state, part }: ScopeReading): string {
  return JSON.stringify({
    q: state.search,
    pills: state.pills,
    ranges: state.ranges ?? {},
    sort: state.sortBy,
    // The RESOLVED scope or scopes, so a deep link naming a removed scope
    // re-fetches once for the fallback rather than looping on the stored id.
    ...part,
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
 * Computed from the state the merge runs over, in the effect beside it. The
 * mount's run arms the seeded key, which equals the first query (never emitted)
 * and is cleared by the next change, so it needs no guard.
 */
function useSyncedKey(
  state: DataViewState,
  syncState: DataViewSyncState | undefined,
  read: (state: DataViewState) => ScopeReading,
): { current: string | null } {
  const syncedKey = useRef<string | null>(null);
  useEffect(() => {
    const merged = read(mergeState(state, syncState ?? {}));
    // An unknown scope id falls back: the URL did not say the resolved one, so
    // the grid emits it and the backend gets an id it declares.
    if (merged.unknown) return;
    syncedKey.current = serverQueryKey(merged);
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
  syncState: DataViewSyncState | undefined,
  /** The table's scopes read off a state (see `readScopes`). */
  read: (state: DataViewState) => ScopeReading,
): {
  changePage: (page: number) => void;
} {
  const reading = read(state);
  const emit = (page: number): void => {
    if (!server) return;
    server.onQueryChange(queryOf(reading, page, server.pageSize));
  };
  const queryKey = server ? serverQueryKey(reading) : "";
  const syncedKey = useSyncedKey(state, syncState, read);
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

