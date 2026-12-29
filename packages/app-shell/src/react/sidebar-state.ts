/**
 * A shell's collapsible nav in the browser: `./sidebar-state-core`'s hooks over
 * `localStorage`, whatever `StorageProvider` is mounted above. An operator's
 * saved nav is already there, under the same key.
 */
import { useCollapsedSectionsIn, useSidebarRailIn, type SidebarStore } from './sidebar-state-core';

export { sidebarPanelBg, sidebarStorageKey } from './sidebar-state-core';

/** Read per call: a server render has no `window`, and private mode throws on the property itself. */
const browserStore: SidebarStore = {
  read: (key) => (typeof window === 'undefined' ? null : window.localStorage.getItem(key)),
  write: (key, value) => {
    if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
  },
};

/** The persisted set of COLLAPSED section keys, and a toggle for one section. */
export function useCollapsedSections(
  storeKey: string | null,
): [Set<string>, (key: string) => void] {
  return useCollapsedSectionsIn(browserStore, storeKey);
}

/** The persisted icon-rail flag (the whole sidebar collapsed to icons), and a toggle for it. */
export function useSidebarRail(storeKey: string | null): [boolean, () => void] {
  return useSidebarRailIn(browserStore, storeKey);
}
