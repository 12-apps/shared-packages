/** One token an adapter bought. */
export interface CachedToken {
  token: string;
  /** Epoch ms. */
  expiresAt: number;
  /** When it was asked for (epoch ms): `cachedToken` states it. Absent: unknown, so never taken for a recent one. */
  boughtAt?: number;
}

/**
 * The engine's tokens, read and filled by its adapters: in the host's shared
 * store when it binds one (`tokenStore`, FUT-9608), else in this process's
 * memory. A `Map` is one. Always `await` an answer.
 */
export interface AdapterTokenCache {
  get(key: string): Promise<CachedToken | undefined> | CachedToken | undefined;
  set(key: string, held: CachedToken): unknown;
  delete(key: string): unknown;
  /** Run `run`, the purchase of `key`, while no other process buys it. Absent: this cache is one process's. */
  inTurn?<T>(key: string, run: () => Promise<T>): Promise<T>;
}
