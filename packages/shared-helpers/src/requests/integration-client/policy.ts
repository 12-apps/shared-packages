import type { IntegrationRetryOptions } from './types';

/** Methods a repeat cannot duplicate a side effect of. */
const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS']);

/**
 * Error codes that prove the request never reached the provider: the default
 * of the client option `connectErrorCodes`.
 */
export const DEFAULT_CONNECT_ERROR_CODES: readonly string[] = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT'];

const DEFAULT_CONNECT_SET: ReadonlySet<string> = new Set(DEFAULT_CONNECT_ERROR_CODES);

const MAX_CAUSE_DEPTH = 8;

export const DEFAULT_RETRY: IntegrationRetryOptions = { maxAttempts: 3, baseDelayMs: 250, maxDelayMs: 10_000 };

export function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

export function isIdempotentMethod(method: string): boolean {
  return IDEMPOTENT_METHODS.has(method);
}

function codeOf(error: object): unknown {
  return (error as { code?: unknown }).code;
}

function childrenOf(error: object): unknown[] {
  const { cause, errors } = error as { cause?: unknown; errors?: unknown };
  return [cause, ...(Array.isArray(errors) ? errors : [])];
}

/**
 * Whether an error (or anything in its `cause` chain, or an AggregateError's
 * members) is a connect error, which proves the request never left. `codes`
 * names the connect errors; the default set when absent.
 */
export function isConnectError(error: unknown, codes: ReadonlySet<string> = DEFAULT_CONNECT_SET): boolean {
  const queue: Array<{ value: unknown; depth: number }> = [{ value: error, depth: 0 }];
  while (queue.length > 0) {
    const { value, depth } = queue.shift() as { value: unknown; depth: number };
    if (typeof value !== 'object' || value === null || depth > MAX_CAUSE_DEPTH) continue;
    if (codes.has(String(codeOf(value)))) return true;
    queue.push(...childrenOf(value).map(child => ({ value: child, depth: depth + 1 })));
  }
  return false;
}

/**
 * `Retry-After` in milliseconds: delta-seconds or an HTTP-date, never
 * negative; undefined when absent or unreadable.
 */
export function retryAfterMs(header: string | null, now: number): number | undefined {
  if (header === null) return undefined;
  const value = header.trim();
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - now);
}

/** Exponential backoff with full jitter: a uniform wait up to the doubled ceiling. */
export function backoffMs(retry: IntegrationRetryOptions, attempt: number, random: () => number): number {
  const ceiling = Math.min(retry.maxDelayMs, retry.baseDelayMs * 2 ** (attempt - 1));
  return Math.floor(random() * ceiling);
}
