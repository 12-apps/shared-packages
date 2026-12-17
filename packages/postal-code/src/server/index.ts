/**
 * `@12-apps/postal-code/server` — the lookup, bound to the host's transport.
 *
 * The host hands its fetch (a recorded fetch, so every provider call is
 * logged by the host's integration log), its user agent and the country; the
 * package never calls the platform `fetch` and has no user agent of its own.
 */

import { createMemoryPostalCodeCache, type PostalCodeCache } from '../core/cache';
import { createLookupEngine, type PostalCodeLookup } from '../core/engine';
import { createGetJson } from '../core/transport';
import type { FetchPort, PostalCodeProvider } from '../core/types';
import { isPostalCountryCode, postalCountry, type PostalCountryCode } from '../countries';

export interface ApiPostalCodeConfig {
  /** The host's fetch port; every provider call goes through it. */
  readonly fetch: FetchPort;
  /** Sent on every provider call as is. Required: the package has no default. */
  readonly userAgent: string;
  /** The registry country whose rules and providers answer. */
  readonly country: PostalCountryCode;
  /** Where answers are held; an in-memory 24 h cache per instance by default. */
  readonly cache?: PostalCodeCache;
  /** Replaces the country's providers (same fallback order rules). */
  readonly providers?: readonly PostalCodeProvider[];
}

export type ApiPostalCode = PostalCodeLookup;

/**
 * Build the server lookup. Throws a `TypeError` at construction for an empty
 * user agent or a country the registry does not hold, so a wiring mistake
 * fails at boot rather than on the first lookup.
 */
export function createApiPostalCode(config: ApiPostalCodeConfig): ApiPostalCode {
  if (config.userAgent.trim() === '') throw new TypeError('@12-apps/postal-code: `userAgent` must not be empty');
  if (!isPostalCountryCode(config.country)) {
    throw new TypeError(`@12-apps/postal-code: unknown country "${String(config.country)}"`);
  }
  const country = postalCountry(config.country);
  return createLookupEngine({
    country,
    providers: config.providers ?? country.providers,
    cache: config.cache ?? createMemoryPostalCodeCache(),
    http: createGetJson(config.fetch, config.userAgent),
  });
}

export type { PostalCodeCache } from '../core/cache';
export type { PostalCodeLookup } from '../core/engine';
