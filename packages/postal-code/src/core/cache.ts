/**
 * The answer cache: a port the host may fill (a shared store), and an
 * in-memory default. It only ever holds a definite answer: a `found`, or a
 * `notFound` that no failed provider could have contradicted. A failure is
 * never stored, so an outage is not remembered as "this code does not exist".
 */

import type { LookupResult } from './types';

/** What the cache may hold: never a failure. */
export type CachedAnswer = Exclude<LookupResult, { status: 'failed' }>;

/** The cache port. Either method may answer synchronously or with a promise. */
export interface PostalCodeCache {
  get(key: string): CachedAnswer | undefined | Promise<CachedAnswer | undefined>;
  set(key: string, answer: CachedAnswer): void | Promise<void>;
}

/** A day: postal-code data is near-static, the limit only bounds memory and picks up a rare revision. */
export const DEFAULT_CACHE_TTL_MS = 24 * 60 * 60 * 1_000;

export interface MemoryCacheOptions {
  /** How long an answer is held; the default is {@link DEFAULT_CACHE_TTL_MS}. */
  readonly ttlMs?: number;
  /** The clock, for tests. */
  readonly now?: () => number;
}

/** An in-process cache with a time limit per entry. */
export function createMemoryPostalCodeCache(options: MemoryCacheOptions = {}): PostalCodeCache {
  const ttlMs = options.ttlMs ?? DEFAULT_CACHE_TTL_MS;
  const now = options.now ?? Date.now;
  const entries = new Map<string, { answer: CachedAnswer; expiresAt: number }>();
  return {
    get(key) {
      const entry = entries.get(key);
      if (entry === undefined) return undefined;
      if (entry.expiresAt <= now()) {
        entries.delete(key);
        return undefined;
      }
      return entry.answer;
    },
    set(key, answer) {
      entries.set(key, { answer, expiresAt: now() + ttlMs });
    },
  };
}
