/**
 * The web field's configuration, and the check that refuses an incomplete one
 * when the host builds it rather than on the first keystroke.
 */

import type { LookupResult, PostalFormat } from '../core/types';
import { postalFormat, type PostalFormatCode } from '../countries/formats';

/**
 * Every word the field shows. All required: the package carries no copy, so a
 * host in any language passes its own.
 */
export interface PostalCodeWords {
  /** The field's label, drawn inside the box. */
  readonly label: string;
  /** The placeholder, usually the mask's shape. */
  readonly placeholder: string;
  /** The status line while the lookup runs. */
  readonly loading: string;
  /** The status line after an answer filled the address. */
  readonly found: string;
  /** The status line for a complete code no provider knows. */
  readonly notFound: string;
  /** The status line when no provider could be asked (down, slow, limited): type the address. */
  readonly failed: string;
}

/** The status line's words, in the order a reader meets them. */
export const WORD_KEYS: readonly (keyof PostalCodeWords)[] = [
  'label',
  'placeholder',
  'loading',
  'found',
  'notFound',
  'failed',
];

/** What `createWebPostalCode` and the storefront field take. Every key but `focusNumber` is required. */
export interface PostalCodeConfig {
  /** The registry country whose mask and rule the field applies (`'BR'`). */
  readonly country: PostalFormatCode;
  /**
   * Resolves a complete code, given in the country's bare normal form (eight
   * digits for Brazil). Usually a call to the host's `@12-apps/postal-code/server`
   * route. A throw or a rejection is read as `failed`.
   */
  readonly lookup: (postalCode: string) => Promise<LookupResult>;
  /** Every word the field shows. */
  readonly words: PostalCodeWords;
  /**
   * The form's test-id prefix. The field's input is `<prefix>-postal-code`, and
   * the field finds the form's street (`<prefix>-street`) and number
   * (`<prefix>-number`) by it.
   */
  readonly testIdPrefix: string;
  /**
   * Moves the cursor to the form's number field. Called a frame after a lookup
   * filled the street while the number is empty, and only when the cursor is
   * nowhere, in the postal code or in the street. Default: focus
   * `[data-testid="<prefix>-number"]` and scroll it to the middle of the screen.
   */
  readonly focusNumber?: () => void;
}

/** A checked configuration, with the country's format resolved. */
export interface ResolvedPostalCodeConfig {
  readonly format: PostalFormat;
  readonly lookup: (postalCode: string) => Promise<LookupResult>;
  readonly words: PostalCodeWords;
  readonly testIdPrefix: string;
  readonly focusNumber?: () => void;
}

const fail = (what: string): never => {
  throw new Error(`@12-apps/postal-code: ${what}`);
};

/** Throws unless every word is a non-blank string. */
function checkWords(words: PostalCodeWords): void {
  if (typeof words !== 'object' || words === null) fail('config.words is required');
  for (const key of WORD_KEYS) {
    if (typeof words[key] !== 'string' || words[key].trim() === '') fail(`config.words.${key} is required`);
  }
}

/**
 * Checks a configuration and resolves its country.
 *
 * @throws Error naming the first missing or wrong key.
 */
export function resolvePostalCodeConfig(config: PostalCodeConfig): ResolvedPostalCodeConfig {
  const { country, lookup, words, testIdPrefix, focusNumber } = config;
  if (typeof lookup !== 'function') fail('config.lookup is required (a function)');
  if (typeof testIdPrefix !== 'string' || testIdPrefix.trim() === '') fail('config.testIdPrefix is required');
  if (focusNumber !== undefined && typeof focusNumber !== 'function') fail('config.focusNumber must be a function');
  checkWords(words);
  return { format: postalFormat(country), lookup, words, testIdPrefix, focusNumber };
}
