/**
 * The street-search engine: a street in a town to its postal codes, through
 * the country's street-search provider.
 *
 * - A search the provider cannot be asked (a part too short) answers `found`
 *   with no candidates, and asks nothing.
 * - A failed attempt is tried once more (a dropped connection is common),
 *   except a `limited` one: a rate refusal is not retried at once. Both
 *   failing answer `failed` with the last reason, never an empty list.
 * - What the provider found (an empty list included) is cached, the WHOLE
 *   list, and each search ranks it for its own typed street and cuts it to
 *   {@link MAX_CANDIDATES}: "Rua X" and "Travessa X" share one entry. A
 *   failure is never cached, so the next search asks again.
 * - Every answer names the searched town: `city` trimmed, `state` trimmed
 *   and upper-cased.
 */

import { readCache, writeCache, type StreetSearchCache } from './cache';
import type {
  GetJson,
  PostalCountry,
  StreetSearch,
  StreetSearchOutcome,
  StreetSearchProvider,
  StreetSearchResult,
} from './types';

/** A provider lists up to 50 codes of a street; a picker shows a handful. */
export const MAX_CANDIDATES = 10;

export interface StreetSearchParts {
  readonly country: PostalCountry;
  /** The country's street search; without one every search answers no candidates. */
  readonly provider: StreetSearchProvider | undefined;
  readonly cache: StreetSearchCache;
  readonly http: GetJson;
}

export interface PostalCodeStreetSearch {
  /** The codes of a street in a town, the typed street's own first, at most {@link MAX_CANDIDATES}. Never throws for a provider fault. */
  search(search: StreetSearch): Promise<StreetSearchResult>;
  /**
   * Whether {@link search} would answer without asking the provider: the
   * search cannot be asked at all, or its list is held in the cache. A host
   * that meters provider calls skips the meter for these.
   */
  isFree(search: StreetSearch): Promise<boolean>;
}

async function askTwice(provider: StreetSearchProvider, prepared: StreetSearch, http: GetJson): Promise<StreetSearchOutcome> {
  const first = await provider.search(prepared, http);
  if (first.status === 'found' || first.reason === 'limited') return first;
  return provider.search(prepared, http);
}

export function createStreetSearchEngine(parts: StreetSearchParts): PostalCodeStreetSearch {
  const { country, provider, cache, http } = parts;
  const keyOf = (prepared: StreetSearch): string => `${country.code}:street:${provider?.keyOf(prepared) ?? ''}`;
  // Concurrent searches of one key share one provider round.
  const inFlight = new Map<string, Promise<StreetSearchOutcome>>();

  async function resolve(key: string, prepared: StreetSearch): Promise<StreetSearchOutcome> {
    if (provider === undefined) return { status: 'found', candidates: [] };
    const outcome = await askTwice(provider, prepared, http);
    if (outcome.status === 'found') await writeCache(cache, key, outcome.candidates);
    return outcome;
  }

  async function answer(prepared: StreetSearch): Promise<StreetSearchOutcome> {
    const key = keyOf(prepared);
    const cached = await readCache(cache, key);
    if (cached !== undefined) return { status: 'found', candidates: cached };
    const pending = inFlight.get(key);
    if (pending !== undefined) return pending;
    const round = resolve(key, prepared).finally(() => inFlight.delete(key));
    inFlight.set(key, round);
    return round;
  }

  return {
    async search(search) {
      const town = { city: search.city.trim(), state: search.state.trim().toUpperCase() };
      const prepared = provider?.prepare(search) ?? null;
      if (provider === undefined || prepared === null) return { status: 'found', candidates: [], ...town };
      const outcome = await answer(prepared);
      if (outcome.status === 'failed') return { status: 'failed', reason: outcome.reason, ...town };
      const candidates = provider.rank(outcome.candidates, search.street).slice(0, MAX_CANDIDATES);
      return { status: 'found', candidates, ...town };
    },
    async isFree(search) {
      const prepared = provider?.prepare(search) ?? null;
      if (provider === undefined || prepared === null) return true;
      return (await readCache(cache, keyOf(prepared))) !== undefined;
    },
  };
}

