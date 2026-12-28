import { AsYouType, type CountryCode } from 'libphonenumber-js';

/** What a keystroke leaves in the field once masked, and where its caret goes. */
export interface MaskedPhone {
  text: string;
  caret: number;
}

/** Only what a phone number is written with is masked; anything else is left as typed. */
const PHONE_TEXT = /^\+?[\d().\s-]*$/;
const SIGNIFICANT = /[\d+]/;

const significantBefore = (text: string, end: number): number => text.slice(0, end).replace(/[^\d+]/g, '').length;

/** The position just after the `count`-th digit (or `+`) of `text`. */
function afterSignificant(text: string, count: number): number {
  let index = 0;
  for (let seen = 0; index < text.length && seen < count; index += 1) {
    if (SIGNIFICANT.test(text.charAt(index))) seen += 1;
  }
  return index;
}

/** Steps past punctuation, so a forward Delete reaches a digit next time. */
function nextSignificant(text: string, from: number): number {
  let index = from;
  while (index < text.length && !SIGNIFICANT.test(text.charAt(index))) index += 1;
  return index;
}

/**
 * The selected country's mask applied to what is in the field, as it is typed.
 *
 * The caret stays beside the same digit it was beside before the punctuation
 * moved; typing at the end keeps it at the end; a forward Delete skips the
 * punctuation the mask put back. `undefined` when there is nothing to change:
 * not phone text, or already masked.
 */
export function maskAsYouType(
  raw: string,
  caret: number,
  country: CountryCode,
  inputType?: string,
): MaskedPhone | undefined {
  if (!PHONE_TEXT.test(raw)) return undefined;
  const text = new AsYouType(country).input(raw);
  if (text === raw) return undefined;

  const besideDigit = afterSignificant(text, significantBefore(raw, caret));
  if (inputType === 'deleteContentForward') return { text, caret: nextSignificant(text, besideDigit) };
  const typedAtEnd = caret === raw.length && inputType !== 'deleteContentBackward';
  return { text, caret: typedAtEnd ? text.length : besideDigit };
}
