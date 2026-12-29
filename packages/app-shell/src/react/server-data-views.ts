/**
 * SERVER-MODE wiring for an admin list: the URL is the query.
 *
 * A `DataViewsGrid` in server mode does not filter or sort anything itself — it
 * EMITS a {@link DataViewQuery} whenever the operator changes a filter, the
 * sort or the page, and the host is expected to go and fetch that page. This
 * hook is the standard way to do that in a router-driven SPA: it maps the query
 * into search params and replaces them, and the page's query hook — keyed on
 * those params — re-fetches.
 *
 * Putting the state in the URL rather than in component state is what makes a
 * filtered list linkable, reloadable and back-button-able, which is most of what
 * separates an admin list somebody can work in from one they fight.
 *
 * Params the mapping does not OWN are preserved; an owned param whose value
 * cleared is removed, so a dropped filter does not linger in the URL.
 *
 * ## One import for every device
 *
 * `@12-apps/app-shell/react/server-data-views` is the entry a list drawn on the
 * web and on React Native imports all of this from: the lists of
 * `@12-apps/rbac` (FUT-7306) and `@12-apps/discounts` (FUT-7310) do. Under
 * `react-native` it resolves `./server-data-views.native`, where the search is
 * kept in memory. {@link useListSearch} reads it back on both, and
 * {@link ListSearchProvider} goes around the list on both.
 */
import { useRef, type ReactNode } from 'react';
import { useHref, useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import type { DataViewServer } from '@12-apps/ui/data-display/DataViews';

import { stripTrailingSlashes } from '../core/paths';

import { useServerDataViewsAt, type ServerDataViewsInput, type SetListSearch } from './server-data-views-core';

export type { ServerDataViewsInput, SetListSearch } from './server-data-views-core';

/**
 * The router's search as of the latest render, read when a held query fires.
 *
 * The grid does not echo a URL change back (a search box of the host's own,
 * back/forward), so `lastSearch` only knows what the GRID last emitted. A
 * filter picked right after the host's box wrote `q=` therefore looks like a
 * search change and is held on the timer, carrying the grid's older search.
 * This ref is how the timer learns that the URL moved on since it was armed,
 * under a memory router too, where `window.location` never moves.
 */
function useRouterSearch(): { readonly current: string } {
  const { search } = useLocation();
  const ref = useRef(search);
  ref.current = search;
  return ref;
}

/**
 * The search a list reads its page, filters and sort from, and the way another
 * control of the page writes it. On the web: the router's search params.
 */
export function useListSearch(): [URLSearchParams, SetListSearch] {
  return useSearchParams();
}

/**
 * Goes around a list that is drawn on every device. On the web the address
 * already holds the search, so it draws its children and nothing else; on
 * React Native it is what holds it.
 */
export function ListSearchProvider({ children }: { children: ReactNode }): ReactNode {
  return children;
}

export function useServerDataViews(input: ServerDataViewsInput): DataViewServer {
  const navigate = useNavigate();
  /**
   * The router's basename, read from the ROUTER rather than from the bundler.
   *
   * `useHref('/')` resolves the app's root through whatever basename the
   * `RouterProvider` was given, so this works for a router mounted under a path
   * and for one at the origin alike. The alternative — reading the bundler's
   * configured base — is a second source for the same fact that only agrees
   * while the two are configured identically, and it makes the module
   * unloadable outside that bundler.
   */
  const basename = stripTrailingSlashes(useHref('/'));
  const routerSearch = useRouterSearch();

  return useServerDataViewsAt(
    {
      live: () => window.location.search,
      rendered: () => routerSearch.current,
      // The live PATH too, for the same reason as the live search — and it is
      // `setSearchParams` that made this necessary: it rebuilds the URL on the
      // router's pathname, which can still be the one the app just left. That
      // is invisible while every writer sits on one constant path, and stops
      // being invisible the moment a list gains a detail route: a debounced
      // filter landing just after the editor closed puts the record back in the
      // URL with the list on screen.
      replace: (search) =>
        void navigate(`${livePathname(basename)}${search ? `?${search}` : ''}`, { replace: true }),
    },
    input,
  );
}

/** The live path as the ROUTER spells it — i.e. with the basename removed. */
function livePathname(basename: string): string {
  const path = window.location.pathname;
  return basename && path.startsWith(basename) ? path.slice(basename.length) || '/' : path;
}
