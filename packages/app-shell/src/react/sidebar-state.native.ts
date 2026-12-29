/**
 * A shell's collapsible nav on React Native: the web's names, keys and entry
 * shape, kept in the store `useStorage` answers.
 *
 * A device has no synchronous store of its own, so with no `StorageProvider`
 * above it an operator's nav lasts until the app is closed. A host that wants it
 * kept binds one (an MMKV instance) around the shell.
 */
import { useMemo } from 'react';

import { alpha, type UiTheme } from '@12-apps/ui/tokens';
import { useStorage } from '@12-apps/ui/utility/Storage';

import { useCollapsedSectionsIn, useSidebarRailIn, type SidebarStore } from './sidebar-state-core';

export { sidebarStorageKey } from './sidebar-state-core';

/** The web's sidebar tint, from the renderer-neutral theme (`useUiTheme()`). */
export const sidebarPanelBg = (t: UiTheme): string => alpha(t.palette.primary.main, 0.04);

function useHostStore(): SidebarStore {
  const storage = useStorage();
  return useMemo(
    () => ({
      read: (key) => storage.getItem(key),
      write: (key, value) => storage.setItem(key, value),
    }),
    [storage],
  );
}

/** The persisted set of COLLAPSED section keys, and a toggle for one section. */
export function useCollapsedSections(
  storeKey: string | null,
): [Set<string>, (key: string) => void] {
  return useCollapsedSectionsIn(useHostStore(), storeKey);
}

/** The persisted icon-rail flag (the whole sidebar collapsed to icons), and a toggle for it. */
export function useSidebarRail(storeKey: string | null): [boolean, () => void] {
  return useSidebarRailIn(useHostStore(), storeKey);
}
