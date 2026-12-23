import type { CardBrand, CardFieldCopy } from "./copy";

/**
 * Client-side card formatting + validation (FUT-58).
 *
 * Pure helpers — the card form uses them to format input live and to validate
 * before tokenizing. They never transmit anything; the PAN is only checked
 * locally (Luhn + brand + length) then handed to the tokenizer.
 *
 * The validators take the host's words (FUT-760). WHICH refusal a value earns
 * is the rule, and it stays here; the sentence is not ours.
 */

export type { CardBrand } from "./copy";

/** Strip everything but digits. */
export function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/** Best-effort brand detection from the leading digits. */
export function detectBrand(digits: string): CardBrand {
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  if (/^3[47]/.test(digits)) return "Amex";
  if (/^6/.test(digits)) return "Elo";
  return "Unknown";
}

/** Expected CVV length for a brand (Amex uses 4, everyone else 3). */
export function cvvLength(brand: CardBrand): number {
  return brand === "Amex" ? 4 : 3;
}

/** The longest CVV any brand has. */
const LONGEST_CVV = 4;

/**
 * How many CVV digits the field takes. The CVV may be filled before the number,
 * by the buyer or by a password manager: until the brand is known the field
 * takes the longest, so an Amex card keeps its fourth digit (FUT-7302).
 */
export function cvvInputLimit(brand: CardBrand): number {
  return brand === "Unknown" ? LONGEST_CVV : cvvLength(brand);
}

/** Format a PAN into brand-appropriate groups, e.g. `4242 4242 4242 4242`. */
export function formatCardNumber(value: string): string {
  const digits = onlyDigits(value).slice(0, 19);
  const groups = detectBrand(digits) === "Amex" ? [4, 6, 5] : [4, 4, 4, 4, 3];
  const parts: string[] = [];
  let cursor = 0;
  for (const size of groups) {
    if (cursor >= digits.length) break;
    parts.push(digits.slice(cursor, cursor + size));
    cursor += size;
  }
  return parts.join(" ");
}

/**
 * Format an expiry as `MM/YY`, inserting the slash after the month.
 *
 * A value written in one go — autofill, a password manager, a paste — may carry
 * a four-digit year (`12/2034`). Six digits whose last four start with `20` are
 * read as `MM` + `YYYY` and keep the year's last two digits (FUT-4103); any
 * other value keeps its first four digits, as typing in the MM/AA form does.
 */
export function formatExpiry(value: string): string {
  const all = onlyDigits(value);
  const digits = /^\d{2}20\d{2}$/.test(all) ? `${all.slice(0, 2)}${all.slice(4)}` : all.slice(0, 4);
  return digits.length <= 2 ? digits : `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

/** Keep CVV digits only (max 4). */
export function formatCvv(value: string): string {
  return onlyDigits(value).slice(0, LONGEST_CVV);
}

/** Luhn checksum — rejects mistyped/invalid card numbers. */
function luhnValid(digits: string): boolean {
  if (digits.length < 12) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = digits.charCodeAt(i) - 48; // '0' → 0
    if (d < 0 || d > 9) return false;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/** @returns an error message, or `undefined` when valid. */
export function validateCardNumber(
  value: string,
  copy: CardFieldCopy,
): string | undefined {
  const digits = onlyDigits(value);
  if (!digits) return copy.numberRequired;
  if (digits.length < 13) return copy.numberIncomplete;
  if (!luhnValid(digits)) return copy.numberInvalid;
  return undefined;
}

export function validateHolder(value: string, copy: CardFieldCopy): string | undefined {
  return value.trim().length < 2 ? copy.holderRequired : undefined;
}

export function validateExpiry(
  value: string,
  copy: CardFieldCopy,
  now: Date = new Date(),
): string | undefined {
  const match = /^(\d{2})\/(\d{2})$/.exec(value.trim());
  if (!match) return copy.expiryIncomplete;
  const mm = match[1];
  const yy = match[2];
  if (mm === undefined || yy === undefined) return copy.expiryIncomplete;
  const month = Number(mm);
  if (month < 1 || month > 12) return copy.monthInvalid;
  const endOfMonth = new Date(2000 + Number(yy), month, 0, 23, 59, 59, 999);
  return endOfMonth.getTime() < now.getTime() ? copy.expired : undefined;
}

export function validateCvv(
  value: string,
  copy: CardFieldCopy,
  brand: CardBrand = "Unknown",
): string | undefined {
  const digits = onlyDigits(value);
  if (!digits) return copy.cvvRequired;
  const len = cvvLength(brand);
  return digits.length === len ? undefined : copy.cvvDigits(len);
}

/**
 * The number, holder and expiry are valid — the card but its CVV: all a refused
 * card needs typed again (FUT-4401), and what the CVV's last digit completes (FUT-7560).
 */
export function cardCompleteButCvv(card: { number: string; holder: string; expiry: string }, copy: CardFieldCopy): boolean {
  return !validateCardNumber(card.number, copy) && !validateHolder(card.holder, copy) && !validateExpiry(card.expiry, copy);
}
