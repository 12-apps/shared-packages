/**
 * Turning what a caller has in hand (a thrown value, a fetch `Response`, a
 * `Headers` object) into the attempt's plain, serializable shape. Pure; no
 * I/O beyond reading a cloned response body.
 */
import type { AttemptError, AttemptOutcome, HeaderMap } from './types';

/** Anything with the iteration `Headers` offers, a tuple list, or a record. */
export type HeadersInput =
  | { forEach(callback: (value: string, name: string) => void): void }
  | readonly (readonly [string, string])[]
  | Readonly<Record<string, string | readonly string[] | undefined>>;

function isHeadersLike(input: unknown): input is { forEach(callback: (value: string, name: string) => void): void } {
  return typeof (input as { forEach?: unknown }).forEach === 'function' && !Array.isArray(input);
}

/** Lower-cased names, one string value each (repeated values joined with `, `). */
export function normalizeHeaders(input: HeadersInput | null | undefined): HeaderMap | undefined {
  if (!input) return undefined;
  const output: Record<string, string> = {};
  const add = (name: string, value: string) => {
    const key = name.toLowerCase();
    output[key] = output[key] === undefined ? value : `${output[key]}, ${value}`;
  };
  if (isHeadersLike(input)) {
    input.forEach((value, name) => add(name, value));
  } else if (Array.isArray(input)) {
    for (const [name, value] of input as readonly (readonly [string, string])[]) add(name, String(value));
  } else {
    for (const [name, value] of Object.entries(input as Record<string, string | readonly string[] | undefined>)) {
      if (value !== undefined) add(name, Array.isArray(value) ? value.join(', ') : String(value));
    }
  }
  return output;
}

function errorCode(error: unknown): string | undefined {
  if (error === null || typeof error !== 'object') return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' || typeof code === 'number' ? String(code) : undefined;
}

function isShapedError(error: unknown): error is AttemptError {
  return error !== null && typeof error === 'object' && 'class' in error && 'message' in error;
}

function fromShaped(shaped: AttemptError): AttemptError {
  return {
    class: String(shaped.class),
    message: String(shaped.message),
    ...(shaped.code !== undefined ? { code: String(shaped.code) } : {}),
  };
}

const TIMEOUT_NAMES = new Set(['AbortError', 'TimeoutError']);
const TIMEOUT_CODES = new Set([
  'ETIMEDOUT',
  'ESOCKETTIMEDOUT',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
]);
const NETWORK_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ECONNABORTED',
  'UND_ERR_SOCKET',
  'UND_ERR_CLOSED',
  'CERT_HAS_EXPIRED',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
]);

/** The error a cause chain ends in that carries a code (undici's `fetch failed` → ECONNREFUSED). */
function causeOf(error: Error): { code?: string; message?: string } {
  let cause: unknown = (error as { cause?: unknown }).cause;
  for (let depth = 0; depth < 4 && cause !== null && typeof cause === 'object'; depth += 1) {
    const code = errorCode(cause);
    if (code !== undefined) return { code, message: (cause as { message?: unknown }).message as string | undefined };
    cause = (cause as { cause?: unknown }).cause;
  }
  return cause instanceof Error ? { message: cause.message } : {};
}

/**
 * The class a failure is GROUPED by: `timeout` and `network` for the
 * transport failures every integration shares, the error's own name for the
 * rest — so a failure summary separates "the provider refused" from "we never
 * reached it".
 */
function classify(name: string, code: string | undefined): string {
  if (TIMEOUT_NAMES.has(name) || (code !== undefined && TIMEOUT_CODES.has(code))) return 'timeout';
  if (code !== undefined && NETWORK_CODES.has(code)) return 'network';
  return name;
}

function fromError(error: Error): AttemptError {
  const cause = causeOf(error);
  // A DOMException's numeric legacy `code` (20 for an abort) identifies nothing.
  const own = typeof DOMException !== 'undefined' && error instanceof DOMException ? undefined : errorCode(error);
  const name = error.name || error.constructor.name || 'Error';
  const code = cause.code ?? own;
  const errorClass = classify(name, code);
  const reclassified = errorClass !== name;
  const message = cause.message ? `${error.message}: ${String(cause.message)}` : error.message;
  // A reclassified error keeps its own name where nothing better identifies it.
  const kept = code ?? (reclassified ? name : own);
  return { class: errorClass, message, ...(kept !== undefined ? { code: kept } : {}) };
}

/** A structured error from anything thrown. Keeps the cause's code; never the stack or the object. */
export function toAttemptError(error: unknown): AttemptError {
  if (error instanceof Error) return fromError(error);
  if (isShapedError(error)) return fromShaped(error);
  return { class: 'NonError', message: typeof error === 'string' ? error : String(error) };
}

/**
 * The outcome an exchange earned, when the caller did not say:
 * an error is a `timeout` (abort/timeout) or a `failure`; a 408/504 is a
 * `timeout`; any other 4xx is `refused`; a 5xx is `failure`; else `ok`.
 */
export function deriveOutcome(status: number | undefined, error: AttemptError | undefined): AttemptOutcome {
  if (error) return error.class === 'timeout' || TIMEOUT_NAMES.has(error.class) ? 'timeout' : 'failure';
  if (status === undefined || status < 400) return 'ok';
  if (status === 408 || status === 504) return 'timeout';
  return status < 500 ? 'refused' : 'failure';
}

/**
 * The error a non-ok HTTP answer carries when the caller gave none, classed
 * by what a diagnosis does next: `http_4xx_auth` (401/403: credentials),
 * `timeout` (408/504), `http_4xx` (the request), `http_5xx` (the provider).
 * The exact status is the code.
 */
export function statusError(status: number): AttemptError {
  return { class: httpClass(status), message: `HTTP ${status}`, code: String(status) };
}

function httpClass(status: number): string {
  if (status === 401 || status === 403) return 'http_4xx_auth';
  if (status === 408 || status === 504) return 'timeout';
  if (status >= 500) return 'http_5xx';
  return status >= 400 ? 'http_4xx' : 'http_other';
}

const TEXTUAL = /(json|text|xml|x-www-form-urlencoded|javascript|graphql)/i;

/** Whether a response's content type is worth reading as text. */
export function isTextual(contentType: string | undefined): boolean {
  return contentType === undefined || contentType === '' || TEXTUAL.test(contentType);
}

/** The request body as text, when it is text. Streams and blobs are not read. */
export function requestBodyText(body: unknown): string | undefined {
  if (typeof body === 'string') return body;
  if (body instanceof URLSearchParams) return body.toString();
  return undefined;
}
