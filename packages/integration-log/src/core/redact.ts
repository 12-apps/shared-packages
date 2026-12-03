/**
 * Redaction — a secret must never reach a sink.
 *
 * This library persists request and response bodies and headers by design,
 * which makes it the most likely place in a system to leak a credential. So
 * redaction lives HERE, in the core, and runs ONCE on every attempt before
 * fan-out: a sink only ever receives the output of {@link redactAttempt}, and
 * the next sink somebody writes cannot forget to redact.
 *
 * DENY BY DEFAULT. A value is removed when its KEY looks like a credential or
 * a personal identifier (header names, body keys at any depth, query-string
 * parameters), and anywhere a STRING carries the shape of one (a bearer
 * token, a JWT, a provider secret key, a card number that passes Luhn, an
 * e-mail address, a formatted tax id, an international phone number). Over-
 * redaction costs a diagnosis a detail; under-redaction costs a rotation.
 *
 * Callers may ADD rules per integration ({@link RedactionRules}); there is no
 * way to remove a base rule, by construction: the base lists are module
 * constants that {@link createRedactor} always includes.
 *
 * What replaces a value is a TYPED MARKER that keeps its shape and never its
 * content: `[redacted:secret:len=40]`, `[redacted:pii:len=11]`, and for a
 * card number the last four digits, which is what a support conversation
 * needs (`[redacted:card:len=16:last4=4242]`).
 */
import type { AttemptError, AttemptRequest, AttemptResponse, HeaderMap } from './types';
import type { RedactionKind, ValuePattern } from './redact-rules';
import {
  BASE_VALUE_PATTERNS,
  CARD_CONTEXT_KEYS,
  globalCopy,
  keyKindFrom,
  normalizeKey,
  passesLuhn,
  redactionMarker,
} from './redact-rules';

export type { RedactionKind } from './redact-rules';
export { normalizeKey, redactionMarker } from './redact-rules';


/** Rules a caller adds on top of the base set. Nothing here can remove one. */
export interface RedactionRules {
  /**
   * Extra keys (header names, body keys, query parameters) whose value is
   * removed. A string matches the normalized key exactly (lower-case, only
   * letters and digits: `X-Merchant-Key` → `xmerchantkey`); a RegExp is
   * tested against the normalized key.
   */
  readonly keys?: readonly (string | RegExp)[];
  /** Extra shapes removed wherever they appear inside a string. */
  readonly values?: readonly RegExp[];
}

export interface Redactor {
  /** Any JSON-like value: objects and arrays are walked, strings scanned. */
  value(input: unknown): unknown;
  headers(input: HeaderMap | undefined): HeaderMap | undefined;
  url(input: string): string;
  text(input: string): string;
  /** Whether {@link text} would change this string — i.e. it carries a secret shape. */
  isSensitiveText(input: string): boolean;
}

const MAX_DEPTH = 32;

function splitOnce(input: string, separator: string): [string, string | null] {
  const at = input.indexOf(separator);
  return at === -1 ? [input, null] : [input.slice(0, at), input.slice(at + 1)];
}

function safeDecode(input: string): string {
  try {
    return decodeURIComponent(input.replace(/\+/g, ' '));
  } catch {
    return input;
  }
}

const FORM_ENCODED = /^[^=&\s{[]+=[^&\s]*(?:&[^=&\s]+=[^&\s]*)*$/;

function isRedactable(value: unknown): boolean {
  return value !== null && value !== undefined && typeof value !== 'boolean';
}

function isCardNumberLiteral(input: unknown): input is number {
  return typeof input === 'number' && Number.isInteger(input) && passesLuhn(String(input));
}

function looksLikeJson(trimmed: string): boolean {
  return trimmed.startsWith('{') || trimmed.startsWith('[');
}

class RuleRedactor implements Redactor {
  private readonly extraKeys: readonly (string | RegExp)[];
  private readonly patterns: readonly ValuePattern[];

  constructor(extra: RedactionRules) {
    this.extraKeys = extra.keys ?? [];
    this.patterns = [
      ...BASE_VALUE_PATTERNS,
      ...(extra.values ?? []).map((pattern) => ({ pattern: globalCopy(pattern), kind: 'secret' as const })),
    ];
  }

  private keyKind(key: string): RedactionKind | null {
    return keyKindFrom(normalizeKey(key), this.extraKeys);
  }

  text(input: string): string {
    let output = input;
    for (const { pattern, kind, accept, keepPrefix } of this.patterns) {
      pattern.lastIndex = 0;
      output = output.replace(pattern, (match) => {
        if (accept && !accept(match)) return match;
        const prefix = keepPrefix ? (keepPrefix.exec(match)?.[0] ?? '') : '';
        return `${prefix}${redactionMarker(kind, match.slice(prefix.length))}`;
      });
    }
    return output;
  }

  isSensitiveText(input: string): boolean {
    return this.text(input) !== input;
  }

  private walk(input: unknown, depth: number, inCard: boolean, seen: WeakSet<object>): unknown {
    if (typeof input === 'string') return this.text(input);
    // A card number sent as a JSON number, under a key no rule names.
    if (isCardNumberLiteral(input)) return redactionMarker('card', input);
    if (input === null || typeof input !== 'object') return input;
    if (depth >= MAX_DEPTH) return '[truncated:depth]';
    if (seen.has(input)) return '[circular]';
    seen.add(input);
    if (Array.isArray(input)) return input.map((item) => this.walk(item, depth + 1, inCard, seen));
    return this.walkObject(input as Record<string, unknown>, depth, inCard, seen);
  }

  private walkObject(
    input: Record<string, unknown>,
    depth: number,
    inCard: boolean,
    seen: WeakSet<object>,
  ): Record<string, unknown> {
    const output: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      const normalized = normalizeKey(key);
      const cardKind = inCard ? (CARD_CONTEXT_KEYS.get(normalized) ?? null) : null;
      const kind = keyKindFrom(normalized, this.extraKeys) ?? cardKind;
      output[key] =
        kind && isRedactable(value)
          ? redactionMarker(kind, value)
          : this.walk(value, depth + 1, inCard || normalized.includes('card'), seen);
    }
    return output;
  }

  value(input: unknown): unknown {
    if (typeof input === 'string') return this.stringValue(input);
    if (input instanceof Uint8Array || input instanceof ArrayBuffer) {
      return `[binary:len=${input.byteLength}]`;
    }
    return this.walk(input, 0, false, new WeakSet());
  }

  private stringValue(input: string): unknown {
    const trimmed = input.trim();
    if (looksLikeJson(trimmed)) {
      try {
        return this.walk(JSON.parse(trimmed) as unknown, 0, false, new WeakSet());
      } catch {
        return this.text(input);
      }
    }
    return FORM_ENCODED.test(trimmed) ? this.formValue(trimmed) : this.text(input);
  }

  private formValue(input: string): Record<string, unknown> {
    const output: Record<string, unknown> = {};
    for (const pair of input.split('&')) {
      const [rawKey, rawValue] = splitOnce(pair, '=');
      const key = safeDecode(rawKey);
      const decoded = safeDecode(rawValue ?? '');
      const kind = this.keyKind(key);
      output[key] = kind ? redactionMarker(kind, decoded) : this.text(decoded);
    }
    return output;
  }

  headers(input: HeaderMap | undefined): HeaderMap | undefined {
    if (!input) return undefined;
    const output: Record<string, string> = {};
    for (const [name, raw] of Object.entries(input)) {
      const kind = this.keyKind(name);
      output[name.toLowerCase()] = kind ? redactionMarker(kind, raw) : this.text(String(raw));
    }
    return output;
  }

  private queryPair(pair: string): string {
    const [rawKey, rawValue] = splitOnce(pair, '=');
    if (rawValue === null) return this.text(pair);
    const kind = this.keyKind(safeDecode(rawKey));
    if (kind) return `${rawKey}=${redactionMarker(kind, safeDecode(rawValue))}`;
    const decoded = safeDecode(rawValue);
    const cleaned = this.text(decoded);
    return cleaned === decoded ? pair : `${rawKey}=${cleaned}`;
  }

  url(input: string): string {
    const [beforeHash, hash] = splitOnce(input, '#');
    const [base, search] = splitOnce(beforeHash, '?');
    const withoutUserinfo = base.replace(
      /^([a-z][a-z0-9+.-]*:\/\/)([^@/?#]+)@/i,
      (_match, scheme: string, userinfo: string) => `${scheme}${redactionMarker('secret', userinfo)}@`,
    );
    let output = this.text(withoutUserinfo);
    if (search !== null) output += `?${search.split('&').map((pair) => this.queryPair(pair)).join('&')}`;
    if (hash !== null) output += `#${this.text(hash)}`;
    return output;
  }
}

/** Build a redactor: the base rules plus the caller's additions. */
export function createRedactor(extra: RedactionRules = {}): Redactor {
  return new RuleRedactor(extra);
}

const MAX_ERROR_MESSAGE = 2000;
const MAX_ERROR_FIELD = 200;

function redactRequest(request: AttemptRequest, redactor: Redactor): AttemptRequest {
  return {
    ...(request.method !== undefined ? { method: request.method.toUpperCase().slice(0, 16) } : {}),
    ...(request.url !== undefined ? { url: redactor.url(request.url) } : {}),
    ...(request.headers !== undefined ? { headers: redactor.headers(request.headers) } : {}),
    ...(request.body !== undefined ? { body: redactor.value(request.body) } : {}),
  };
}

function redactResponse(response: AttemptResponse, redactor: Redactor): AttemptResponse {
  return {
    ...(response.status !== undefined ? { status: response.status } : {}),
    ...(response.headers !== undefined ? { headers: redactor.headers(response.headers) } : {}),
    ...(response.body !== undefined ? { body: redactor.value(response.body) } : {}),
  };
}

function redactError(error: AttemptError, redactor: Redactor): AttemptError {
  return {
    class: redactor.text(String(error.class)).slice(0, MAX_ERROR_FIELD),
    message: redactor.text(String(error.message)).slice(0, MAX_ERROR_MESSAGE),
    ...(error.code !== undefined ? { code: redactor.text(String(error.code)).slice(0, MAX_ERROR_FIELD) } : {}),
  };
}

/** The exchange half of an attempt, redacted. Used by the recorder only. */
export function redactExchange(
  exchange: { request?: AttemptRequest; response?: AttemptResponse; error?: AttemptError },
  redactor: Redactor,
): { request?: AttemptRequest; response?: AttemptResponse; error?: AttemptError } {
  return {
    ...(exchange.request ? { request: redactRequest(exchange.request, redactor) } : {}),
    ...(exchange.response ? { response: redactResponse(exchange.response, redactor) } : {}),
    ...(exchange.error ? { error: redactError(exchange.error, redactor) } : {}),
  };
}
