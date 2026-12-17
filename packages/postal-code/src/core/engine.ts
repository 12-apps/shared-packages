/**
 * The lookup engine: validate, ask the cache, then the providers in order,
 * and fold their outcomes into one typed answer.
 *
 * - `found` as soon as any provider finds the code (later ones are not asked);
 * - otherwise `notFound` when at least one provider said so;
 * - `failed` only when every provider failed, with the first failure's reason
 *   (the preferred provider's).
 *
 * Caching: a `found` is stored; a `notFound` is stored only when no provider
 * failed (a provider that failed might have known the code); a `failed` is
 * never stored. A malformed code answers `notFound` without any call. A cache
 * that throws or rejects is a miss on read and a skipped write: the answer
 * still comes from the providers.
 */

import { readCache, writeCache, type PostalCodeCache } from './cache';
import type { FailureReason, GetJson, LookupResult, PostalCodeProvider, PostalCountry } from './types';

export interface EngineParts {
  readonly country: PostalCountry;
  readonly providers: readonly PostalCodeProvider[];
  readonly cache: PostalCodeCache;
  readonly http: GetJson;
}

export interface PostalCodeLookup {
  /** Resolve a typed code (masked or bare) to an address. Never throws for a provider fault. */
  lookup(raw: string): Promise<LookupResult>;
  /**
   * Whether {@link lookup} would answer `raw` without asking a provider: the
   * code is malformed, or its answer is held in the cache. A host that meters
   * provider calls (a budget) skips the meter for these.
   */
  isFree(raw: string): Promise<boolean>;
}

const NOT_FOUND: LookupResult = { status: 'notFound' };

/** Ask the providers in order; the answer and whether it may be cached. */
async function askProviders(
  parts: EngineParts,
  postalCode: string,
): Promise<{ result: LookupResult; cacheable: boolean }> {
  let sawNotFound = false;
  let firstFailure: FailureReason | null = null;
  for (const provider of parts.providers) {
    const outcome = await provider.lookup(postalCode, parts.http);
    if (outcome.status === 'found') return { result: outcome, cacheable: true };
    if (outcome.status === 'notFound') sawNotFound = true;
    else firstFailure ??= outcome.reason;
  }
  if (sawNotFound) return { result: NOT_FOUND, cacheable: firstFailure === null };
  return { result: { status: 'failed', reason: firstFailure ?? 'network' }, cacheable: false };
}

export function createLookupEngine(parts: EngineParts): PostalCodeLookup {
  const { country, cache } = parts;
  const keyOf = (postalCode: string): string => `${country.code}:${postalCode}`;
  // Concurrent lookups of one code share one provider round.
  const inFlight = new Map<string, Promise<LookupResult>>();

  async function resolve(key: string, postalCode: string): Promise<LookupResult> {
    const { result, cacheable } = await askProviders(parts, postalCode);
    if (cacheable && result.status !== 'failed') await writeCache(cache, key, result);
    return result;
  }

  return {
    async lookup(raw) {
      if (!country.isValid(raw)) return NOT_FOUND;
      const postalCode = country.normalize(raw);
      const key = keyOf(postalCode);
      const held = await readCache(cache, key);
      if (held !== undefined) return held;
      const pending = inFlight.get(key);
      if (pending !== undefined) return pending;
      const round = resolve(key, postalCode).finally(() => inFlight.delete(key));
      inFlight.set(key, round);
      return round;
    },
    async isFree(raw) {
      if (!country.isValid(raw)) return true;
      return (await readCache(cache, keyOf(country.normalize(raw)))) !== undefined;
    },
  };
}
