import { afterEach, describe, expect, it, vi } from 'vitest';

import { createIntegrationClient } from './client';
import { IntegrationError } from './error';
import type { IntegrationAttempt, IntegrationClientOptions, IntegrationRequest } from './types';

type Step = Response | Error | 'hang';

interface Sent {
  url: string;
  init: RequestInit;
}

/** A fetch that plays `steps` in order; 'hang' waits until the attempt is aborted. */
function scriptedFetch(steps: Step[]) {
  const record: Sent[] = [];
  const fetch = vi.fn(async (url: string, init: RequestInit): Promise<Response> => {
    record.push({ url, init });
    const step = steps[Math.min(record.length - 1, steps.length - 1)] ?? new Error('no step scripted');
    if (step === 'hang') {
      return new Promise<Response>((_, reject) => {
        init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      });
    }
    if (step instanceof Error) throw step;
    return step.clone();
  });
  return { fetch, sent: record };
}

const status = (code: number, body = '', headers: Record<string, string> = {}) =>
  new Response(code === 204 || code === 304 ? null : body, { status: code, headers });

const json = (code: number, value: unknown, headers: Record<string, string> = {}) =>
  status(code, JSON.stringify(value), { 'content-type': 'application/json', ...headers });

const withCode = (message: string, code: string) =>
  new TypeError(message, { cause: Object.assign(new Error(code), { code }) });

function clientFor(steps: Step[], overrides: Partial<IntegrationClientOptions> = {}) {
  const scripted = scriptedFetch(steps);
  const waits: number[] = [];
  const seen: IntegrationAttempt[] = [];
  const built = createIntegrationClient({
    name: 'acme-pay',
    baseUrl: 'https://api.acme.test/v1/',
    fetch: scripted.fetch,
    timeoutMs: 1000,
    totalTimeoutMs: 60_000,
    retry: { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 5000 },
    sleep: async ms => {
      waits.push(ms);
    },
    random: () => 0.5,
    onAttempt: attempt => seen.push(attempt),
    ...overrides,
  });
  return { client: built, fetch: scripted.fetch, sent: scripted.sent, delays: waits, attempts: seen };
}

async function caught(promise: Promise<unknown>): Promise<IntegrationError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(IntegrationError);
  return error as IntegrationError;
}

const call = (method: string, extra: Partial<IntegrationRequest> = {}) =>
  ({ method, path: '/charges', ...extra }) as IntegrationRequest;

afterEach(() => {
  vi.useRealTimers();
});

describe('createIntegrationClient: request', () => {
  it('builds the URL, headers and JSON body, and returns status, headers and data', async () => {
    const { client, sent } = clientFor([json(201, { id: 'ch_1' }, { 'x-request-id': 'r1' })], {
      headers: { authorization: 'Bearer t' },
    });

    const res = await client.request<{ id: string }>(
      call('post', { query: { a: 1, b: ['x', 'y'], skip: undefined }, json: { amount: 10 }, headers: { 'x-extra': '1' } }),
    );

    expect(res).toMatchObject({ status: 201, data: { id: 'ch_1' } });
    expect(res.headers.get('x-request-id')).toBe('r1');
    expect(sent[0]?.url).toBe('https://api.acme.test/v1/charges?a=1&b=x&b=y');
    const headers = new Headers(sent[0]?.init.headers);
    expect(sent[0]?.init.method).toBe('POST');
    expect(headers.get('authorization')).toBe('Bearer t');
    expect(headers.get('content-type')).toBe('application/json');
    expect(headers.get('x-extra')).toBe('1');
    expect(sent[0]?.init.body).toBe('{"amount":10}');
  });

  it('sends a form body and reads header defaults from a function', async () => {
    const { client, sent } = clientFor([status(200, 'ok', { 'content-type': 'text/plain' })], {
      headers: async () => ({ authorization: 'Basic abc' }),
    });

    const res = await client.request(call('POST', { form: { grant_type: 'client_credentials', n: 2 } }));

    expect(res.data).toBe('ok');
    expect(sent[0]?.init.body).toBe('grant_type=client_credentials&n=2');
    const headers = new Headers(sent[0]?.init.headers);
    expect(headers.get('content-type')).toBe('application/x-www-form-urlencoded');
    expect(headers.get('authorization')).toBe('Basic abc');
  });

  it('passes a raw body through and returns undefined data for an empty response', async () => {
    const { client, sent } = clientFor([status(204)]);
    const res = await client.request(call('PUT', { body: '<xml/>', headers: { 'content-type': 'application/xml' } }));
    expect(res).toMatchObject({ status: 204, data: undefined });
    expect(sent[0]?.init.body).toBe('<xml/>');
  });

  it('sends the idempotency key as Idempotency-Key', async () => {
    const { client, sent } = clientFor([status(200)]);
    await client.request(call('POST', { json: {}, idempotencyKey: 'k-1' }));
    expect(new Headers(sent[0]?.init.headers).get('idempotency-key')).toBe('k-1');
  });
});

describe('createIntegrationClient: retry matrix', () => {
  const SAFE = ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS'];
  const UNSAFE = ['POST', 'PATCH'];
  const RETRYABLE = [408, 429, 500, 502, 503, 504];
  const FINAL = [400, 401, 403, 404, 409, 422];

  describe.each(SAFE)('%s', method => {
    it.each(RETRYABLE)('retries %i and succeeds', async code => {
      const { client, fetch } = clientFor([status(code), status(200)]);
      await expect(client.request(call(method))).resolves.toMatchObject({ status: 200 });
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it.each(FINAL)('never retries %i', async code => {
      const { client, fetch } = clientFor([status(code), status(200)]);
      const error = await caught(client.request(call(method)));
      expect(error).toMatchObject({ status: code, attempts: 1, kind: 'http' });
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('retries a network error after the request left', async () => {
      const { client, fetch } = clientFor([withCode('fetch failed', 'ECONNRESET'), status(200)]);
      await expect(client.request(call(method))).resolves.toMatchObject({ status: 200 });
      expect(fetch).toHaveBeenCalledTimes(2);
    });
  });

  describe.each(UNSAFE)('%s without an idempotency key', method => {
    it.each([...RETRYABLE, ...FINAL])('never retries %i', async code => {
      const { client, fetch } = clientFor([status(code), status(200)]);
      const error = await caught(client.request(call(method, { json: {} })));
      expect(error).toMatchObject({ status: code, attempts: 1 });
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('never retries a network error that may have left', async () => {
      const { client, fetch } = clientFor([withCode('fetch failed', 'ECONNRESET'), status(200)]);
      const error = await caught(client.request(call(method, { json: {} })));
      expect(error).toMatchObject({ kind: 'network', attempts: 1, status: undefined });
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it.each(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT'])(
      'retries a connect error (%s): the request never left',
      async code => {
        const { client, fetch } = clientFor([withCode('fetch failed', code), status(201)]);
        await expect(client.request(call(method, { json: {} }))).resolves.toMatchObject({ status: 201 });
        expect(fetch).toHaveBeenCalledTimes(2);
      },
    );
  });

  describe.each(UNSAFE)('%s with an idempotency key', method => {
    it.each(RETRYABLE)('retries %i', async code => {
      const { client, fetch } = clientFor([status(code), status(201)]);
      const res = client.request(call(method, { json: {}, idempotencyKey: 'k' }));
      await expect(res).resolves.toMatchObject({ status: 201 });
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it.each(FINAL)('still never retries %i', async code => {
      const { client, fetch } = clientFor([status(code)]);
      await caught(client.request(call(method, { json: {}, idempotencyKey: 'k' })));
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('retries a network error, resending the same key and body', async () => {
      const { client, sent } = clientFor([withCode('fetch failed', 'ECONNRESET'), status(201)]);
      await client.request(call(method, { json: { a: 1 }, idempotencyKey: 'k-9' }));
      expect(sent.map(s => new Headers(s.init.headers).get('idempotency-key'))).toEqual(['k-9', 'k-9']);
      expect(sent.map(s => s.init.body)).toEqual(['{"a":1}', '{"a":1}']);
    });
  });

  it('stops at maxAttempts and reports how many were made', async () => {
    const { client, fetch } = clientFor([status(503, 'down')]);
    const error = await caught(client.request(call('GET')));
    expect(error).toMatchObject({ status: 503, attempts: 3, body: 'down' });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('makes one attempt when maxAttempts is 1', async () => {
    const { client, fetch } = clientFor([status(503)], { retry: { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1 } });
    await caught(client.request(call('GET')));
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('createIntegrationClient: waits', () => {
  it('backs off exponentially with full jitter', async () => {
    const { client, delays } = clientFor([status(500)], {
      retry: { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 300 },
      random: () => 0.5,
    });
    await caught(client.request(call('GET')));
    expect(delays).toEqual([50, 100, 150]);
  });

  it('honours Retry-After in seconds', async () => {
    const { client, delays } = clientFor([status(429, '', { 'retry-after': '2' }), status(200)]);
    await client.request(call('GET'));
    expect(delays).toEqual([2000]);
  });

  it('honours Retry-After as an HTTP-date', async () => {
    const now = Date.parse('Wed, 02 Dec 2026 10:00:00 GMT');
    const { client, delays } = clientFor(
      [status(503, '', { 'retry-after': 'Wed, 02 Dec 2026 10:00:03 GMT' }), status(200)],
      { now: () => now },
    );
    await client.request(call('GET'));
    expect(delays).toEqual([3000]);
  });

  it('caps Retry-After at maxDelayMs', async () => {
    const { client, delays } = clientFor([status(429, '', { 'retry-after': '120' }), status(200)]);
    await client.request(call('GET'));
    expect(delays).toEqual([5000]);
  });

  it('does not wait past the total deadline: it throws instead', async () => {
    const { client, fetch } = clientFor([status(429, '', { 'retry-after': '3' }), status(200)], {
      totalTimeoutMs: 2000,
      now: () => 0,
    });
    const error = await caught(client.request(call('GET')));
    expect(error).toMatchObject({ status: 429, attempts: 1 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('createIntegrationClient: timeouts', () => {
  it('times out an attempt and retries an idempotent method', async () => {
    vi.useFakeTimers();
    const { client, fetch } = clientFor(['hang', status(200)]);
    const pending = client.request(call('GET'));
    await vi.advanceTimersByTimeAsync(1000);
    await expect(pending).resolves.toMatchObject({ status: 200 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('uses the per-request timeout over the client default', async () => {
    vi.useFakeTimers();
    const { client, attempts } = clientFor(['hang', status(200)]);
    const pending = client.request(call('GET', { timeoutMs: 50 }));
    await vi.advanceTimersByTimeAsync(50);
    await pending;
    expect(attempts[0]?.durationMs).toBe(50);
  });

  it('does not retry a timed-out POST without a key: it may have left', async () => {
    vi.useFakeTimers();
    const { client, fetch } = clientFor(['hang', status(201)]);
    const pending = caught(client.request(call('POST', { json: {} })));
    await vi.advanceTimersByTimeAsync(1000);
    const error = await pending;
    expect(error).toMatchObject({ kind: 'timeout', attempts: 1, status: undefined });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('retries a timed-out POST that carries a key', async () => {
    vi.useFakeTimers();
    const { client, fetch } = clientFor(['hang', status(201)]);
    const pending = client.request(call('POST', { json: {}, idempotencyKey: 'k' }));
    await vi.advanceTimersByTimeAsync(1000);
    await expect(pending).resolves.toMatchObject({ status: 201 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('ends the whole call at the total deadline, cutting the last attempt short', async () => {
    vi.useFakeTimers();
    const { client, fetch, attempts } = clientFor(['hang'], {
      totalTimeoutMs: 2500,
      random: () => 0,
      retry: { maxAttempts: 10, baseDelayMs: 100, maxDelayMs: 1000 },
    });
    const pending = caught(client.request(call('GET')));
    await vi.advanceTimersByTimeAsync(2500);
    const error = await pending;
    expect(error).toMatchObject({ kind: 'timeout', attempts: 3 });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(attempts.map(a => a.durationMs)).toEqual([1000, 1000, 500]);
  });
});

describe('createIntegrationClient: onAttempt', () => {
  it('is called once per attempt, numbered, with the outcome of each', async () => {
    const { client, attempts } = clientFor([status(502), withCode('fetch failed', 'ECONNRESET'), status(200)]);
    await client.request(call('GET', { query: { q: 1 } }));

    expect(attempts.map(a => [a.attempt, a.status, a.willRetry])).toEqual([
      [1, 502, true],
      [2, undefined, true],
      [3, 200, false],
    ]);
    expect(attempts[0]).toMatchObject({
      integration: 'acme-pay',
      method: 'GET',
      url: 'https://api.acme.test/v1/charges?q=1',
      error: undefined,
    });
    expect(attempts[1]?.error).toBeInstanceOf(TypeError);
  });

  it('marks the last failed attempt as not retried', async () => {
    const { client, attempts } = clientFor([status(400)]);
    await caught(client.request(call('GET')));
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({ attempt: 1, status: 400, willRetry: false });
  });

  it('never lets a throwing hook break the call', async () => {
    const { client } = clientFor([status(200)], {
      onAttempt: () => {
        throw new Error('hook bug');
      },
    });
    await expect(client.request(call('GET'))).resolves.toMatchObject({ status: 200 });
  });
});

describe('IntegrationError', () => {
  it('carries integration, status, provider code, attempts, kind and the trimmed body', async () => {
    const body = { error: { message: 'Recipient phone number not in allowed list', code: 131030 } };
    const { client } = clientFor([json(400, body)]);
    const error = await caught(client.request(call('POST', { path: '/messages', json: {} })));

    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      name: 'IntegrationError',
      integration: 'acme-pay',
      method: 'POST',
      path: '/messages',
      status: 400,
      providerCode: '131030',
      attempts: 1,
      kind: 'http',
      body: JSON.stringify(body),
    });
    expect(error.message).toBe('acme-pay POST /messages failed with HTTP 400 (code 131030) after 1 attempt');
  });

  it('caps the body at 2 KB', async () => {
    const { client } = clientFor([status(400, 'x'.repeat(10_000))]);
    const error = await caught(client.request(call('GET')));
    expect(error.body).toHaveLength(2048);
  });

  it('keeps the network cause', async () => {
    const cause = withCode('fetch failed', 'ECONNRESET');
    const { client } = clientFor([cause], { retry: { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1 } });
    const error = await caught(client.request(call('GET')));
    expect(error).toMatchObject({ kind: 'network', attempts: 2, cause });
    expect(error.message).toBe('acme-pay GET /charges failed with network after 2 attempts: fetch failed');
  });
});

describe('a query string written into path', () => {
  it('never reaches the error path or message', async () => {
    const { client } = clientFor([json(400, { error: { code: 'bad' } })]);
    const error = await caught(client.request({ method: 'POST', path: '/x?access_token=secret#frag' }));
    expect(error.path).toBe('/x');
    expect(error.message).not.toContain('secret');
  });
});

describe('buildUrl on long slash runs', () => {
  it('joins with one slash whatever the runs', async () => {
    const { buildUrl } = await import('./build');
    expect(buildUrl(`https://api.acme.test/v1${'/'.repeat(10_000)}`, `${'/'.repeat(10_000)}messages`)).toBe(
      'https://api.acme.test/v1/messages',
    );
    expect(buildUrl('https://api.acme.test/v1/', '')).toBe('https://api.acme.test/v1');
  });
});

describe('createIntegrationClient: refusedBeforeProvider', () => {
  const edgePage = () => status(403, '<HTML><TITLE>Access Denied</TITLE></HTML>', { 'content-type': 'text/html' });
  const isEdgePage = ({ status: code, headers }: { status: number; headers: Headers }) =>
    code === 403 && (headers.get('content-type') ?? '').includes('text/html');

  it('retries a POST without a key when the answer never reached the provider, with backoff', async () => {
    const { client, sent, delays } = clientFor([edgePage(), edgePage(), json(200, { ok: true })], { refusedBeforeProvider: isEdgePage });
    const answer = await client.request({ method: 'POST', path: '/token', form: { grant: 'x' } });
    expect(answer.status).toBe(200);
    expect(sent).toHaveLength(3);
    expect(delays).toEqual([50, 100]);
  });

  it('never retries the provider own 403, even on a safe method', async () => {
    const { client, sent } = clientFor([json(403, { code: 'Forbidden' })], { refusedBeforeProvider: isEdgePage });
    await expect(client.request({ method: 'GET', path: '/orders/1' })).rejects.toMatchObject({ status: 403, attempts: 1 });
    expect(sent).toHaveLength(1);
  });

  it('stops at maxAttempts and throws the last refusal', async () => {
    const { client, sent } = clientFor([edgePage()], { refusedBeforeProvider: isEdgePage });
    await expect(client.request({ method: 'POST', path: '/ack', json: [] })).rejects.toMatchObject({ status: 403, attempts: 3 });
    expect(sent).toHaveLength(3);
  });

  it('retries nothing new without the option: a 403 is the provider answer', async () => {
    const { client, sent } = clientFor([edgePage(), json(200, {})]);
    await expect(client.request({ method: 'GET', path: '/orders/1' })).rejects.toMatchObject({ status: 403, attempts: 1 });
    expect(sent).toHaveLength(1);
  });

  it('counts a throwing predicate as no refusal', async () => {
    const { client, sent } = clientFor([edgePage(), json(200, {})], {
      refusedBeforeProvider: () => {
        throw new Error('boom');
      },
    });
    await expect(client.request({ method: 'POST', path: '/ack', json: [] })).rejects.toMatchObject({ status: 403, attempts: 1 });
    expect(sent).toHaveLength(1);
  });
});
