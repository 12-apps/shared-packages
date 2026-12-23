import type { StoreChainCopy } from './copy';
import type { StoreChainPort, StoreChainSnapshot } from './types';

/** What a host wires to show the chain on a store's Equipe and Papéis. */
export interface StoreChainOptions {
  port: StoreChainPort;
  copy: StoreChainCopy;
  /** Ticked from the start in a new role ("see orders"). */
  defaultPermissions: readonly string[];
  /** The host's short floating message after an act. */
  notify: (message: string) => void;
}

export function storeName(snapshot: StoreChainSnapshot): string {
  return snapshot.places.find((place) => place.id === snapshot.storeId)?.name ?? '';
}
