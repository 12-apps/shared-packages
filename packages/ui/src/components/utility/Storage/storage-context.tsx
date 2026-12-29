import * as React from 'react';

import { guardStorage, type FollowedStorage, type UiStorage } from './Storage.base';

/**
 * The binding a host mounted, shared by the web and the native build: it is
 * plain React, so both compile this one file. Each build passes its own
 * default for a tree with no provider.
 */
const StorageContext = React.createContext<FollowedStorage | null>(null);

export interface StorageProviderProps {
  /** The host's store. Every call is guarded: one that throws reads `null` and writes nothing. */
  binding: UiStorage;
  children?: React.ReactNode;
}

/** Binds the screens below to the host's own store. Mount it once, above them. */
export function StorageProvider({ binding, children }: StorageProviderProps): React.JSX.Element {
  const guarded = React.useMemo(() => guardStorage(() => binding), [binding]);
  return <StorageContext.Provider value={guarded}>{children}</StorageContext.Provider>;
}

/** The bound store, or `fallback` when no provider is mounted. */
export function useBoundStorage(fallback: FollowedStorage): FollowedStorage {
  return React.useContext(StorageContext) ?? fallback;
}
