import type { StoredCharge } from './ports';
import type { MerchantRef } from './types';

/**
 * WHO IS WORKING ON A KEY in this process: one thing at a time.
 *
 * Same-process single-flight per (merchant, idempotencyKey): concurrent
 * charges with one key share ONE WALK instead of racing to it. Coalescing at
 * this level rather than per-provider is deliberate — two concurrent calls
 * must not each start their own failover walk down the same chain.
 *
 * An ask about the key (`attempt-resolve.ts`, FUT-9770) takes its turn in the
 * same line but is never shared: a charge that arrives during an ask waits and
 * then runs its own walk, because "no charge exists" is not an answer to
 * "charge this". An ask that arrives during anything waits for it, whatever
 * its outcome, and answers from what it left.
 */
export interface AttemptFlights {
  charge(merchant: MerchantRef, key: string, walk: () => Promise<StoredCharge>): Promise<StoredCharge>;
  ask<T>(merchant: MerchantRef, key: string, look: () => Promise<T>): Promise<T>;
}

export function attemptFlights(): AttemptFlights {
  const charges = new Map<string, Promise<StoredCharge>>();
  /** The last one in each key's line, which is who the next one waits for. */
  const line = new Map<string, Promise<unknown>>();

  function enter<T>(flightKey: string, run: () => Promise<T>): Promise<T> {
    const ahead = line.get(flightKey);
    // With nobody ahead it starts at once, in this same turn.
    const turn = ahead ? ahead.then(run, run) : run();
    line.set(flightKey, turn);
    return turn;
  }

  function leave(flightKey: string, turn: Promise<unknown>, also?: () => void): void {
    void turn.catch(() => undefined).finally(() => {
      also?.();
      if (line.get(flightKey) === turn) line.delete(flightKey);
    });
  }

  return {
    charge(merchant, key, walk) {
      const flightKey = flightKeyOf(merchant, key);
      const pending = charges.get(flightKey);
      if (pending) return pending;
      const turn = enter(flightKey, walk);
      charges.set(flightKey, turn);
      leave(flightKey, turn, () => charges.delete(flightKey));
      return turn;
    },
    ask(merchant, key, look) {
      const flightKey = flightKeyOf(merchant, key);
      const turn = enter(flightKey, look);
      leave(flightKey, turn);
      return turn;
    },
  };
}

/**
 * JSON tuple, not delimiter concatenation — distinct (merchant, key) tuples
 * must never collide on an id/key containing the delimiter.
 */
function flightKeyOf(merchant: MerchantRef, key: string): string {
  return JSON.stringify([merchant.kind, merchant.id, key]);
}
