/**
 * `@12-apps/postal-code` — postal-code lookup: the typed result, the provider
 * interface, the country registry and the cache port. Runtime-neutral: no
 * I/O happens here. The bound lookup is `@12-apps/postal-code/server`.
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
  PostalCountry,
  ProviderOutcome,
} from './core/types';
export {
  createMemoryPostalCodeCache,
  DEFAULT_CACHE_TTL_MS,
  type CachedAnswer,
  type MemoryCacheOptions,
  type PostalCodeCache,
} from './core/cache';
export { createLookupEngine, type EngineParts, type PostalCodeLookup } from './core/engine';
export { ATTEMPT_TIMEOUT_MS, cleanText, createGetJson } from './core/transport';
export { isPostalCountryCode, POSTAL_COUNTRIES, postalCountry, type PostalCountryCode } from './countries';
export { brasilApiProvider, brazil, viaCepProvider } from './countries/br';
