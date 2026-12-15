import { memoryStorage, type UiStorage } from './Storage.base';
import { useBoundStorage } from './storage-context';

/**
 * The native default: a map that lives as long as the process. React Native
 * has no synchronous store of its own, so a value outlives a restart only when
 * the host binds one (`StorageProvider`), such as an MMKV instance.
 */
const processStorage = memoryStorage();

/**
 * The store a screen keeps small values in: the host's, when a
 * `StorageProvider` is mounted above, else one that lasts the process.
 * Synchronous, and it never throws.
 */
export function useStorage(): UiStorage {
  return useBoundStorage(processStorage);
}

export { StorageProvider } from './storage-context';
export type { StorageProviderProps } from './storage-context';
export type { UiStorage } from './Storage.base';
