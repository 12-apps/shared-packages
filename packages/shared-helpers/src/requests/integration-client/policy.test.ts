import { describe, expect, it } from 'vitest';

import { backoffMs, isConnectError, isRetryableStatus, retryAfterMs } from './policy';

describe('retryAfterMs', () => {
  it('reads delta-seconds', () => {
    expect(retryAfterMs('7', 0)).toBe(7000);
  });

  it('reads an HTTP-date against now', () => {
    const now = Date.parse('Wed, 02 Dec 2026 10:00:00 GMT');
    expect(retryAfterMs('Wed, 02 Dec 2026 10:00:03 GMT', now)).toBe(3000);
  });

  it('never goes negative for a date in the past', () => {
    const now = Date.parse('Wed, 02 Dec 2026 10:00:00 GMT');
    expect(retryAfterMs('Wed, 02 Dec 2026 09:00:00 GMT', now)).toBe(0);
  });

  it('is undefined when absent or unreadable', () => {
    expect(retryAfterMs(null, 0)).toBeUndefined();
    expect(retryAfterMs('soon', 0)).toBeUndefined();
  });
});

describe('backoffMs', () => {
  const retry = { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 350 };

  it('doubles the ceiling per attempt, capped, with full jitter', () => {
    expect(backoffMs(retry, 1, () => 0.999)).toBe(99);
    expect(backoffMs(retry, 2, () => 0.5)).toBe(100);
    expect(backoffMs(retry, 3, () => 0.999)).toBe(349);
    expect(backoffMs(retry, 1, () => 0)).toBe(0);
  });
});

describe('isRetryableStatus', () => {
  it.each([408, 429, 500, 502, 503, 504])('retries %i', status => {
    expect(isRetryableStatus(status)).toBe(true);
  });

  it.each([400, 401, 403, 404, 409, 422])('does not retry %i', status => {
    expect(isRetryableStatus(status)).toBe(false);
  });
});

describe('isConnectError', () => {
  const withCode = (code: string) => Object.assign(new Error(code), { code });

  it.each(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT'])('knows %s', code => {
    expect(isConnectError(withCode(code))).toBe(true);
  });

  it('follows the cause chain, as undici wraps it in "fetch failed"', () => {
    const error = new TypeError('fetch failed', { cause: withCode('ECONNREFUSED') });
    expect(isConnectError(error)).toBe(true);
  });

  it('looks inside an AggregateError', () => {
    const error = new TypeError('fetch failed', { cause: new AggregateError([withCode('ENOTFOUND')]) });
    expect(isConnectError(error)).toBe(true);
  });

  it('does not count an error after the request left', () => {
    expect(isConnectError(new TypeError('fetch failed', { cause: withCode('ECONNRESET') }))).toBe(false);
    expect(isConnectError('ECONNREFUSED')).toBe(false);
  });
});
