import * as React from 'react';

import type { UiTheme } from '../../../tokens/theme';

/** One portal's content, with the theme it was written under. */
export interface PortalEntry {
  node: React.ReactNode;
  theme: UiTheme;
}

export interface PortalStore {
  /** The host is a library modal's own, not one an app mounted. */
  ofModal: boolean;
  set: (key: string, entry: PortalEntry) => void;
  remove: (key: string) => void;
  subscribe: (listener: () => void) => () => void;
  entries: () => ReadonlyArray<readonly [string, PortalEntry]>;
  /** Something open that a way out (Back, Escape) closes before what is under it. Returns its removal. */
  addDismisser: (dismiss: () => void) => () => void;
  /** Closes the last one opened; false when nothing is open. */
  dismissTop: () => boolean;
  /** Hears every touch that starts under the host, after the views it started in. */
  onTouch: (listener: () => void) => () => void;
  touched: () => void;
}

/** A set of callbacks, each with its own removal. */
function callbacks(): { add: (listener: () => void) => () => void; all: Set<() => void> } {
  const all = new Set<() => void>();
  return {
    all,
    add: (listener) => {
      all.add(listener);
      return () => {
        all.delete(listener);
      };
    },
  };
}

/**
 * The portals a host draws, in the order they mounted. A store rather than host
 * state, so a portal's update renders the host's layer and never the app under it.
 */
export function createPortalStore({ ofModal = false }: { ofModal?: boolean } = {}): PortalStore {
  const byKey = new Map<string, PortalEntry>();
  const listeners = callbacks();
  const dismissers = callbacks();
  const touches = callbacks();
  let snapshot: ReadonlyArray<readonly [string, PortalEntry]> = [];
  const emit = (): void => {
    snapshot = [...byKey];
    listeners.all.forEach((listener) => listener());
  };
  return {
    ofModal,
    set: (key, entry) => {
      const previous = byKey.get(key);
      if (previous && previous.node === entry.node && previous.theme === entry.theme) return;
      byKey.set(key, entry);
      emit();
    },
    remove: (key) => {
      if (byKey.delete(key)) emit();
    },
    subscribe: listeners.add,
    entries: () => snapshot,
    addDismisser: dismissers.add,
    dismissTop: () => {
      const top = [...dismissers.all].pop();
      top?.();
      return top !== undefined;
    },
    onTouch: touches.add,
    touched: () => touches.all.forEach((listener) => listener()),
  };
}

export const PortalContext = React.createContext<PortalStore | null>(null);

/**
 * The content of a library modal, which cuts what is drawn past it: a notice
 * goes to the modal's host by itself. False again in the host's own layer,
 * where nothing is cut.
 */
export const CutByModalContext = React.createContext(false);

/**
 * The `zIndex` of what goes to a modal's host by itself. What the host draws has
 * none of its own (0): the lists, the tooltips and a caller's portals are over
 * the toasts, and the toasts over a notice, whichever opened first.
 */
export const HOSTED_LEVEL = { notice: -2, toasts: -1 } as const;
