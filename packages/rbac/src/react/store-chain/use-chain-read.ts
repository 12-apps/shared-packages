'use client';

import { useMemo } from 'react';

import { usePlanLockedRead, type PlanLockedData } from '../network-team/plan-locked-read';
import { reportError } from '../network-team/report-error';
import { RbacHttpError } from '../transport';

import type { StoreChainOptions } from './options';
import type { StoreChainPort, StoreChainSnapshot } from './types';

/**
 * The chain read of a store's Equipe and Papéis, with the network's plan told
 * apart from a failure (FUT-8315 F2): the network's one plan-locked read
 * ({@link usePlanLockedRead}). A store with no chain options reads `null`.
 */
/** A store whose host wired no chain: in no network, as the read would say. */
const NO_CHAIN = { load: (): Promise<StoreChainSnapshot | null> => Promise.resolve(null) };

/** The plan's refusal is its upsell, never an incident, with or without a plan lock. */
function isPlanRefusal(error: unknown): boolean {
  return error instanceof RbacHttpError && error.status === 402;
}

/**
 * The port as the shared read sees it: a failed chain read reaches the host's
 * reporter once, as `store-chain-load` (FUT-9325). One wrapper per port, so
 * the read does not run again on every render.
 */
function withChainReport(port: StoreChainPort): StoreChainPort {
  const { onError } = port;
  if (!onError) return port;
  return {
    ...port,
    load: () => port.load(),
    onError: (error) => {
      if (isPlanRefusal(error)) return;
      reportError(onError, error, 'store-chain-load');
    },
  };
}

export function useChainRead(options: StoreChainOptions | undefined): {
  data: PlanLockedData<StoreChainSnapshot | null>;
  reload: () => Promise<void>;
} {
  const port = options?.port;
  const reported = useMemo(() => (port ? withChainReport(port) : NO_CHAIN), [port]);
  return usePlanLockedRead(reported, options?.planLock);
}
