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

/** The rule as a form holds it: on or off (the host's call), and the box. */
export interface PostalCodeRule {
  readonly required: boolean;
  readonly noPostalCode?: NoPostalCodeChoice | null;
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
 * The code's gap: `null` when the rule is off, the code is complete for the
 * country, or "no postal code" is ticked; else the field to mark with the
 * host's sentence.
 */
export function postalCodeRequiredProblem(
  address: Pick<PostalCodeAddress, 'postalCode'>,
  rule: PostalCodeRule,
  words: { readonly missing: string },
  country: PostalFormatCode,
): PostalCodeProblem | null {
  if (!rule.required || noPostalCodeTicked(address, rule.noPostalCode)) return null;
  if (postalFormat(country).isValid(address.postalCode)) return null;
  return { field: 'postalCode', kind: 'missing', message: words.missing };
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
