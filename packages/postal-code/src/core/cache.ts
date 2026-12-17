/**
 * The answer caches: ports the host may fill (a shared store), and an
 * in-memory default. A cache only ever holds a definite answer: a `found`, a
 * `notFound` that no failed provider could have contradicted, or the list a
 * street search found. A failure is never stored, so an outage is not
 * remembered as "this code does not exist" or "this street has no codes".
 *
 * A cache is a convenience, never a dependency: the engines read and write it
 * through {@link readCache} and {@link writeCache}, so a shared store that
 * throws or rejects costs a provider call, never an answer.
 */

import type { LookupResult, PostalCodeCandidate } from './types';

/** What the lookup cache may hold: never a failure. */
export type CachedAnswer = Exclude<LookupResult, { status: 'failed' }>;

/** A cache port holding `T`. Either method may answer synchronously or with a promise. */
export interface AnswerCache<T> {
  get(key: string): T | undefined | Promise<T | undefined>;
  set(key: string, answer: T): void | Promise<void>;
}

/** The lookup's cache port. */
export type PostalCodeCache = AnswerCache<CachedAnswer>;

/** The street search's cache port: the whole list a search found, before the ranking and the cut. */
export type StreetSearchCache = AnswerCache<readonly PostalCodeCandidate[]>;

/** A day: postal-code data is near-static, the limit only bounds memory and picks up a rare revision. */
export const DEFAULT_CACHE_TTL_MS = 24 * 60 * 60 * 1_000;

/**
 * How many answers one in-memory cache holds before the oldest is evicted. A
 * route can be asked for any code or street, so the memory a cache takes is
 * bounded by count, not only by time.
 */
export const DEFAULT_CACHE_MAX_ENTRIES = 5_000;

export interface MemoryCacheOptions {
  /** How long an answer is held; the default is {@link DEFAULT_CACHE_TTL_MS}. */
  readonly ttlMs?: number;
  /** How many answers are held at most, the oldest evicted first; the default is {@link DEFAULT_CACHE_MAX_ENTRIES}. */
  readonly maxEntries?: number;
  /** The clock, for tests. */
  readonly now?: () => number;
}

/**
 * An in-process cache with a time limit per entry and a maximum entry count.
 *
 * @throws TypeError when `maxEntries` is not a positive integer.
 */
export function createMemoryCache<T>(options: MemoryCacheOptions = {}): AnswerCache<T> {
  const ttlMs = options.ttlMs ?? DEFAULT_CACHE_TTL_MS;
  const maxEntries = options.maxEntries ?? DEFAULT_CACHE_MAX_ENTRIES;
  if (!Number.isInteger(maxEntries) || maxEntries < 1) {
    throw new TypeError('@12-apps/postal-code: `maxEntries` must be a positive integer');
  }
  const now = options.now ?? Date.now;
  // A Map iterates in insertion order, so its first key is the oldest entry.
  const entries = new Map<string, { answer: T; expiresAt: number }>();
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
      // A rewritten key becomes the newest entry.
      entries.delete(key);
      entries.set(key, { answer, expiresAt: now() + ttlMs });
      for (const oldest of entries.keys()) {
        if (entries.size <= maxEntries) break;
        entries.delete(oldest);
      }
    },
  };
}

/** The lookup's in-memory default. */
export function createMemoryPostalCodeCache(options: MemoryCacheOptions = {}): PostalCodeCache {
  return createMemoryCache<CachedAnswer>(options);
}

/** The street search's in-memory default. */
export function createMemoryStreetSearchCache(options: MemoryCacheOptions = {}): StreetSearchCache {
  return createMemoryCache<readonly PostalCodeCandidate[]>(options);
}

/** Read a cache; a cache that throws or rejects is a miss. */
export async function readCache<T>(cache: AnswerCache<T>, key: string): Promise<T | undefined> {
  try {
    return await cache.get(key);
  } catch {
    return undefined;
  }
}

/** Write a cache; a cache that throws or rejects skips the write, and the answer still stands. */
export async function writeCache<T>(cache: AnswerCache<T>, key: string, answer: T): Promise<void> {
  try {
    await cache.set(key, answer);
  } catch {
    // Nothing is held: the next call asks the provider again.
  }
}
