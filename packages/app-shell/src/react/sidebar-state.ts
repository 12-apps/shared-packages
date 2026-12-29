/**
 * A shell's collapsible nav in the browser: `./sidebar-state-core`'s hooks over
 * `localStorage`, whatever `StorageProvider` is mounted above. An operator's
 * saved nav is already there, under the same key.
 */
import { alpha } from '@12-apps/ui/mui/styles';
import type { Theme } from '@12-apps/ui/mui/styles';

import { useCollapsedSectionsIn, useSidebarRailIn, type SidebarStore } from './sidebar-state-core';

export { sidebarStorageKey } from './sidebar-state-core';

/**
 * The subtle primary tint that separates the sidebar panel from the content
 * beside it. A function of the theme, so it follows a tenant's brand colour and
 * both colour-scheme modes instead of being a second hard-coded grey.
 */
export const sidebarPanelBg = (t: Theme): string => alpha(t.palette.primary.main, 0.04);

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
