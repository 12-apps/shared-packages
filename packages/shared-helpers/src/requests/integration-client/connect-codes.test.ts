import { describe, expect, it, vi } from 'vitest';

import { createIntegrationClient } from './client';
import { IntegrationError } from './error';
import { DEFAULT_CONNECT_ERROR_CODES, isConnectError } from './policy';
import type { IntegrationClientOptions } from './types';

/** A fetch that rejects every attempt with `cause.code`, as undici does. */
function refusing(code: string) {
  return vi.fn<IntegrationClientOptions['fetch']>(async () => {
    throw new TypeError('fetch failed', { cause: Object.assign(new Error(code), { code }) });
  });
}

function clientFor(fetch: IntegrationClientOptions['fetch'], overrides: Partial<IntegrationClientOptions> = {}) {
  return createIntegrationClient({
    name: 'acme-pay',
    baseUrl: 'https://api.acme.test/v1/',
    fetch,
    timeoutMs: 1000,
    totalTimeoutMs: 60_000,
    retry: { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 5000 },
    sleep: async () => undefined,
    random: () => 0.5,
    ...overrides,
  });
}

const PRE_SEND = [...DEFAULT_CONNECT_ERROR_CODES, 'EHOSTUNREACH', 'ENETUNREACH', 'EADDRNOTAVAIL'];

describe('connectErrorCodes: the codes that let a call unsafe to repeat be retried', () => {
  it('retries a POST that failed with a code the option names', async () => {
    const fetch = refusing('EHOSTUNREACH');

    const error = await clientFor(fetch, { connectErrorCodes: PRE_SEND })
      .request({ method: 'POST', path: 'charges', json: { amount: 100 } })
      .catch((e: unknown) => e);

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(error).toBeInstanceOf(IntegrationError);
    expect(error).toMatchObject({ kind: 'network', attempts: 3 });
  });

  it('keeps today\'s behaviour without the option: a POST is sent once on EHOSTUNREACH', async () => {
    const fetch = refusing('EHOSTUNREACH');

    const error = await clientFor(fetch)
      .request({ method: 'POST', path: 'charges', json: { amount: 100 } })
      .catch((e: unknown) => e);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(error).toMatchObject({ kind: 'network', attempts: 1 });
  });

  it('still retries the default codes without the option', async () => {
    const fetch = refusing('ECONNREFUSED');

    await clientFor(fetch).request({ method: 'POST', path: 'charges', json: {} }).catch(() => undefined);

    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('replaces the default set rather than adding to it', async () => {
    const fetch = refusing('ECONNREFUSED');

    await clientFor(fetch, { connectErrorCodes: ['EHOSTUNREACH'] })
      .request({ method: 'POST', path: 'charges', json: {} })
      .catch(() => undefined);

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('never makes an error the option does not name a connect error (ECONNRESET may have left)', async () => {
    const fetch = refusing('ECONNRESET');

    await clientFor(fetch, { connectErrorCodes: PRE_SEND })
      .request({ method: 'POST', path: 'charges', json: {} })
      .catch(() => undefined);

    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('isConnectError with a code set', () => {
  const hostUnreachable = new TypeError('fetch failed', { cause: Object.assign(new Error('x'), { code: 'EHOSTUNREACH' }) });

  it('reads the default set when none is given', () => {
    expect(isConnectError(hostUnreachable)).toBe(false);
  });

  it('reads the given set through the cause chain', () => {
    expect(isConnectError(hostUnreachable, new Set(['EHOSTUNREACH']))).toBe(true);
  });
});
