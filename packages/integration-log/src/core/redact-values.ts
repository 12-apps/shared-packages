/**
 * Value shapes removed wherever they appear inside a string, and the marker
 * that replaces them.
 *
 * EVERY PATTERN HERE IS LINEAR. Redaction runs on the caller's stack, so a
 * pattern that backtracks super-linearly turns a large body into a stalled
 * process. Each pattern starts only where its token starts (a negative
 * lookbehind instead of `\b`, which fires at every `-` inside a run) and
 * bounds every repetition that is followed by something else. The B1 suite
 * in `__tests__/redact-adversarial.test.ts` scans 512 KB of each hostile shape (the growth from a sixteenth of it).
 */
import type { RedactionKind } from './redact-keys';

export interface ValuePattern {
  readonly pattern: RegExp;
  readonly kind: RedactionKind;
  /** Rewrites one match; returning the match unchanged keeps it. Default: the whole match becomes a marker. */
  readonly replace?: (match: string) => string;
  /** Keep this prefix of the match visible (the scheme of `Bearer xxx`). */
  readonly keepPrefix?: RegExp;
  /**
   * A guess rather than a shape (an opaque high-entropy token). Skipped when
   * judging a correlation value, which the caller names as an id on purpose.
   */
  readonly heuristic?: boolean;
}

/** The typed marker that replaces a value. Never contains the value. */
export function redactionMarker(kind: RedactionKind, value: unknown): string {
  if (Array.isArray(value)) return `[redacted:${kind}:array]`;
  if (value !== null && typeof value === 'object') return `[redacted:${kind}:object]`;
  const text = String(value);
  if (kind === 'card') {
    const digits = text.replace(/\D/g, '');
    return digits.length >= 12
      ? `[redacted:card:len=${digits.length}:last4=${digits.slice(-4)}]`
      : `[redacted:card:len=${digits.length}]`;
  }
  return `[redacted:${kind}:len=${text.length}]`;
}

function passesLuhn(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    let digit = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

/**
 * A primary account number: 13–19 digits, an issuer prefix a card network
 * uses (2–6: Mastercard, Amex, Diners, JCB, Visa, Elo, Discover, Hipercard),
 * and a valid Luhn check. The prefix rule keeps millisecond timestamps
 * (which start with 1) and most numeric ids out.
 */
export function isCardNumber(digits: string): boolean {
  return /^[2-6]\d{12,18}$/.test(digits) && passesLuhn(digits);
}

/** The length of the card number at the start of one digit group (the group, or a 13+ digit prefix), or 0. */
function cardPrefixOf(group: string): number {
  for (let length = 13; length <= group.length; length += 1) {
    if (isCardNumber(group.slice(0, length))) return length;
  }
  return 0;
}

interface CardAt {
  /** Digit groups the card number spans. */
  readonly groups: number;
  readonly digits: string;
}

/** Printed in groups: 4-4-4-4, 4-6-5 (Amex), 4-6-4 (Diners). At most five groups are read. */
function groupedCardAt(groups: readonly string[], start: number): CardAt | null {
  let digits = '';
  for (let index = start; index < groups.length && index < start + 5; index += 1) {
    const group = groups[index]!;
    if (index > start && group.length > 7) return null;
    digits += group;
    if (digits.length >= 13 && isCardNumber(digits)) return { groups: index - start + 1, digits };
    if (digits.length > 19) return null;
  }
  return null;
}

/** One group of 13+ digits that starts with a card number, or the grouped form. */
function cardAt(groups: readonly string[], start: number): CardAt | null {
  const first = groups[start] ?? '';
  if (first.length >= 13) {
    const length = cardPrefixOf(first);
    return length > 0 ? { groups: 1, digits: first.slice(0, length) } : null;
  }
  return first.length === 4 ? groupedCardAt(groups, start) : null;
}

/** The index after the short groups (a CVV, an expiry) that follow a card number. */
function afterShortGroups(groups: readonly string[], from: number): number {
  let end = from;
  while (end < groups.length && groups[end]!.length <= 4) end += 1;
  return end;
}

/**
 * One run of digit groups (separated by single spaces or dashes). A card
 * number inside it is removed together with the short groups right after it
 * — the CVV and the expiry a log line tends to print next to it.
 */
function redactDigitRun(run: string): string {
  const parts = run.split(/([ -])/);
  const groups = parts.filter((_part, index) => index % 2 === 0);
  const separators = parts.filter((_part, index) => index % 2 === 1);
  let out = '';
  let index = 0;
  while (index < groups.length) {
    const card = cardAt(groups, index);
    let end = index + 1;
    let piece = groups[index]!;
    if (card) {
      end = afterShortGroups(groups, index + card.groups);
      piece = redactionMarker('card', card.digits);
    }
    out += piece + (end < groups.length ? separators[end - 1]! : '');
    index = end;
  }
  return out;
}

const TOKEN_CHAR = /[A-Za-z0-9._%+@:/=~-]/;
const MAX_TAIL = 64;

/**
 * Drop a token the truncation cut in half: up to 64 trailing token
 * characters (and the single spaces or dashes between digit groups), so the
 * first twelve digits of a card number cannot survive as an unrecognizable
 * fragment. A longer run is a blob, judged whole by the patterns.
 */
function isTokenPart(text: string, at: number): boolean {
  const char = text[at - 1]!;
  if (TOKEN_CHAR.test(char)) return true;
  return (char === ' ' || char === '-') && /\d/.test(text[at - 2] ?? '') && /\d/.test(text[at] ?? '');
}

export function dropCutToken(text: string): string {
  let at = text.length;
  while (at > 0 && text.length - at < MAX_TAIL) {
    if (!isTokenPart(text, at)) return text.slice(0, at);
    at -= 1;
  }
  return at === 0 ? '' : text;
}

function checkDigit(digits: string, weights: readonly number[]): number {
  const sum = weights.reduce((total, weight, index) => total + Number(digits[index]) * weight, 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/** A Brazilian individual tax id (CPF) whose two check digits hold. */
function isCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const first = checkDigit(digits, [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  const second = checkDigit(digits, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return first === Number(digits[9]) && second === Number(digits[10]);
}

/** A Brazilian company tax id (CNPJ) whose two check digits hold. */
function isCnpj(digits: string): boolean {
  if (!/^\d{14}$/.test(digits) || /^(\d)\1{13}$/.test(digits)) return false;
  const first = checkDigit(digits, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const second = checkDigit(digits, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return first === Number(digits[12]) && second === Number(digits[13]);
}

const keepUnless =
  (accept: (match: string) => boolean, kind: RedactionKind) =>
  (match: string): string =>
    accept(match) ? redactionMarker(kind, match) : match;

/**
 * Prefixes of provider OBJECT ids (Stripe's payment intent, charge, event,
 * customer, refund, invoice, subscription, payment method, setup intent…):
 * ids a timeline is searched by, never credentials. A prefix that names a
 * credential (secret, live, test, key, token, api, sk, rk, whsec) never
 * belongs here; `tok_` and `card_` stay out because they stand for a card.
 */
const PROVIDER_OBJECT_ID_PREFIXES: readonly string[] = [
  'pi', 'ch', 'evt', 'cus', 're', 'in', 'sub', 'pm', 'seti', 'txn', 'py', 'po', 'tr', 'prod', 'price', 'acct', 'si', 'ii', 'cs', 'dp',
];

/** Shapes removed wherever they appear in a string. Order matters: specific before general. */
export const BASE_VALUE_PATTERNS: readonly ValuePattern[] = [
  {
    pattern: /\b(?:Bearer|Basic|Token|Digest)[ \t]+[A-Za-z0-9._~+/=-]{6,}/gi,
    kind: 'secret',
    keepPrefix: /^\w+\s+/,
  },
  { pattern: /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}/g, kind: 'secret' },
  // A client secret: the object id followed by `_secret_` (Stripe's PaymentIntent and SetupIntent).
  { pattern: /(?<![A-Za-z0-9_])[a-z]{2,8}_[A-Za-z0-9]{6,}_secret_[A-Za-z0-9]{6,}/g, kind: 'secret' },
  { pattern: /(?<![A-Za-z0-9_])(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{8,}/g, kind: 'secret' },
  { pattern: /(?<![A-Za-z0-9_])whsec_[A-Za-z0-9]{8,}/g, kind: 'secret' },
  // Well-known credential prefixes (source hosting, chat, commerce, package registries).
  {
    pattern: /(?<![A-Za-z0-9_])(?:gh[pousr]|github_pat|glpat|xox[abprs]|shp(?:at|ss|ca|pa)|npm|hf)[_-][A-Za-z0-9_-]{16,}/g,
    kind: 'secret',
  },
  {
    // An opaque high-entropy token: 24+ characters mixing lower case, upper
    // case and digits. Lower-case hex ids (UUIDs), upper-case references and
    // provider OBJECT ids do not match. The object ids are an explicit list of
    // prefixes (`PROVIDER_OBJECT_ID_PREFIXES`): a free `word_` prefix would let
    // `secret_…`, `live_…` or `token_…` through.
    pattern: new RegExp(
      `(?<![A-Za-z0-9_-])(?!(?:${PROVIDER_OBJECT_ID_PREFIXES.join('|')})_[A-Za-z0-9]{6,}(?![A-Za-z0-9_-]))` +
        '(?=[A-Za-z0-9_-]*[a-z])(?=[A-Za-z0-9_-]*[A-Z])(?=[A-Za-z0-9_-]*\\d)[A-Za-z0-9_-]{24,}',
      'g',
    ),
    kind: 'secret',
    heuristic: true,
  },
  { pattern: /(?<![\w+])\+\d{10,15}(?!\d)/g, kind: 'pii' },
  { pattern: /(?<!\d)\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}(?!\d)/g, kind: 'pii' },
  { pattern: /(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/g, kind: 'pii' },
  // Runs of digit groups of at most 19 digits each; a longer run (a 44-digit fiscal key) never matches.
  { pattern: /(?<!\d)\d{1,19}(?:[ -]\d{1,19})*(?!\d)/g, kind: 'card', replace: redactDigitRun },
  { pattern: /(?<!\d)\d{11}(?!\d)/g, kind: 'pii', replace: keepUnless(isCpf, 'pii') },
  { pattern: /(?<!\d)\d{14}(?!\d)/g, kind: 'pii', replace: keepUnless(isCnpj, 'pii') },
  {
    pattern:
      /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,8}\.[A-Za-z]{2,24}(?![A-Za-z0-9-])/g,
    kind: 'pii',
  },
];

/**
 * `name=value`, `name: value`, `"name": "value"` inside free text. The name is
 * judged by the key classifier. The pattern reads at most 512 characters of
 * the value (an escaped quote included); where a sensitive value goes on,
 * {@link valueEndAt} finds its real end.
 */
export const KEY_VALUE_IN_TEXT =
  /(?<![A-Za-z0-9_.[\]-])(["']?)([A-Za-z_][A-Za-z0-9_.[\]-]{0,63})\1[ \t]*[:=][ \t]*(?:"((?:[^"\\\n]|\\.){0,512})|'((?:[^'\\\n]|\\.){0,512})|([^\s"'&,;}<>]{1,512}))/g;

const BARE_VALUE_END = /[\s"'&,;}<>]/;

/**
 * Where a value that starts at `start` ends: the closing quote (skipping
 * escaped ones) or the end of the line for a quoted value, the first
 * delimiter for a bare one. Called once per sensitive value, and the scan
 * resumes after it, so the whole text is still read once.
 */
export function valueEndAt(input: string, start: number, quote: string | null): number {
  let at = start;
  while (at < input.length) {
    const char = input[at]!;
    if (quote !== null && char === '\\') {
      at += 2;
      continue;
    }
    if (quote !== null ? char === quote || char === '\n' : BARE_VALUE_END.test(char)) break;
    at += 1;
  }
  return Math.min(at, input.length);
}

/** `<name attr="…">value</name>`, with or without a namespace prefix (fiscal XML). */
export const XML_ELEMENT_IN_TEXT = /<([A-Za-z_][\w.:-]{0,127})((?:\s[^<>]{0,512})?)>([^<]{1,4096})<\/\1\s*>/g;

export function isMarker(value: string): boolean {
  return value.startsWith('[redacted:');
}

/**
 * The markers already written, `[start, end)`. Asked with increasing
 * positions (a regex walking forward), so one pointer is enough.
 */
export class MarkerCursor {
  private readonly ranges: (readonly [number, number])[] = [];
  private next = 0;

  constructor(input: string) {
    for (const match of input.matchAll(/\[redacted:[a-z]+:[^\]]{0,64}\]/g)) {
      this.ranges.push([match.index, match.index + match[0].length]);
    }
  }

  /** The end of the marker that contains `position`, or null. */
  endOfMarkerAt(position: number): number | null {
    while (this.next < this.ranges.length && this.ranges[this.next]![1] <= position) this.next += 1;
    const range = this.ranges[this.next];
    return range && range[0] <= position ? range[1] : null;
  }
}
