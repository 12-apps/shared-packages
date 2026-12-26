'use client';

import { usePlanLockedRead, type PlanLockedData } from '../network-team/plan-locked-read';

import type { StoreChainOptions } from './options';
import type { StoreChainSnapshot } from './types';

/**
 * The chain read of a store's Equipe and Papéis, with the network's plan told
 * apart from a failure (FUT-8315 F2): the network's one plan-locked read
 * ({@link usePlanLockedRead}). A store with no chain options reads `null`.
 */
/** A store whose host wired no chain: in no network, as the read would say. */
const NO_CHAIN = { load: (): Promise<StoreChainSnapshot | null> => Promise.resolve(null) };

export function useChainRead(options: StoreChainOptions | undefined): {
  data: PlanLockedData<StoreChainSnapshot | null>;
  reload: () => Promise<void>;
} {
  return usePlanLockedRead(options?.port ?? NO_CHAIN, options?.planLock);
}
