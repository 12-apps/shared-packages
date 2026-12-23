/**
 * The ONE key classifier. Headers, JSON bodies, form bodies, URL query
 * parameters and `name=value` / `"name": value` / `<name>value</name>` shapes
 * inside free text all ask {@link KeyClassifier.classify} — so a key that is
 * removed on one path is removed on every path.
 *
 * DENY BY DEFAULT for the credential families: any key that ends in `key`
 * (`x-merchant-key`, `client_key`, `ocp-apim-subscription-key`) except a short
 * list of keys that are known not to carry secrets (`idempotency-key`), any
 * key ending in `auth`, `pass` or `pin`, and the fragments in
 * {@link KEY_FRAGMENTS}. The base lists are module constants: a caller can
 * add keys, never remove one.
 */

/** What kind of value a marker stands for. */
export type RedactionKind = 'secret' | 'card' | 'pii';

/**
 * Where a key was found. `query` is a URL query string or a form body, where
 * `code` is an OAuth authorization code; in a JSON body `code` is almost
 * always an error code and stays.
 */
export type KeyContext = 'structured' | 'query';

/** `X-Api-Key` → `xapikey`. */
export function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Normalized keys removed when they match EXACTLY. */
const EXACT_KEYS: ReadonlyMap<string, RedactionKind> = new Map([
  ['pan', 'card'],
  ['cvv2', 'secret'],
  ['cvn', 'secret'],
  ['pincode', 'secret'],
  ['pinblock', 'secret'],
  ['otp', 'secret'],
  ['mfa', 'secret'],
  ['session', 'secret'],
  ['sessionid', 'secret'],
  ['sid', 'secret'],
  ['encrypted', 'secret'],
  ['encryptedcard', 'secret'],
  ['key', 'secret'],
  ['authkey', 'secret'],
  ['authcode', 'secret'],
  ['authvalue', 'secret'],
  ['authheader', 'secret'],
  // A signature as 99Food names it, in its signed calls and on its webhooks. Exact: `design` and `callsign` are words.
  ['sign', 'secret'],
  ['didiheadersign', 'secret'],
  ['passcode', 'secret'],
  // OAuth client authentication and token exchange (RFC 7521/7523, RFC 8693).
  ['assertion', 'secret'],
  ['clientassertion', 'secret'],
  ['samlassertion', 'secret'],
  ['document', 'pii'],
  ['documento', 'pii'],
  ['documentnumber', 'pii'],
  ['nationalid', 'pii'],
  ['ssn', 'pii'],
  ['expmonth', 'pii'],
  ['expyear', 'pii'],
  ['expiry', 'pii'],
  ['expirydate', 'pii'],
  ['expirationdate', 'pii'],
  ['cardexpiry', 'pii'],
]);

/**
 * Only in a query string, a form body, or a JSON object that is an OAuth
 * request (see `OAUTH_SIBLING_KEYS`): elsewhere `code` is an error code.
 */
const QUERY_KEYS: ReadonlyMap<string, RedactionKind> = new Map([['code', 'secret']]);

/** A JSON object holding one of these is an OAuth request, and its keys are judged as a query string's. */
export const OAUTH_SIBLING_KEYS: ReadonlySet<string> = new Set([
  'granttype',
  'redirecturi',
  'codeverifier',
  'codechallenge',
  'clientassertiontype',
]);

/** Normalized key FRAGMENTS: a key containing one of these is removed. */
const KEY_FRAGMENTS: readonly (readonly [string, RedactionKind])[] = [
  ['cardnumber', 'card'],
  ['authorization', 'secret'],
  ['token', 'secret'],
  ['secret', 'secret'],
  ['password', 'secret'],
  ['passwd', 'secret'],
  ['passphrase', 'secret'],
  ['pwd', 'secret'],
  ['apikey', 'secret'],
  ['accesskey', 'secret'],
  ['privatekey', 'secret'],
  ['credential', 'secret'],
  ['cookie', 'secret'],
  ['signature', 'secret'],
  ['codeverifier', 'secret'],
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

/** Keys ending in `key` that are known to carry no secret. */
const NON_SECRET_KEYS: ReadonlySet<string> = new Set([
  'idempotencykey',
  'xidempotencykey',
  'cachekey',
  'sortkey',
  'primarykey',
  'foreignkey',
  'partitionkey',
  'routingkey',
  'dedupkey',
  'dedupekey',
  'deduplicationkey',
  'publickey',
  'publishablekey',
]);

/** Keys ending in `pass`/`pin` that are words, not secrets. */
const NON_SECRET_SUFFIXED: ReadonlySet<string> = new Set(['bypass', 'compass', 'surpass', 'spin']);

/**
 * Inside an object (or a bracketed form key) reached through a key containing
 * `card`, these identify the instrument or its holder (PagBank's
 * `card.number`, the vault `card.id`, the expiry and the holder's name).
 */
const CARD_CONTEXT_KEYS: ReadonlyMap<string, RedactionKind> = new Map([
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

function suffixKind(normalized: string): RedactionKind | null {
  if (NON_SECRET_KEYS.has(normalized) || NON_SECRET_SUFFIXED.has(normalized)) return null;
  const suffixes = ['key', 'auth', 'pass', 'pin'];
  return suffixes.some((suffix) => normalized.endsWith(suffix)) ? 'secret' : null;
}

function fragmentKind(normalized: string): RedactionKind | null {
  for (const [fragment, kind] of KEY_FRAGMENTS) {
    if (normalized.includes(fragment)) return kind;
  }
  return null;
}

/** A caller's RegExp, made stateless: `test()` on a /g or /y RegExp moves `lastIndex`. */
function statelessCopy(pattern: RegExp): RegExp {
  return new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ''));
}

/** A key whose object holds a card's fields (`card`, `credit_card`, `cartao`): its children are judged in card context. */
export function isCardContainer(normalized: string): boolean {
  return normalized.includes('card') || normalized.includes('cartao');
}

export interface KeyClassifier {
  /** One normalized key segment. `inCard`: an ancestor key is a card container ({@link isCardContainer}). */
  classify(normalized: string, context: KeyContext, inCard: boolean): RedactionKind | null;
  /**
   * A raw key that may be a path (`card[cvc]`, `billing.email`): the whole,
   * then each segment. `inCard`: the key sits inside a card's object.
   */
  classifyPath(rawKey: string, context: KeyContext, inCard?: boolean): RedactionKind | null;
}

export function createKeyClassifier(extraKeys: readonly (string | RegExp)[] = []): KeyClassifier {
  const extraNames = new Set(extraKeys.filter((rule): rule is string => typeof rule === 'string').map(normalizeKey));
  const extraPatterns = extraKeys.filter((rule): rule is RegExp => rule instanceof RegExp).map(statelessCopy);

  const extraKind = (normalized: string): RedactionKind | null =>
    extraNames.has(normalized) || extraPatterns.some((pattern) => pattern.test(normalized)) ? 'secret' : null;

  const classify = (normalized: string, context: KeyContext, inCard: boolean): RedactionKind | null =>
    EXACT_KEYS.get(normalized) ??
    (context === 'query' ? (QUERY_KEYS.get(normalized) ?? null) : null) ??
    fragmentKind(normalized) ??
    suffixKind(normalized) ??
    extraKind(normalized) ??
    (inCard ? (CARD_CONTEXT_KEYS.get(normalized) ?? null) : null);

  const classifyPath = (rawKey: string, context: KeyContext, inCardObject = false): RedactionKind | null => {
    const whole = classify(normalizeKey(rawKey), context, inCardObject);
    if (whole) return whole;
    let inCard = inCardObject;
    for (const segment of rawKey.split(/[[\].]+/)) {
      const normalized = normalizeKey(segment);
      if (normalized === '') continue;
      const kind = classify(normalized, context, inCard);
      if (kind) return kind;
      inCard ||= isCardContainer(normalized);
    }
    return null;
  };

  return { classify, classifyPath };
}
