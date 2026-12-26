import type { PlanLock } from '../network-team/plan-locked-read';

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
  /**
   * A chain read the network's plan refuses (FUT-8315 F2). Absent, every
   * refused read is a failed one, with its retry.
   */
  planLock?: StoreChainPlanLock;
}

/**
 * How a host tells its plan's refusal from a failure, and offers the plan:
 * the network's one {@link PlanLock}. The screens draw a locked "Da rede" with
 * one action, and only that action's tap offers the plan.
 */
export type StoreChainPlanLock<Prompt = unknown> = PlanLock<Prompt>;

export function storeName(snapshot: StoreChainSnapshot): string {
  return snapshot.places.find((place) => place.id === snapshot.storeId)?.name ?? '';
}
