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
  /** Until when an unmount still counts as that leaving, in epoch milliseconds. */
  heldUntil: number;
  /** How many lists are mounted: an app may keep one under the member it opened. */
  mounted: number;
  /** The tab on screen, or the last one that was: where the lists come back. */
  tab?: string;
}

export const createKeptSearches = (): KeptSearches => ({
  saved: new Map(),
  holding: false,
  heldUntil: 0,
  mounted: 0,
});

/**
 * How long an app's navigation may take to unmount the list it leaves, its
 * transition included. A list still mounted after that stayed under the screen
 * it opened, so what unmounts it later is another way out.
 */
const LEAVING_MS = 1_000;

/** Whether the list unmounting now does so because it was left through a held way. */
function leavesHeld(kept: KeptSearches): boolean {
  kept.holding = kept.holding && Date.now() <= kept.heldUntil;
  return kept.holding;
}

/**
 * The tab the lists open on: the one they were left on, when they come back.
 * An app that comes in anew finds nothing kept, the search of the other tab included.
 */
export function tabToOpen(kept: KeptSearches | null): string | undefined {
  if (!kept || kept.holding) return kept?.tab;
  kept.saved.clear();
  return undefined;
}

/** Null where the address keeps them (a browser), and for a screen routed outside the surface. */
export const KeptSearchesContext = createContext<KeptSearches | null>(null);

/**
 * `go`, telling the kept searches that the list comes back. With none kept, `go` itself.
 * `within` is how long the list may take to unmount: no limit where nothing can keep it mounted.
 */
export function holdWhileAway<Go extends ((to: never) => void) | undefined>(
  kept: KeptSearches | null,
  go: Go,
  within: number = LEAVING_MS,
): Go {
  if (!kept || !go) return go;
  return ((to: never) => {
    kept.holding = true;
    kept.heldUntil = Date.now() + within;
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
      if (!leavesHeld(kept)) kept.saved.delete(name);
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
