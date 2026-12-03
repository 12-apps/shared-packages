/**
 * Redaction — a secret must never reach a sink.
 *
 * This library persists request and response bodies and headers by design,
 * which makes it the most likely place in a system to leak a credential. So
 * redaction lives HERE, in the core, and runs ONCE on every attempt before
 * fan-out: a sink only ever receives the output of {@link redactExchange}, and
 * the next sink somebody writes cannot forget to redact.
 *
 * DENY BY DEFAULT. A value is removed when its KEY looks like a credential or
 * a personal identifier — one classifier (`./redact-keys`) for header names,
 * body keys at any depth, form and query keys (`card[cvc]` included), and the
 * `name=value`, `"name": value` and `<name>value</name>` shapes inside free
 * text — and anywhere a STRING carries the shape of one (`./redact-values`: a
 * bearer token, a JWT, a provider secret key, a card number, an e-mail
 * address, a tax id, an international phone number). Over-redaction costs a
 * diagnosis a detail; under-redaction costs a rotation.
 *
 * BOUNDED. Every pattern is linear, and the recorder truncates a body to
 * twice its cap BEFORE it gets here, so redaction cannot stall the caller.
 *
 * Callers may ADD rules per integration ({@link RedactionRules}); there is no
 * way to remove a base rule. A caller's RegExp is copied without its `g`/`y`
 * flags, so its `lastIndex` never skips a match.
 *
 * What replaces a value is a TYPED MARKER that keeps its shape and never its
 * content: `[redacted:secret:len=40]`, `[redacted:pii:len=11]`, and for a
 * card number the last four digits (`[redacted:card:len=16:last4=4242]`).
 */
import type { KeyClassifier, KeyContext, RedactionKind } from './redact-keys';
import { createKeyClassifier, normalizeKey, OAUTH_SIBLING_KEYS } from './redact-keys';
import type { ValuePattern } from './redact-values';
import {
  BASE_VALUE_PATTERNS,
  KEY_VALUE_IN_TEXT,
  MarkerCursor,
  XML_ELEMENT_IN_TEXT,
  isCardNumber,
  isMarker,
  redactionMarker,
} from './redact-values';
import type { AttemptError, AttemptRequest, AttemptResponse, HeaderMap } from './types';

export type { RedactionKind } from './redact-keys';
export { normalizeKey } from './redact-keys';
export { redactionMarker } from './redact-values';

/** Rules a caller adds on top of the base set. Nothing here can remove one. */
export interface RedactionRules {
  /**
   * Extra keys (header names, body keys, form and query keys) whose value is
   * removed. A string matches the normalized key exactly (lower-case, only
   * letters and digits: `X-Merchant-Key` → `xmerchantkey`); a RegExp is
   * tested against the normalized key.
   */
  readonly keys?: readonly (string | RegExp)[];
  /** Extra shapes removed wherever they appear inside a string. Keep them linear. */
  readonly values?: readonly RegExp[];
}

export interface Redactor {
  /** Any JSON-like value: objects and arrays are walked, strings scanned. */
  value(input: unknown): unknown;
  headers(input: HeaderMap | undefined): HeaderMap | undefined;
  url(input: string): string;
  text(input: string): string;
  /**
   * Whether {@link text} would change this string. `heuristics: false` skips
   * the guesses (an opaque high-entropy token) and keeps only the shapes —
   * the test for a value the caller names as an id.
   */
  isSensitiveText(input: string, options?: { readonly heuristics?: boolean }): boolean;
}

const MAX_DEPTH = 32;
/** Objects and arrays visited in one value; past it, the rest is `[truncated:size]`. */
const MAX_NODES = 20_000;
const MAX_URL = 8_192;
const MAX_HEADER_INPUT = 4_096;
const MAX_FORM_KEY = 256;

function splitOnce(input: string, separator: string): [string, string | null] {
  const at = input.indexOf(separator);
  return at === -1 ? [input, null] : [input.slice(0, at), input.slice(at + 1)];
}

function safeDecode(input: string): string {
  try {
    return decodeURIComponent(input.replace(/\+/g, ' '));
  } catch {
    return input.replace(/\+/g, ' ');
  }
}

/** `a=1&b[c]=x y` — every `&`-separated part has a non-empty key without whitespace. */
function isFormEncoded(trimmed: string): boolean {
  if (trimmed === '' || trimmed.includes('\n')) return false;
  return trimmed.split('&').every((pair) => {
    const at = pair.indexOf('=');
    return at > 0 && at <= MAX_FORM_KEY && !/\s/.test(pair.slice(0, at));
  });
}

function isRedactable(value: unknown): boolean {
  return value !== null && value !== undefined && typeof value !== 'boolean';
}

function looksLikeJson(trimmed: string): boolean {
  return trimmed.startsWith('{') || trimmed.startsWith('[');
}


function scalar(input: number | bigint): unknown {
  const digits = String(input);
  if (isCardNumber(digits) && (typeof input === 'bigint' || Number.isInteger(input))) return redactionMarker('card', digits);
  return typeof input === 'bigint' ? digits : input;
}

/** A name right after `?` or `&` is a query parameter, where `code` is an OAuth code. */
function contextAt(input: string, index: number, quote: string | undefined): KeyContext {
  return !quote && '?&'.includes(input[index - 1] ?? '') ? 'query' : 'structured';
}

/** An OAuth request body in JSON judges `code` as its form-encoded twin would. */
function keyContextOf(entries: readonly (readonly [string, unknown])[]): KeyContext {
  return entries.some(([key]) => OAUTH_SIBLING_KEYS.has(normalizeKey(key))) ? 'query' : 'structured';
}

const NOT_A_LEAF = Symbol('not-a-leaf');

/** Objects with a fixed rendering: a date as ISO text, binary by its size. */
function leafOf(input: object): unknown {
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input.toISOString();
  if (input instanceof Uint8Array || input instanceof ArrayBuffer) return `[binary:len=${input.byteLength}]`;
  return NOT_A_LEAF;
}

interface WalkState {
  readonly ancestors: Set<object>;
  nodes: number;
}

class RuleRedactor implements Redactor {
  private readonly keys: KeyClassifier;
  private readonly patterns: readonly ValuePattern[];

  constructor(extra: RedactionRules) {
    this.keys = createKeyClassifier(extra.keys);
    this.patterns = [
      ...BASE_VALUE_PATTERNS,
      ...(extra.values ?? []).map((pattern) => ({
        pattern: new RegExp(pattern.source, `${pattern.flags.replace(/[gy]/g, '')}g`),
        kind: 'secret' as const,
      })),
    ];
  }

  private applyPatterns(input: string, heuristics: boolean): string {
    let output = input;
    for (const pattern of this.patterns) {
      if (pattern.heuristic && !heuristics) continue;
      pattern.pattern.lastIndex = 0;
      output = output.replace(pattern.pattern, (match) => this.replaceMatch(pattern, match));
    }
    return output;
  }

  private replaceMatch({ kind, replace, keepPrefix }: ValuePattern, match: string): string {
    if (replace) return replace(match);
    const prefix = keepPrefix ? (keepPrefix.exec(match)?.[0] ?? '') : '';
    return `${prefix}${redactionMarker(kind, match.slice(prefix.length))}`;
  }

  /** The value of one `name=value` match, and the kind it must be redacted as (null: keep it). */
  private judge(match: RegExpExecArray, input: string): { kind: RedactionKind | null; value: string; valueStart: number; quoted: boolean } {
    const [whole, quote, name, doubleQuoted, singleQuoted, bare] = match;
    const quoted = doubleQuoted !== undefined || singleQuoted !== undefined;
    const value = doubleQuoted ?? singleQuoted ?? bare ?? '';
    const valueStart = match.index + whole.length - value.length - (quoted ? 1 : 0);
    if (value === '' || isMarker(value)) return { kind: null, value, valueStart, quoted };
    return { kind: this.keys.classifyPath(name!, contextAt(input, match.index, quote)), value, valueStart, quoted };
  }

  /**
   * `name=value` shapes. An exec loop rather than `replace`: when the name is
   * harmless, scanning resumes at its VALUE, so `note: key=…` still finds `key`.
   * Text inside a marker already written is skipped.
   */
  private keyValues(input: string): string {
    const pattern = new RegExp(KEY_VALUE_IN_TEXT.source, 'g');
    const markers = new MarkerCursor(input);
    let output = '';
    let copied = 0;
    for (let match = pattern.exec(input); match; match = pattern.exec(input)) {
      const markerEnd = markers.endOfMarkerAt(match.index);
      if (markerEnd !== null) {
        pattern.lastIndex = markerEnd;
        continue;
      }
      const { kind, value, valueStart, quoted } = this.judge(match, input);
      if (!kind) {
        pattern.lastIndex = Math.max(valueStart - (quoted ? 1 : 0), match.index + 1);
        continue;
      }
      output += `${input.slice(copied, valueStart)}${redactionMarker(kind, value)}`;
      copied = valueStart + value.length;
      pattern.lastIndex = match.index + match[0].length;
    }
    return output + input.slice(copied);
  }

  private xmlElements(input: string): string {
    const pattern = new RegExp(XML_ELEMENT_IN_TEXT.source, 'g');
    return input.replace(pattern, (match: string, name: string, attributes: string, content: string) => {
      const kind = isMarker(content) ? null : this.keys.classifyPath(name.split(':').pop() ?? name, 'structured');
      return kind ? `<${name}${attributes}>${redactionMarker(kind, content)}</${name}>` : match;
    });
  }

  private scan(input: string, heuristics: boolean): string {
    try {
      return this.xmlElements(this.keyValues(this.applyPatterns(input, heuristics)));
    } catch {
      // A rule that throws must not let the value through: fail closed.
      return redactionMarker('secret', input);
    }
  }

  text(input: string): string {
    return this.scan(input, true);
  }

  isSensitiveText(input: string, options: { readonly heuristics?: boolean } = {}): boolean {
    return this.scan(input, options.heuristics ?? true) !== input;
  }

  private walk(input: unknown, depth: number, inCard: boolean, state: WalkState): unknown {
    if (typeof input === 'string') return this.text(input);
    if (typeof input === 'number' || typeof input === 'bigint') return scalar(input);
    if (input === null || typeof input !== 'object') return typeof input === 'function' ? undefined : input;
    return this.walkNode(input, depth, inCard, state);
  }

  private walkNode(input: object, depth: number, inCard: boolean, state: WalkState): unknown {
    state.nodes += 1;
    if (state.nodes > MAX_NODES) return '[truncated:size]';
    if (depth >= MAX_DEPTH) return '[truncated:depth]';
    const leaf = leafOf(input);
    if (leaf !== NOT_A_LEAF) return leaf;
    if (state.ancestors.has(input)) return '[circular]';
    state.ancestors.add(input);
    try {
      return this.walkContainer(input, depth, inCard, state);
    } finally {
      state.ancestors.delete(input);
    }
  }

  private walkContainer(input: object, depth: number, inCard: boolean, state: WalkState): unknown {
    const toJson = (input as { toJSON?: unknown }).toJSON;
    if (typeof toJson === 'function') return this.walk(toJson.call(input) as unknown, depth + 1, inCard, state);
    if (input instanceof Map) return this.walkObject(Object.fromEntries(input), depth, inCard, state);
    if (input instanceof Set || Array.isArray(input)) {
      return [...(input as Iterable<unknown>)].map((item) => this.walk(item, depth + 1, inCard, state));
    }
    return this.walkObject(input as Record<string, unknown>, depth, inCard, state);
  }

  private walkObject(input: Record<string, unknown>, depth: number, inCard: boolean, state: WalkState): Record<string, unknown> {
    const output: Record<string, unknown> = {};
    const entries = Object.entries(input);
    const context = keyContextOf(entries);
    for (const [key, value] of entries) {
      const normalized = normalizeKey(key);
      const kind = this.keys.classify(normalized, context, inCard);
      output[key] =
        kind && isRedactable(value)
          ? redactionMarker(kind, value)
          : this.walk(value, depth + 1, inCard || normalized.includes('card'), state);
    }
    return output;
  }

  value(input: unknown): unknown {
    if (typeof input === 'string') return this.stringValue(input);
    return this.walk(input, 0, false, { ancestors: new Set(), nodes: 0 });
  }

  private stringValue(input: string): unknown {
    const trimmed = input.trim();
    if (looksLikeJson(trimmed)) {
      try {
        return this.walk(JSON.parse(trimmed) as unknown, 0, false, { ancestors: new Set(), nodes: 0 });
      } catch {
        return this.text(input);
      }
    }
    return isFormEncoded(trimmed) ? this.formValue(trimmed) : this.text(input);
  }

  private formValue(input: string): Record<string, unknown> {
    const output: Record<string, unknown> = {};
    for (const pair of input.split('&')) {
      const [rawKey, rawValue] = splitOnce(pair, '=');
      const key = safeDecode(rawKey);
      const decoded = safeDecode(rawValue ?? '');
      const kind = this.keys.classifyPath(key, 'query');
      output[key] = kind ? redactionMarker(kind, decoded) : this.text(decoded);
    }
    return output;
  }

  headers(input: HeaderMap | undefined): HeaderMap | undefined {
    if (!input) return undefined;
    const output: Record<string, string> = {};
    for (const [name, raw] of Object.entries(input)) {
      const value = String(raw).slice(0, MAX_HEADER_INPUT);
      const kind = this.keys.classifyPath(name, 'structured');
      output[name.toLowerCase()] = kind ? redactionMarker(kind, value) : this.text(value);
    }
    return output;
  }

  private queryPair(pair: string): string {
    const [rawKey, rawValue] = splitOnce(pair, '=');
    if (rawValue === null) return this.text(pair);
    const kind = this.keys.classifyPath(safeDecode(rawKey), 'query');
    if (kind) return `${rawKey}=${redactionMarker(kind, safeDecode(rawValue))}`;
    const decoded = safeDecode(rawValue);
    const cleaned = this.text(decoded);
    return cleaned === decoded ? pair : `${rawKey}=${cleaned}`;
  }

  url(input: string): string {
    const [beforeHash, hash] = splitOnce(input.slice(0, MAX_URL), '#');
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

/** Truncate before scanning (twice the stored size), then again after. */
function bounded(redactor: Redactor, value: unknown, max: number): string {
  return redactor.text(String(value).slice(0, max * 2)).slice(0, max);
}

function redactRequest(request: AttemptRequest, redactor: Redactor): AttemptRequest {
  return {
    ...(request.method !== undefined ? { method: String(request.method).toUpperCase().slice(0, 16) } : {}),
    ...(request.url !== undefined ? { url: redactor.url(String(request.url)) } : {}),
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
    class: bounded(redactor, error.class, MAX_ERROR_FIELD),
    message: bounded(redactor, error.message, MAX_ERROR_MESSAGE),
    ...(error.code !== undefined ? { code: bounded(redactor, error.code, MAX_ERROR_FIELD) } : {}),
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
