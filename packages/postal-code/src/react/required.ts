/**
 * A required postal code, as a form holds it: the host decides when the code
 * is required (a courier that cannot carry a door with no code), and may let
 * the person go on without one ("no postal code", `allowNoPostalCode`).
 *
 * Pure and renderer-free. Staff only: nothing here is on the storefront
 * entry's graph.
 */

import { postalFormat, type PostalFormatCode } from '../countries/formats';
import type { PostalCodeAddress, PostalCodeAddressPatch } from './types';

/** "No postal code" as a form keeps it: ticked, and the code that was typed before, given back on untick. */
export interface NoPostalCodeChoice {
  readonly ticked: boolean;
  /** What the postal-code field held when the box was ticked. */
  readonly stash: string;
}

/**
 * The rule as a form holds it: on or off (the host's call), the box, and the
 * code the CEP check doubts (`usePostalCodeDoubt`). A doubted code is saved as
 * none (`withoutDoubtedPostalCode`), so it never meets the rule. A host with
 * no check leaves `doubt` out, and the rule is the same as before it existed.
 */
export interface PostalCodeRule {
  readonly required: boolean;
  readonly noPostalCode?: NoPostalCodeChoice | null;
  /** The code as typed while the check doubts it; `null` or absent while nothing is in doubt. */
  readonly doubt?: string | null;
}

/**
 * The host's sentences for the mark: `missing` for no code, and `doubted`, if
 * given, for a code that is in doubt (the address would be saved without it).
 * With no `doubted`, a doubted code gets `missing`.
 */
export interface PostalCodeRequiredWords {
  readonly missing: string;
  readonly doubted?: string;
}

/** The field to mark and the host's sentence that says why. */
export interface PostalCodeProblem {
  readonly field: 'postalCode';
  readonly kind: 'missing';
  readonly message: string;
}

/**
 * The box counts only while the code is empty: an address that arrives with a
 * code (a picked customer's, a lookup's) unticks it, so a ticked box and a code
 * never stand together.
 */
export function noPostalCodeTicked(
  address: Pick<PostalCodeAddress, 'postalCode'>,
  choice: NoPostalCodeChoice | null | undefined,
): boolean {
  return choice?.ticked === true && address.postalCode.trim() === '';
}

/**
 * The address a quote is asked for and a save is made from, while its code is
 * in doubt: the code left out (it names another street, and a geocoder would
 * price ITS town), every other field kept. The same object when the code is
 * empty, not the doubted one, or nothing is in doubt.
 */
export function withoutDoubtedPostalCode<A extends Pick<PostalCodeAddress, 'postalCode'>>(
  address: A,
  doubt: string | null | undefined,
): A {
  if (!doubt || address.postalCode.trim() === '' || address.postalCode !== doubt) return address;
  return { ...address, postalCode: '' };
}

/**
 * How many digits a whole code has, per country. The format's own `isValid`
 * reads only the first digits (forms-core `cepDigits` cuts a BR code to
 * eight), so a raw "123456789" passes it; a courier then refuses it (FUT-7655).
 */
const WHOLE_DIGITS: Readonly<Record<PostalFormatCode, number>> = { BR: 8 };

/** A code the rule counts as present: valid for the country, with exactly its digits and no more. */
function wholePostalCode(postalCode: string, country: PostalFormatCode): boolean {
  return postalCode.replace(/\D/g, '').length === WHOLE_DIGITS[country] && postalFormat(country).isValid(postalCode);
}

/**
 * The code's gap: `null` when the rule is off, the code is complete for the
 * country (a BR code: exactly eight digits) and not in doubt, or "no postal code" is ticked; else the field to
 * mark with the host's sentence: `doubted` for a doubted code when the host
 * gave one, else `missing`.
 */
export function postalCodeRequiredProblem(
  address: Pick<PostalCodeAddress, 'postalCode'>,
  rule: PostalCodeRule,
  words: PostalCodeRequiredWords,
  country: PostalFormatCode,
): PostalCodeProblem | null {
  if (!rule.required || noPostalCodeTicked(address, rule.noPostalCode)) return null;
  const judged = withoutDoubtedPostalCode(address, rule.doubt);
  if (wholePostalCode(judged.postalCode, country)) return null;
  const message = judged !== address && words.doubted !== undefined ? words.doubted : words.missing;
  return { field: 'postalCode', kind: 'missing', message };
}

/** Whether the rule lets the form on: {@link postalCodeRequiredProblem} as a yes or no. */
export function postalCodeRequiredMet(
  address: Pick<PostalCodeAddress, 'postalCode'>,
  rule: PostalCodeRule,
  country: PostalFormatCode,
): boolean {
  return postalCodeRequiredProblem(address, rule, { missing: '' }, country) === null;
}

/**
 * Tick or untick "no postal code": ticking empties the code (the address is
 * saved with none) and keeps what was typed; unticking gives it back. The
 * patch goes through the form's own setter; the choice is the form's to keep.
 */
export function tickNoPostalCode(
  address: Pick<PostalCodeAddress, 'postalCode'>,
  ticked: boolean,
  choice: NoPostalCodeChoice | null | undefined,
): { readonly patch: PostalCodeAddressPatch; readonly choice: NoPostalCodeChoice } {
  if (ticked) return { patch: { postalCode: '' }, choice: { ticked: true, stash: address.postalCode } };
  return { patch: { postalCode: choice?.stash ?? '' }, choice: { ticked: false, stash: '' } };
}
