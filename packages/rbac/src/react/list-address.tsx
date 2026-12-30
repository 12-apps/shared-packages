'use client';

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type JSX,
  type ReactNode,
} from 'react';

import { ListSearchProvider, useListSearch } from '@12-apps/app-shell/react/server-data-views';

/**
 * The lists' searches while the lists are off screen, where no address bar holds
 * them. A list is put back as it was only when it was left through one of the
 * package's own ways: a member opened from it, a role's holders, the other tab.
 */
export interface KeptSearches {
  saved: Map<string, string>;
  /** The list on screen is being left through one of those ways. */
  holding: boolean;
  /** How many lists are mounted: an app may keep one under the member it opened. */
  mounted: number;
  /** The tab on screen, or the last one that was: where the lists come back. */
  tab?: string;
}

export const createKeptSearches = (): KeptSearches => ({ saved: new Map(), holding: false, mounted: 0 });

/** Null where the address keeps them (a browser), and for a screen routed outside the surface. */
export const KeptSearchesContext = createContext<KeptSearches | null>(null);

/** `go`, telling the kept searches that the list comes back. With none kept, `go` itself. */
export function holdWhileAway<Go extends ((to: never) => void) | undefined>(
  kept: KeptSearches | null,
  go: Go,
): Go {
  if (!kept || !go) return go;
  return ((to: never) => {
    kept.holding = true;
    go(to);
  }) as Go;
}

/**
 * For the member screen: closing over a list that stayed mounted, the reader is
 * back on that list, so leaving it from there is a new way out, not the held one.
 */
export function useBackOnTheList(kept: KeptSearches | null): void {
  useEffect(
    () => () => {
      if (kept && kept.mounted > 0) kept.holding = false;
    },
    [kept],
  );
}

/** Puts a list's search back before the list draws (so nothing is read twice), then follows it. */
function Keeper({
  kept,
  name,
  children,
}: {
  kept: KeptSearches;
  name: string;
  children: ReactNode;
}): ReactNode {
  const [params, setParams] = useListSearch();
  const search = params.toString();
  // Read once: an effect that runs twice must find the same search to put back.
  const [back] = useState(() => kept.saved.get(name));
  const [ready, setReady] = useState(back === undefined);

  useLayoutEffect(() => {
    if (ready) return;
    setParams(new URLSearchParams(back));
    setReady(true);
  }, [ready, back, setParams]);
  useEffect(() => {
    if (!ready) return;
    kept.holding = false;
    kept.saved.set(name, search);
  }, [ready, kept, name, search]);
  useEffect(() => {
    kept.mounted += 1;
    return () => {
      kept.mounted -= 1;
      if (!kept.holding) kept.saved.delete(name);
    };
  }, [kept, name]);
  return ready ? children : null;
}

/** Goes around a list: what holds its page, filters and sort on this device. */
export function ListAddress({ name, children }: { name: string; children: ReactNode }): JSX.Element {
  const kept = useContext(KeptSearchesContext);
  return (
    <ListSearchProvider>
      {kept ? (
        <Keeper kept={kept} name={name}>
          {children}
        </Keeper>
      ) : (
        children
      )}
    </ListSearchProvider>
  );
}
