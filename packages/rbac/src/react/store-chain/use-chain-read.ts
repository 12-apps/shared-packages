'use client';

import { useEffect, useMemo, useRef } from 'react';

import type { PlaceTree } from '../network-team/tree';
import { useNetworkLoad } from '../network-team/use-network-load';

import type { StoreChainOptions } from './options';
import type { StoreChainSnapshot } from './types';

/**
 * The chain read of a store's Equipe and Papéis, with the network's plan told
 * apart from a failure (FUT-8315 F2). A refusal the host's
 * {@link StoreChainOptions.planLock} names as the plan's is `locked`, carrying
 * the one act that offers the plan; nothing is offered until that act runs.
 */
type ChainRead =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'locked'; upsell: () => void }
  | { status: 'ready'; snapshot: StoreChainSnapshot | null; tree: PlaceTree };

/** A read the plan refused, as the network load carries it: no places, and the offer. */
interface Locked {
  places: readonly [];
  upsell: () => void;
}

type Answer = StoreChainSnapshot | Locked | null;

const NO_CHAIN = { load: (): Promise<Answer> => Promise.resolve(null) };

function isLocked(answer: Answer): answer is Locked {
  return answer !== null && 'upsell' in answer;
}

export function useChainRead(options: StoreChainOptions | undefined): {
  data: ChainRead;
  reload: () => Promise<void>;
} {
  const port = options?.port;
  // The lock is read at answer time, so a host that builds it inline on every
  // render does not make a new reader, and so a new read, each time.
  const lockRef = useRef(options?.planLock);
  useEffect(() => {
    lockRef.current = options?.planLock;
  });
  // One reader per port: the network load reads again when its port changes. A
  // failure the plan does not explain reaches the host's reporter (sp#1645).
  const reader = useMemo(() => {
    if (!port) return NO_CHAIN;
    return {
      onError: port.onError,
      load: async (): Promise<Answer> => {
        try {
          return await port.load();
        } catch (error) {
          const lock = lockRef.current;
          const prompt = lock ? lock.promptOf(error) : null;
          if (!lock || prompt === null) throw error;
          return { places: [], upsell: () => lock.requestUpsell(prompt) };
        }
      },
    };
  }, [port]);
  const { data, reload } = useNetworkLoad(reader);
  if (data.status !== 'ready') return { data, reload };
  const { snapshot, tree } = data;
  if (isLocked(snapshot)) return { data: { status: 'locked', upsell: snapshot.upsell }, reload };
  return { data: { status: 'ready', snapshot, tree }, reload };
}
