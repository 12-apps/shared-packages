import { guardStorage, type UiStorage } from './Storage.base';
import { useBoundStorage } from './storage-context';

/**
 * The web default: the browser's `localStorage`, read on every call and
 * guarded, so private mode, a full quota or a page with no storage reads
 * `null` and writes nothing instead of throwing.
 */
const browserStorage = guardStorage(() => globalThis.localStorage);

/**
 * The store a screen keeps small values in across reloads: the host's, when a
 * `StorageProvider` is mounted above, else the browser's `localStorage`.
 * Synchronous, and it never throws.
 */
export function useStorage(): UiStorage {
  return useBoundStorage(browserStorage);
}

export { StorageProvider } from './storage-context';
export type { StorageProviderProps } from './storage-context';
export type { UiStorage } from './Storage.base';
