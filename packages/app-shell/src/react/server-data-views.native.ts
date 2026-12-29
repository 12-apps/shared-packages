/**
 * `@12-apps/app-shell/react/server-data-views` on React Native (FUT-7307): the
 * web's names and rules, with the list's search kept in memory.
 *
 * An app has no address bar, so nothing holds a query string for the list. The
 * nearest {@link ListSearchProvider} does, as the same kind of string the web
 * writes: a list reads its page and filters from {@link useListSearch} and
 * sends them to the server exactly as it does in a browser.
 *
 * One provider per list. Two lists under one provider would write each other's
 * `q` and `page`. The search lasts as long as the provider is mounted: put it
 * around the screen, above whatever goes away while the rows load.
 *
 * React Native's `URLSearchParams` cannot be copied with
 * `new URLSearchParams(other)`, which loses every param and adds a junk one. A
 * function handed to the setter gets params of its own: change those and return
 * them.
 */
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import type { DataViewServer } from '@12-apps/ui/data-display/DataViews';

import { useServerDataViewsAt, type ServerDataViewsInput, type SetListSearch } from './server-data-views-core';

export type { ServerDataViewsInput, SetListSearch } from './server-data-views-core';

/** The search one list is on, as the query string `URLSearchParams` writes (no `?`). */
interface ListSearchStore {
  read: () => string;
  write: (search: string) => void;
  subscribe: (listener: () => void) => () => void;
}

function createListSearchStore(): ListSearchStore {
  let search = '';
  const listeners = new Set<() => void>();
  return {
    read: () => search,
    write: (next) => {
      search = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const ListSearchContext = createContext<ListSearchStore | null>(null);

/** The nearest provider's store. A list with none would keep no filter and say nothing, so it throws. */
function useListSearchStore(hook: string): ListSearchStore {
  const store = useContext(ListSearchContext);
  if (store === null) {
    throw new Error(
      `${hook}: no ListSearchProvider above this list. On React Native there is no address bar to keep ` +
        'its filters in: wrap the screen in ListSearchProvider from @12-apps/app-shell/react/server-data-views.',
    );
  }
  return store;
}

/** Holds one list's search for as long as it is mounted. */
export function ListSearchProvider({ children }: { children: ReactNode }): ReactNode {
  const [store] = useState(createListSearchStore);
  return createElement(ListSearchContext.Provider, { value: store }, children);
}

/**
 * The search a list reads its page, filters and sort from, and the way another
 * control of the page writes it. `replace` means nothing here: there is no
 * history to add an entry to.
 */
export function useListSearch(): [URLSearchParams, SetListSearch] {
  const store = useListSearchStore('useListSearch');
  const search = useSyncExternalStore(store.subscribe, store.read, store.read);
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const setParams = useCallback<SetListSearch>(
    (next) => {
      const wanted = typeof next === 'function' ? next(new URLSearchParams(store.read())) : next;
      store.write(wanted.toString());
    },
    [store],
  );
  return [params, setParams];
}

export function useServerDataViews(input: ServerDataViewsInput): DataViewServer {
  const { read, write } = useListSearchStore('useServerDataViews');
  // One value, so the search as of now and as of the latest render are the same.
  return useServerDataViewsAt({ live: read, rendered: read, replace: write }, input);
}
