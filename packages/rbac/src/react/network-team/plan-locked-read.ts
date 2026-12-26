'use client';

import { useEffect, useMemo, useRef } from 'react';

import type { PlaceTree } from './tree';
import type { NetworkErrorReporter, NetworkPlace } from './types';
import { useNetworkLoad } from './use-network-load';

/**
 * How a host tells its plan's refusal from a failure, and offers the plan
 * (FUT-8315). A screen draws its locked state with one action, and only that
 * action's tap calls {@link PlanLock.requestUpsell}: nothing opens on load.
 * The prompt is the host's own value; this package only hands it back.
 */
export interface PlanLock<Prompt = unknown> {
  /** The refused read as the plan's offer, or `null` when the refusal is not the plan's. */
  promptOf(error: unknown): Prompt | null;
  /** Opens the host's plan offer. Its dialog opens over the focused action, so focus returns to it. */
  requestUpsell(prompt: Prompt): void;
}

/**
 * A network read with the plan told apart from a failure: a refusal the
 * host's {@link PlanLock} names as the plan's is `locked`, carrying the one
 * act that offers the plan. The one read of the store's chain and of the
 * network's Equipe alike.
 */
export type PlanLockedData<Snapshot> =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'locked'; upsell: () => void }
  | { status: 'ready'; snapshot: Snapshot; tree: PlaceTree };

/** A read the plan refused, as the network load carries it: no places, and the offer. */
interface Locked {
  places: readonly [];
  upsell: () => void;
}

type Answer<Snapshot> = Snapshot | Locked;

function isLocked<Snapshot>(answer: Answer<Snapshot>): answer is Locked {
  return answer !== null && typeof answer === 'object' && 'upsell' in answer;
}

/**
 * Reads `port`, as {@link useNetworkLoad} does, with the plan's refusal as
 * `locked`. `enabled` false reads nothing.
 */
export function usePlanLockedRead<Snapshot extends { places: readonly NetworkPlace[] } | null>(
  port: { load(): Promise<Snapshot>; onError?: NetworkErrorReporter | undefined },
  planLock: PlanLock | undefined,
  enabled = true,
): { data: PlanLockedData<Snapshot>; reload: () => Promise<void>; retrying: boolean } {
  // The lock is read at answer time, so a host that builds it inline on every
  // render does not make a new reader, and so a new read, each time.
  const lockRef = useRef(planLock);
  useEffect(() => {
    lockRef.current = planLock;
  });
  // One reader per port: the network load reads again when its port changes. A
  // failure the plan does not explain reaches the host's reporter (sp#1645).
  const reader = useMemo(
    () => ({
      onError: port.onError,
      load: async (): Promise<Answer<Snapshot>> => {
        try {
          return await port.load();
        } catch (error) {
          const lock = lockRef.current;
          const prompt = lock ? lock.promptOf(error) : null;
          if (!lock || prompt === null) throw error;
          return { places: [], upsell: () => lock.requestUpsell(prompt) };
        }
      },
    }),
    [port],
  );
  const { data, reload, retrying } = useNetworkLoad(reader, enabled);
  if (data.status !== 'ready') return { data, reload, retrying };
  const { snapshot, tree } = data;
  if (isLocked(snapshot)) return { data: { status: 'locked', upsell: snapshot.upsell }, reload, retrying };
  return { data: { status: 'ready', snapshot, tree }, reload, retrying };
}
