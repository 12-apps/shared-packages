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

function errorCode(error: object): string | undefined {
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

function fromError(error: Error): AttemptError {
  const code = errorCode(error);
  return {
    class: error.name || error.constructor.name || 'Error',
    message: error.message,
    ...(code !== undefined ? { code } : {}),
  };
}

/** A structured error from anything thrown. Never keeps the stack or the object. */
export function toAttemptError(error: unknown): AttemptError {
  if (error instanceof Error) return fromError(error);
  if (isShapedError(error)) return fromShaped(error);
  return { class: 'NonError', message: typeof error === 'string' ? error : String(error) };
}

const TIMEOUT_ERRORS = new Set(['AbortError', 'TimeoutError']);

/**
 * The outcome an exchange earned, when the caller did not say:
 * an error is a `timeout` (abort/timeout) or a `failure`; a 408/504 is a
 * `timeout`; any other 4xx is `refused`; a 5xx is `failure`; else `ok`.
 */
export function deriveOutcome(status: number | undefined, error: AttemptError | undefined): AttemptOutcome {
  if (error) return TIMEOUT_ERRORS.has(error.class) ? 'timeout' : 'failure';
  if (status === undefined || status < 400) return 'ok';
  if (status === 408 || status === 504) return 'timeout';
  return status < 500 ? 'refused' : 'failure';
}

/** The error a non-ok HTTP answer carries when the caller gave none. */
export function statusError(status: number): AttemptError {
  return { class: 'HttpStatus', message: `HTTP ${status}`, code: String(status) };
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
