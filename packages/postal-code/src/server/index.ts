/**
 * `@12-apps/postal-code/server` — the lookup and the street search, bound to
 * the host's transport, and the `http` capability's route descriptors.
 *
 * The host hands its fetch (a recorded fetch, so every provider call is
 * logged by the host's integration log), its user agent, the country and its
 * two route hooks (`allowed`, its budget; `fallbackTown`, the town searched
 * when none is typed); the package never calls the platform `fetch`, has no
 * user agent of its own and names no store.
 */

import {
  createMemoryPostalCodeCache,
  createMemoryStreetSearchCache,
  type PostalCodeCache,
  type StreetSearchCache,
} from '../core/cache';
import { createLookupEngine } from '../core/engine';
import { createStreetSearchEngine } from '../core/street-search';
import { createGetJson } from '../core/transport';
import type { FetchPort, LookupResult, PostalCodeProvider, StreetSearch, StreetSearchResult } from '../core/types';
import { isPostalCountryCode, postalCountry, type PostalCountryCode } from '../countries';
import {
  createPostalCodeRoutes,
  streetSearchQueryFor,
  type PostalCodeRoute,
  type PostalCodeRouteHooks,
  type StreetSearchQuerySchema,
} from './routes';

export interface ApiPostalCodeConfig<TActor = unknown> extends PostalCodeRouteHooks<TActor> {
  /** The host's fetch port; every provider call goes through it. */
  readonly fetch: FetchPort;
  /** Sent on every provider call as is. Required: the package has no default. */
  readonly userAgent: string;
  /** The registry country whose rules and providers answer. */
  readonly country: PostalCountryCode;
  /** Where lookup answers are held; an in-memory 24 h cache per instance by default. */
  readonly cache?: PostalCodeCache;
  /** Where street-search lists are held; an in-memory 24 h cache per instance by default. */
  readonly searchCache?: StreetSearchCache;
  /** Replaces the country's providers (same fallback order rules). */
  readonly providers?: readonly PostalCodeProvider[];
}

export interface ApiPostalCode<TActor = unknown> {
  /** Resolve a typed code (masked or bare) to an address. Never throws for a provider fault. */
  lookup(raw: string): Promise<LookupResult>;
  /** The codes of a street in a town, the typed street's own first, at most ten. Never throws for a provider fault. */
  searchByStreet(search: StreetSearch): Promise<StreetSearchResult>;
  /**
   * Whether {@link lookup} (a typed code) or {@link searchByStreet} (a
   * search) would answer without asking a provider: the input cannot be asked
   * at all, or its answer is held. A host that meters provider calls skips
   * the meter for these.
   */
  isFree(input: string | StreetSearch): Promise<boolean>;
  /** The search route's query schema, for a host that guards the query itself. */
  readonly searchQuery: StreetSearchQuerySchema;
  /** The `http` capability's descriptors: the lookup by code and the search by street. */
  readonly routes: readonly PostalCodeRoute<TActor>[];
}

/**
 * Build the server half. Throws a `TypeError` at construction for an empty
 * user agent, a country the registry does not hold or a missing hook, so a
 * wiring mistake fails at boot rather than on the first request.
 */
export function createApiPostalCode<TActor = unknown>(config: ApiPostalCodeConfig<TActor>): ApiPostalCode<TActor> {
  if (config.userAgent.trim() === '') throw new TypeError('@12-apps/postal-code: `userAgent` must not be empty');
  if (!isPostalCountryCode(config.country)) {
    throw new TypeError(`@12-apps/postal-code: unknown country "${String(config.country)}"`);
  }
  if (typeof config.allowed !== 'function') throw new TypeError('@12-apps/postal-code: `allowed` is required');
  if (typeof config.fallbackTown !== 'function') throw new TypeError('@12-apps/postal-code: `fallbackTown` is required');
  const country = postalCountry(config.country);
  const http = createGetJson(config.fetch, config.userAgent);
  const lookup = createLookupEngine({
    country,
    providers: config.providers ?? country.providers,
    cache: config.cache ?? createMemoryPostalCodeCache(),
    http,
  });
  const search = createStreetSearchEngine({
    country,
    provider: country.streetSearch,
    cache: config.searchCache ?? createMemoryStreetSearchCache(),
    http,
  });
  const searchQuery = streetSearchQueryFor((value) => country.streetSearch?.isState(value) ?? false);
  const hooks: PostalCodeRouteHooks<TActor> = { allowed: config.allowed, fallbackTown: config.fallbackTown };
  return {
    lookup: (raw) => lookup.lookup(raw),
    searchByStreet: (input) => search.search(input),
    isFree: (input) => (typeof input === 'string' ? lookup.isFree(input) : search.isFree(input)),
    searchQuery,
    routes: createPostalCodeRoutes({ lookup, search, query: searchQuery, hooks }),
  };
}

export type { PostalCodeCache, StreetSearchCache } from '../core/cache';
export type { PostalCodeLookup } from '../core/engine';
export type { PostalCodeStreetSearch } from '../core/street-search';
export {
  postalCodeLookupParams,
  streetSearchQueryFor,
  type FallbackTown,
  type PostalCodeRequest,
  type PostalCodeResponse,
  type PostalCodeRoute,
  type PostalCodeRouteHooks,
  type StreetSearchQuerySchema,
} from './routes';
