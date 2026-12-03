/**
 * The base redaction rules: the keys, key fragments and value shapes that are
 * always removed, and the marker that replaces them. Module constants on
 * purpose — {@link createRedactor} in `./redact` always includes them, so no
 * caller can turn one off.
 */

/** What kind of value a marker stands for. */
export type RedactionKind = 'secret' | 'card' | 'pii';

/** Normalized keys that are removed when they match EXACTLY. */
const EXACT_KEYS: ReadonlyMap<string, RedactionKind> = new Map([
  ['pan', 'card'],
  ['cvv', 'secret'],
  ['cvv2', 'secret'],
  ['cvc', 'secret'],
  ['securitycode', 'secret'],
  ['pin', 'secret'],
  ['otp', 'secret'],
  ['session', 'secret'],
  ['encrypted', 'secret'],
  ['encryptedcard', 'secret'],
  ['cpf', 'pii'],
  ['cnpj', 'pii'],
  ['taxid', 'pii'],
  ['documentnumber', 'pii'],
  ['nationalid', 'pii'],
  ['ssn', 'pii'],
]);

/** Normalized key FRAGMENTS: a key containing one of these is removed. */
const KEY_FRAGMENTS: readonly (readonly [string, RedactionKind])[] = [
  ['cardnumber', 'card'],
  ['authorization', 'secret'],
  ['token', 'secret'],
  ['secret', 'secret'],
  ['password', 'secret'],
  ['passwd', 'secret'],
  ['apikey', 'secret'],
  ['accesskey', 'secret'],
  ['privatekey', 'secret'],
  ['credential', 'secret'],
  ['cookie', 'secret'],
  ['signature', 'secret'],
  ['cvv', 'secret'],
  ['cvc', 'secret'],
  ['securitycode', 'secret'],
  ['email', 'pii'],
  ['phone', 'pii'],
  ['mobile', 'pii'],
  ['cpf', 'pii'],
  ['cnpj', 'pii'],
  ['taxid', 'pii'],
];

/**
 * Inside an object reached through a key containing `card`, these identify
 * the instrument or its holder (PagBank's `card.number`, the vault `card.id`,
 * the expiry and the holder's name).
 */
export const CARD_CONTEXT_KEYS: ReadonlyMap<string, RedactionKind> = new Map([
  ['number', 'card'],
  ['id', 'secret'],
  ['expmonth', 'pii'],
  ['expyear', 'pii'],
  ['expiry', 'pii'],
  ['expiration', 'pii'],
  ['expirationdate', 'pii'],
  ['holder', 'pii'],
  ['holdername', 'pii'],
  ['name', 'pii'],
]);

export interface ValuePattern {
  readonly pattern: RegExp;
  readonly kind: RedactionKind;
  /** A further check on the match (Luhn for card numbers). */
  readonly accept?: (match: string) => boolean;
  /** Keep this prefix of the match visible (the scheme of `Bearer xxx`). */
  readonly keepPrefix?: RegExp;
}

/** Shapes removed wherever they appear in a string. Order matters. */
export const BASE_VALUE_PATTERNS: readonly ValuePattern[] = [
  {
    pattern: /\b(?:Bearer|Basic|Token|Digest)\s+[A-Za-z0-9._~+/=-]{6,}/gi,
    kind: 'secret',
    keepPrefix: /^\w+\s+/,
  },
  { pattern: /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}/g, kind: 'secret' },
  {
    // A credential-named parameter inside a URL that sits in a body or a message.
    pattern: /[?&;][A-Za-z0-9_.-]*(?:token|secret|key|password|signature|auth)[A-Za-z0-9_.-]*=[^&#\s"']+/gi,
    kind: 'secret',
    keepPrefix: /^[?&;][^=]+=/,
  },
  { pattern: /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{8,}/g, kind: 'secret' },
  { pattern: /\bwhsec_[A-Za-z0-9]{8,}/g, kind: 'secret' },
  {
    // An opaque high-entropy token: 24+ characters mixing lower case, upper
    // case and digits. Lower-case hex ids (UUIDs) and upper-case references
    // do not match, so ordinary identifiers survive.
    pattern: /\b(?=[A-Za-z0-9_-]*[a-z])(?=[A-Za-z0-9_-]*[A-Z])(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{24,}/g,
    kind: 'secret',
  },
  { pattern: /\b(?:\d[ -]?){12,18}\d\b/g, kind: 'card', accept: passesLuhn },
  { pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, kind: 'pii' },
  { pattern: /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, kind: 'pii' },
  { pattern: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, kind: 'pii' },
  { pattern: /\+\d{10,15}\b/g, kind: 'pii' },
];

/** `X-Api-Key` → `xapikey`. */
export function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function passesLuhn(candidate: string): boolean {
  const digits = candidate.replace(/\D/g, '');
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

export function globalCopy(pattern: RegExp): RegExp {
  return new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
}

export function keyKindFrom(normalized: string, extraKeys: readonly (string | RegExp)[]): RedactionKind | null {
  const exact = EXACT_KEYS.get(normalized);
  if (exact) return exact;
  for (const [fragment, kind] of KEY_FRAGMENTS) {
    if (normalized.includes(fragment)) return kind;
  }
  for (const rule of extraKeys) {
    if (typeof rule === 'string' ? normalizeKey(rule) === normalized : rule.test(normalized)) {
      return 'secret';
    }
  }
  return null;
}
