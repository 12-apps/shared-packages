/**
 * What a lookup's answer is allowed to write into an address form. Pure, so
 * the rule is exercised without a renderer, and exported so a host that draws
 * its own field applies the same rule.
 *
 * A field is written when it is EMPTY, or when it still holds what the last
 * lookup put there. A value the person typed is replaced only when they asked
 * for it by typing the postal code (`replaceTyped`): a new postal code is a new
 * address, and a street typed under the old one shows a place that was never
 * true. A lookup nobody typed for (the one the field runs on mount, when a
 * saved address opens with its code complete) never touches what was typed.
 *
 * A field the answer has no value for is CLEARED when it still holds the
 * previous lookup's value: that value belongs to another postal code. A typed
 * value is kept even under `replaceTyped` then, because an answer with no
 * street (a city-wide code) has nothing to put in its place.
 *
 * A field named in `keep` is never written: the person edited it after the
 * code was asked about, so the answer was not asked for it (FUT-3813).
 *
 * The number and the complement are never written: no postal-code database
 * holds them.
 */

import type { AddressField, PostalAddress } from '../core/types';

/** The four fields a lookup can fill, in form order. */
export const FILLED_FIELDS: readonly AddressField[] = ['street', 'neighborhood', 'city', 'state'];

/** The address fields a lookup reads and writes, as the form holds them. */
export type FillableAddress = Readonly<Record<AddressField, string>>;

/** What the LAST answer wrote into each field, so the next one may replace it. */
export type PostalCodeFilled = Partial<Record<AddressField, string>>;

/** A patch for the form, and the new record of what the lookup put there. */
export interface PostalCodeWrite {
  readonly patch: Partial<Record<AddressField, string>>;
  readonly filled: PostalCodeFilled;
}

/** The answer's four fields; the code itself is the form's, not the answer's. */
type Answer = Pick<PostalAddress, AddressField>;

function mayWrite(held: string, ownAnswer: string | undefined, answer: string | null, replaceTyped: boolean): boolean {
  if (held.trim() === '' || held === ownAnswer) return true;
  return replaceTyped && (answer ?? '').trim() !== '';
}

/** What a found answer writes, and what it leaves alone. */
export function postalCodeFill(
  address: FillableAddress,
  filled: PostalCodeFilled,
  answer: Answer,
  { replaceTyped = false, keep = [] }: { readonly replaceTyped?: boolean; readonly keep?: readonly AddressField[] } = {},
): PostalCodeWrite {
  const patch: Partial<Record<AddressField, string>> = {};
  const next: PostalCodeFilled = { ...filled };
  for (const field of FILLED_FIELDS) {
    const held = address[field];
    const value = answer[field];
    if (keep.includes(field)) continue;
    if (!mayWrite(held, filled[field], value, replaceTyped)) continue;
    const written = value ?? '';
    if (held !== written) patch[field] = written;
    next[field] = written;
  }
  return { patch, filled: next };
}

/**
 * A complete code that found nothing (or could not be asked): take back what
 * the previous answer wrote, so the old street never sits under the new code.
 * What the person typed is untouched.
 */
export function postalCodeUndo(address: FillableAddress, filled: PostalCodeFilled): PostalCodeWrite {
  const patch: Partial<Record<AddressField, string>> = {};
  for (const field of FILLED_FIELDS) {
    const held = address[field];
    if (held !== '' && held === filled[field]) patch[field] = '';
  }
  return { patch, filled: {} };
}
