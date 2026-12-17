/**
 * The engine's one transport: GET a JSON document through the host's fetch
 * port, with the host's user agent and a per-attempt time limit, and sort the
 * answer into the provider-outcome rules' terms. It never throws.
 *
 * - 2xx with a JSON body → `json` (the provider reads the body);
 * - 404 → `notFound`;
 * - 429 → `failed` (`limited`);
 * - any other non-2xx, or a 2xx whose body is not JSON → `failed` (`http`);
 * - no answer within the attempt's time → `failed` (`timeout`);
 * - a rejected request → `failed` (`network`).
 */

import type { FailureReason, FetchPort, GetJson, JsonAnswer } from './types';

/** How long one provider attempt may take before the next provider is asked. */
export const ATTEMPT_TIMEOUT_MS = 4_000;

const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY_REQUESTS = 429;

function statusFailure(status: number): JsonAnswer {
  if (status === HTTP_NOT_FOUND) return { kind: 'notFound' };
  const reason: FailureReason = status === HTTP_TOO_MANY_REQUESTS ? 'limited' : 'http';
  return { kind: 'failed', reason };
}

/** The error a time-limited signal (or a host client's own limit) rejects with. */
function isTimeoutError(error: unknown): boolean {
  return error instanceof Error && error.name === 'TimeoutError';
}

/**
 * Bind the transport to the host's fetch and user agent.
 *
 * @param fetchPort - The host's fetch (recorded, or an integration client's).
 * @param userAgent - Sent as is: the package has no user agent of its own.
 * @param timeoutMs - The per-attempt time limit.
 */
export function createGetJson(fetchPort: FetchPort, userAgent: string, timeoutMs = ATTEMPT_TIMEOUT_MS): GetJson {
  const headers = { Accept: 'application/json', 'User-Agent': userAgent };
  return async (url) => {
    const signal = AbortSignal.timeout(timeoutMs);
    const timedOut = (error: unknown): boolean => signal.aborted || isTimeoutError(error);
    let response;
    try {
      response = await fetchPort(url, { headers, signal });
    } catch (error) {
      return { kind: 'failed', reason: timedOut(error) ? 'timeout' : 'network' };
    }
    if (!response.ok) return statusFailure(response.status);
    try {
      return { kind: 'json', body: await response.json() };
    } catch (error) {
      // A body cut by the time limit is a timeout; a body that is not JSON is an http fault.
      return { kind: 'failed', reason: timedOut(error) ? 'timeout' : 'http' };
    }
  };
}

/** Trim to a non-empty string, or `null`: providers return `""` liberally. */
export function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}
