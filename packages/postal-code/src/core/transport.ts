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

/** The error a host client's own time limit rejects with. */
function isTimeoutError(error: unknown): boolean {
  return error instanceof Error && error.name === 'TimeoutError';
}

/** What a step that ran out of time settles as: never a value the step could have produced. */
const TIMED_OUT: unique symbol = Symbol('timed out');

/**
 * Bind the transport to the host's fetch and user agent.
 *
 * The time limit holds whatever the port does with `signal`: the request and
 * the body read each race the attempt's deadline, so a port that ignores the
 * signal still answers `timeout` on time (its late answer is dropped).
 *
 * @param fetchPort - The host's fetch (recorded, or an integration client's).
 * @param userAgent - Sent as is: the package has no user agent of its own.
 * @param timeoutMs - The per-attempt time limit.
 */
export function createGetJson(fetchPort: FetchPort, userAgent: string, timeoutMs = ATTEMPT_TIMEOUT_MS): GetJson {
  const headers = { Accept: 'application/json', 'User-Agent': userAgent };
  return async (url) => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<typeof TIMED_OUT>((resolve) => {
      timer = setTimeout(() => {
        controller.abort(new DOMException('The attempt timed out', 'TimeoutError'));
        resolve(TIMED_OUT);
      }, timeoutMs);
    });
    const timedOut = (error: unknown): boolean => controller.signal.aborted || isTimeoutError(error);
    try {
      let response;
      try {
        response = await Promise.race([fetchPort(url, { headers, signal: controller.signal }), deadline]);
      } catch (error) {
        return { kind: 'failed', reason: timedOut(error) ? 'timeout' : 'network' };
      }
      if (response === TIMED_OUT) return { kind: 'failed', reason: 'timeout' };
      if (!response.ok) return statusFailure(response.status);
      try {
        const body = await Promise.race([response.json(), deadline]);
        if (body === TIMED_OUT) return { kind: 'failed', reason: 'timeout' };
        return { kind: 'json', body };
      } catch (error) {
        // A body cut by the time limit is a timeout; a body that is not JSON is an http fault.
        return { kind: 'failed', reason: timedOut(error) ? 'timeout' : 'http' };
      }
    } finally {
      clearTimeout(timer);
    }
  };
}

/** Trim to a non-empty string, or `null`: providers return `""` liberally. */
export function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}
