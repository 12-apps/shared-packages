/**
 * What a server-mode list does with a query the grid emits, wherever its
 * filters are kept: WHICH params it may touch, WHEN it writes them, and WHAT it
 * merges them into. One set of rules for every platform.
 *
 * Where the filters live is the caller's, behind {@link ListAddress}: the
 * browser's address on the web (`./server-data-views`), a store in memory on
 * React Native (`./server-data-views.native`). This file imports neither.
 */
import { useEffect, useRef } from 'react';

import type { DataViewQuery, DataViewServer } from '@12-apps/ui/data-display/DataViews';

export interface ServerDataViewsInput {
  /** Unpaginated total from the backend — drives the counter and page count. */
  totalCount: number;
  /** Current 1-based page. */
  page: number;
  /** Rows per page. */
  pageSize: number;
  /**
   * Map the table's {@link DataViewQuery} into backend search params.
   *
   * Return every param the table OWNS, using `undefined` for an inactive one so
   * it is REMOVED from the URL rather than left behind as `?type=`. An array
   * value is emitted as repeated params (`?key=a&key=b`), for lists whose
   * members may themselves contain a comma.
   */
  toParams: (query: DataViewQuery) => Record<string, string | string[] | undefined>;
  /** Debounce before pushing a changed SEARCH to the URL. Default 250ms. */
  debounceMs?: number;
}

/** Replaces the list's whole search: from params, or from a function of the current ones. */
export type SetListSearch = (
  next: URLSearchParams | ((current: URLSearchParams) => URLSearchParams),
  options?: { replace?: boolean },
) => void;

/** Where a list keeps its search, as a query string. */
export interface ListAddress {
  /** The search at this moment, whoever wrote it. */
  live: () => string;
  /**
   * The search as of the latest render. It differs from `live` only where the
   * two can move apart, as a memory router and the browser's address do.
   */
  rendered: () => string;
  /** Put `search` (with no `?`) in place of the one there. */
  replace: (search: string) => void;
}

/** The list's side of server mode, over the address its platform gives it. */
export function useServerDataViewsAt(address: ListAddress, input: ServerDataViewsInput): DataViewServer {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSearch = useRef<string | null>(null);

  // Cancel a pending debounce on unmount, so a late timer cannot replace the
  // params of a page that is no longer on screen.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const onQueryChange = (query: DataViewQuery): void => {
    // The search as it was when this query was emitted (see `rebase`).
    const armedAt = { live: address.live(), rendered: address.rendered() };
    const apply = (): void => {
      // Merge against the LIVE search. A debounced search commits from a
      // `setTimeout` scheduled BEFORE an interleaving update from another owner
      // of the same search (a row click writing `?view=`, a dialog writing
      // `?edit=`), and any snapshot taken at a render can lag that update.
      // Without it, clicking a row during the search debounce loses the
      // `?view=` a moment later, when the search commits its `?q=`.
      address.replace(mergeOwned(input.toParams, query, armedAt, address).toString());
    };

    // Only the free-text search debounces, because only it fires per keystroke.
    // A filter chip or a page number leaves the search text unchanged and so
    // applies SYNCHRONOUSLY — no timer, no wait. The empty-string baseline
    // covers the first emit too: without it the very first typed character
    // would skip the debounce and cost an extra request.
    const searchChanged = query.search !== (lastSearch.current ?? '');
    lastSearch.current = query.search;
    if (timer.current) clearTimeout(timer.current);
    if (searchChanged) {
      timer.current = setTimeout(apply, input.debounceMs ?? 250);
    } else {
      apply();
    }
  };

  return {
    totalCount: input.totalCount,
    page: input.page,
    pageSize: input.pageSize,
    onQueryChange,
  };
}

type ParamValue = string | string[] | undefined;

/** An owned param's values, normalised the way `apply` writes them. */
function written(value: ParamValue): string[] {
  if (value === undefined || value === '') return [];
  return Array.isArray(value) ? value : [value];
}

function sameValues(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((entry, index) => entry === right[index]);
}

/**
 * The value to write for one owned param: the query's, unless the query left it
 * as the URL had it when the query was emitted AND another writer has changed
 * it since. Then the newer URL value is kept: a held query never writes an
 * older search over a newer one, and still adds what the grid itself changed.
 */
function rebase(key: string, wanted: ParamValue, armedAt: URLSearchParams, now: URLSearchParams): ParamValue {
  const before = armedAt.getAll(key);
  const after = now.getAll(key);
  if (sameValues(written(wanted), before) && !sameValues(before, after)) return after;
  return wanted;
}

/** A search no person types, to tell which params `toParams` derives from the search. */
const OTHER_SEARCH = '\u2063';

/**
 * Whether the query's SEARCH was already the URL's when the query was emitted.
 *
 * Only such a query is rebased: it was held on the search timer although its
 * search did not change (the grid does not hear the host's own search box), and
 * its search is the older one. A search that really changed is written whole,
 * as typed: a new search resets the page, so its `page` must not be kept from
 * an entry another writer moved to during the hold. The search's params are
 * found from `toParams` itself, so no host names them.
 */
function searchWasInUrl(
  toParams: (query: DataViewQuery) => Record<string, ParamValue>,
  query: DataViewQuery,
  owned: Record<string, ParamValue>,
  armedAt: URLSearchParams,
): boolean {
  const other = toParams({ ...query, search: query.search === '' ? OTHER_SEARCH : '' });
  return [...new Set([...Object.keys(owned), ...Object.keys(other)])]
    .filter((key) => !sameValues(written(owned[key]), written(other[key])))
    .every((key) => sameValues(written(owned[key]), armedAt.getAll(key)));
}

/**
 * The live search's params with the owned ones written (rebased, see `searchWasInUrl`).
 *
 * `live` is where another writer shows first; under a memory router it never
 * moves, so there the search as of the latest render is the best reading of
 * what changed since the query was emitted.
 */
function mergeOwned(
  toParams: (query: DataViewQuery) => Record<string, ParamValue>,
  query: DataViewQuery,
  armedAt: { live: string; rendered: string },
  address: ListAddress,
): URLSearchParams {
  const owned = toParams(query);
  const live = address.live();
  const liveMoved = live !== armedAt.live;
  const before = new URLSearchParams(liveMoved ? armedAt.live : armedAt.rendered);
  const now = new URLSearchParams(liveMoved ? live : address.rendered());
  const rebased = searchWasInUrl(toParams, query, owned, before);
  const params = new URLSearchParams(live);
  for (const [key, wanted] of Object.entries(owned)) {
    const value = rebased ? rebase(key, wanted, before, now) : wanted;
    if (value === undefined || value === '' || value.length === 0) {
      params.delete(key);
    } else if (Array.isArray(value)) {
      params.delete(key);
      value.forEach((entry) => params.append(key, entry));
    } else {
      params.set(key, value);
    }
  }
  return params;
}
