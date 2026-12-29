import { guardStorage, memoryStorage, type FollowedStorage } from './Storage.base';
import { StorageProvider as SharedProvider, useBoundStorage } from './storage-context';
import { seenThrough } from '../../../platform/inline-level';

/**
 * The native default: a map that lives as long as the process. React Native
 * has no synchronous store of its own, so a value outlives a restart only when
 * the host binds one (`StorageProvider`), such as an MMKV instance.
 */
const kept = memoryStorage();
const processStorage = guardStorage(() => kept);

/**
 * The store a screen keeps small values in: the host's, when a
 * `StorageProvider` is mounted above, else one that lasts the process.
 * Synchronous, and it never throws.
 */
export function useStorage(): FollowedStorage {
  return useBoundStorage(processStorage);
}

/** The shared `StorageProvider`, with what only the native build reads of it. */
export const StorageProvider = Object.assign(SharedProvider, { inlineLevel: seenThrough });

export type { StorageProviderProps } from './storage-context';
export type { FollowedStorage, StorageListener, UiStorage } from './Storage.base';
