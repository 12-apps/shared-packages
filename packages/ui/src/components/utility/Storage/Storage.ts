import { guardStorage, type FollowedStorage } from './Storage.base';
import { useBoundStorage } from './storage-context';

/** A write another tab made, or its `clear()`: the browser tells every tab but the one that wrote. */
const otherTabs: FollowedStorage['subscribe'] = (key, onChange) => {
  const hear = (event: StorageEvent) => {
    if (event.storageArea === globalThis.localStorage && (event.key === key || event.key === null)) onChange(event.newValue);
  };
  globalThis.addEventListener('storage', hear);
  return () => globalThis.removeEventListener('storage', hear);
};

/**
 * The web default: the browser's `localStorage`, read on every call and
 * guarded, so private mode, a full quota or a page with no storage reads
 * `null` and writes nothing instead of throwing.
 */
const browserStorage = guardStorage(() => globalThis.localStorage, otherTabs);

/**
 * The store a screen keeps small values in across reloads: the host's, when a
 * `StorageProvider` is mounted above, else the browser's `localStorage`.
 * Synchronous, and it never throws.
 */
export function useStorage(): FollowedStorage {
  return useBoundStorage(browserStorage);
}

export { StorageProvider } from './storage-context';
export type { StorageProviderProps } from './storage-context';
export type { FollowedStorage, StorageListener, UiStorage } from './Storage.base';
