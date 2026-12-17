import { describe, expect, it, vi } from 'vitest';

import { ATTEMPT_TIMEOUT_MS, cleanText, createGetJson } from '../transport';
import type { FetchPort, FetchResponse } from '../types';

const URL = 'https://provider.test/code/01310100';

const answer = (status: number, body: unknown = {}): FetchResponse => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
});

const portAnswering = (response: FetchResponse): ReturnType<typeof vi.fn<FetchPort>> =>
  vi.fn<FetchPort>(() => Promise.resolve(response));

describe('createGetJson', () => {
  it('hands a 2xx JSON body to the provider', async () => {
    const getJson = createGetJson(portAnswering(answer(200, { cep: '01310100' })), 'Host/1.0');

    expect(await getJson(URL)).toEqual({ kind: 'json', body: { cep: '01310100' } });
  });

  it('sends exactly the host user agent, asks for JSON and passes a signal', async () => {
    const port = portAnswering(answer(200));
    await createGetJson(port, 'HostApp/2.3 (+https://host.test)')(URL);

    expect(port).toHaveBeenCalledTimes(1);
    const [url, init] = port.mock.calls[0] ?? [];
    expect(url).toBe(URL);
    expect(init?.headers).toEqual({ Accept: 'application/json', 'User-Agent': 'HostApp/2.3 (+https://host.test)' });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('sorts statuses: 404 is notFound, 429 is limited, every other non-2xx is http', async () => {
    const outcome = (status: number) => createGetJson(portAnswering(answer(status)), 'Host/1.0')(URL);

    expect(await outcome(404)).toEqual({ kind: 'notFound' });
    expect(await outcome(429)).toEqual({ kind: 'failed', reason: 'limited' });
    expect(await outcome(500)).toEqual({ kind: 'failed', reason: 'http' });
    expect(await outcome(503)).toEqual({ kind: 'failed', reason: 'http' });
    expect(await outcome(400)).toEqual({ kind: 'failed', reason: 'http' });
  });

  it('calls a 2xx whose body is not JSON an http failure', async () => {
    const port = portAnswering({ ok: true, status: 200, json: () => Promise.reject(new SyntaxError('Unexpected token <')) });

    expect(await createGetJson(port, 'Host/1.0')(URL)).toEqual({ kind: 'failed', reason: 'http' });
  });

  it('calls a rejected request a network failure, without throwing', async () => {
    const port = vi.fn<FetchPort>(() => Promise.reject(new TypeError('fetch failed')));

    expect(await createGetJson(port, 'Host/1.0')(URL)).toEqual({ kind: 'failed', reason: 'network' });
  });

  it('calls a host client timeout error a timeout', async () => {
    const port = vi.fn<FetchPort>(() => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError')));

    expect(await createGetJson(port, 'Host/1.0')(URL)).toEqual({ kind: 'failed', reason: 'timeout' });
  });

  it('aborts an attempt at its time limit and calls it a timeout', async () => {
    // A port that only settles when its signal aborts, like the platform fetch.
    const port = vi.fn<FetchPort>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(init.signal.reason));
        }),
    );

    expect(await createGetJson(port, 'Host/1.0', 20)(URL)).toEqual({ kind: 'failed', reason: 'timeout' });
  });

  it('calls an attempt a timeout at its limit even when the port ignores the signal', async () => {
    vi.useFakeTimers();
    try {
      // A port that never looks at its signal: only the transport's own deadline ends the attempt.
      const port = vi.fn<FetchPort>(() => new Promise(() => undefined));
      const pending = createGetJson(port, 'Host/1.0')(URL);
      await vi.advanceTimersByTimeAsync(ATTEMPT_TIMEOUT_MS);

      expect(await pending).toEqual({ kind: 'failed', reason: 'timeout' });
      expect(port.mock.calls[0]?.[1].signal.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('calls a body read that outlives the limit a timeout, even when the port ignores the signal', async () => {
    vi.useFakeTimers();
    try {
      const port = portAnswering({ ok: true, status: 200, json: () => new Promise(() => undefined) });
      const pending = createGetJson(port, 'Host/1.0')(URL);
      await vi.advanceTimersByTimeAsync(ATTEMPT_TIMEOUT_MS);

      expect(await pending).toEqual({ kind: 'failed', reason: 'timeout' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('leaves no timer behind an attempt that answered', async () => {
    vi.useFakeTimers();
    try {
      await createGetJson(portAnswering(answer(200)), 'Host/1.0')(URL);

      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('allows each attempt four seconds by default', () => {
    expect(ATTEMPT_TIMEOUT_MS).toBe(4_000);
  });
});

describe('cleanText', () => {
  it('trims to a non-empty string or null', () => {
    expect(cleanText('  Rua A  ')).toBe('Rua A');
    expect(cleanText('   ')).toBeNull();
    expect(cleanText('')).toBeNull();
    expect(cleanText(42)).toBeNull();
    expect(cleanText(undefined)).toBeNull();
  });
});
