import * as React from 'react';

import type { UiTheme } from '../../../tokens/theme';

/** One portal's content, with the theme it was written under. */
export interface PortalEntry {
  node: React.ReactNode;
  theme: UiTheme;
}

export interface PortalStore {
  set: (key: string, entry: PortalEntry) => void;
  remove: (key: string) => void;
  subscribe: (listener: () => void) => () => void;
  entries: () => ReadonlyArray<readonly [string, PortalEntry]>;
}

/**
 * The portals a host draws, in the order they mounted. A store rather than host
 * state, so a portal's update renders the host's layer and never the app under it.
 */
export function createPortalStore(): PortalStore {
  const byKey = new Map<string, PortalEntry>();
  const listeners = new Set<() => void>();
  let snapshot: ReadonlyArray<readonly [string, PortalEntry]> = [];
  const emit = (): void => {
    snapshot = [...byKey];
    listeners.forEach((listener) => listener());
  };
  return {
    set: (key, entry) => {
      const previous = byKey.get(key);
      if (previous && previous.node === entry.node && previous.theme === entry.theme) return;
      byKey.set(key, entry);
      emit();
    },
    remove: (key) => {
      if (byKey.delete(key)) emit();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    entries: () => snapshot,
  };
}

export const PortalContext = React.createContext<PortalStore | null>(null);
