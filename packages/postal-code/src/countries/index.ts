/**
 * The country registry: one entry per country. Adding a country means adding
 * its entry (format, mask, fields, providers) here, with no engine change.
 */

import type { PostalCountry } from '../core/types';
import { brazil } from './br';

export const POSTAL_COUNTRIES = {
  BR: brazil,
} as const satisfies Record<string, PostalCountry>;

/** A country code the registry holds. */
export type PostalCountryCode = keyof typeof POSTAL_COUNTRIES;

/** True when `code` names a registry entry. */
export function isPostalCountryCode(code: string): code is PostalCountryCode {
  return Object.prototype.hasOwnProperty.call(POSTAL_COUNTRIES, code);
}

/**
 * The registry entry for `code`.
 *
 * @throws Error when the registry has no such country: a host configured for a
 *   country the package does not know fails at startup, not on the first lookup.
 */
export function postalCountry(code: string): PostalCountry {
  if (!isPostalCountryCode(code)) {
    throw new Error(`@12-apps/postal-code: no registry entry for country "${code}"`);
  }
  return POSTAL_COUNTRIES[code];
}
