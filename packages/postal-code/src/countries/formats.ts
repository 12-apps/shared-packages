/**
 * The format registry: each country's format without its providers. The web
 * field reads this one, so a browser bundle holds no provider code. Every
 * entry of `POSTAL_COUNTRIES` has its format here (a test holds them equal).
 */

import type { PostalFormat } from '../core/types';
import { brazilFormat } from './br/format';

export const POSTAL_FORMATS = {
  BR: brazilFormat,
} as const satisfies Record<string, PostalFormat>;

/** A country code the format registry holds. */
export type PostalFormatCode = keyof typeof POSTAL_FORMATS;

/**
 * The format for `code`.
 *
 * @throws Error when the registry has no such country.
 */
export function postalFormat(code: string): PostalFormat {
  if (!Object.prototype.hasOwnProperty.call(POSTAL_FORMATS, code)) {
    throw new Error(`@12-apps/postal-code: no registry entry for country "${code}"`);
  }
  return POSTAL_FORMATS[code as PostalFormatCode];
}
