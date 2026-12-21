/**
 * `@12-apps/postal-code` — postal-code lookup and street search: the typed
 * results, the provider interfaces, the country registry, the street ranking
 * and the cache ports. Runtime-neutral: no I/O happens here. The bound lookup,
 * search and routes are `@12-apps/postal-code/server`.
 */

export type {
  AddressField,
  FailureReason,
  FetchPort,
  FetchResponse,
  GetJson,
  JsonAnswer,
  LookupResult,
  PostalAddress,
  PostalCodeProvider,
  PostalCodeCandidate,
  PostalCountry,
  ProviderOutcome,
  StreetSearch,
  StreetSearchOutcome,
  StreetSearchProvider,
  StreetSearchResult,
} from './core/types';
export {
  createMemoryCache,
  createMemoryPostalCodeCache,
  createMemoryStreetSearchCache,
  DEFAULT_CACHE_MAX_ENTRIES,
  DEFAULT_CACHE_TTL_MS,
  type AnswerCache,
  type CachedAnswer,
  type MemoryCacheOptions,
  type PostalCodeCache,
  type StreetSearchCache,
} from './core/cache';
export { createLookupEngine, type EngineParts, type PostalCodeLookup } from './core/engine';
export {
  createStreetSearchEngine,
  MAX_CANDIDATES,
  type PostalCodeStreetSearch,
  type StreetSearchParts,
} from './core/street-search';
export { ATTEMPT_TIMEOUT_MS, cleanText, createGetJson } from './core/transport';
export { isPostalCountryCode, POSTAL_COUNTRIES, postalCountry, type PostalCountryCode } from './countries';
export {
  brasilApiProvider,
  brazil,
  MIN_SEARCH_PART,
  rankByStreet,
  sameStreet,
  sameStreetExactly,
  streetQuery,
  stretchOf,
  townKey,
  viaCepProvider,
  viaCepStreetSearchProvider,
} from './countries/br';

// The required rule is pure (no React, no renderer): hosts whose core logic
// must not load the field's renderer import it from here. `./react` keeps it.
export {
  noPostalCodeTicked,
  postalCodeRequiredMet,
  postalCodeRequiredProblem,
  tickNoPostalCode,
  withoutDoubtedPostalCode,
  type NoPostalCodeChoice,
  type PostalCodeProblem,
  type PostalCodeRequiredWords,
  type PostalCodeRule,
} from './react/required';
