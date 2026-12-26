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
 * How a host tells its plan's refusal from a failure, and offers the plan.
 * The screens draw a locked "Da rede" with one action, and only that action's
 * tap calls {@link StoreChainPlanLock.requestUpsell}: nothing opens on load.
 * The prompt is the host's own value; this package only hands it back.
 */
export interface StoreChainPlanLock<Prompt = unknown> {
  /** The refused read as the plan's offer, or `null` when the refusal is not the plan's. */
  promptOf(error: unknown): Prompt | null;
  /** Opens the host's plan offer. Its dialog opens over the focused action, so focus returns to it. */
  requestUpsell(prompt: Prompt): void;
}

export function storeName(snapshot: StoreChainSnapshot): string {
  return snapshot.places.find((place) => place.id === snapshot.storeId)?.name ?? '';
}
