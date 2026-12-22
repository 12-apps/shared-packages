import { describe, expect, it, vi } from 'vitest';

import type { IntegrationLogSink } from '../ports';
import { createIntegrationRecorder } from '../recorder';
import type { RecorderOptions } from '../recorder';
import type { AttemptInput, IntegrationAttempt } from '../types';

const T0_MS = 1_796_292_000_000; // 2026-12-03T10:00:00.000Z
const T0 = new Date(T0_MS);

function memorySink(name = 'memory'): IntegrationLogSink & { records: IntegrationAttempt[] } {
  const records: IntegrationAttempt[] = [];
  return {
    name,
    records,
    write(record) {
      records.push(record);
    },
  };
}

function* idSequence(prefix: string): Generator<string, never> {
  for (let n = 1; ; n += 1) yield `${prefix}-${n}`;
}

function recorderWith(sinks: IntegrationLogSink[], extra: Partial<RecorderOptions> = {}) {
  const ids = idSequence('att');
  return createIntegrationRecorder({
    sinks,
    clock: () => new Date(T0_MS + 250),
    generateId: () => ids.next().value,
    ...extra,
  });
}

function attempt(overrides: Partial<AttemptInput> = {}): AttemptInput {
  return {
    integration: 'acme-pay',
    operation: 'charge.create',
    direction: 'outbound',
    startedAt: T0,
    durationMs: 120,
    outcome: 'ok',
    correlation: { payment: 'pay_1' },
    ...overrides,
  };
}

describe('a call that carries its credentials in the URL', () => {
  // 99Food's order detail is a GET: its token travels in the query, and a signed call's `sign` with it.
  const TOKEN = 'made-up-store-token';
  const SIGN = '1a2b3c4d5e6f';
  const url = `https://openapi.99food.com/v1/order/order/detail?order_id=1001&auth_token=${TOKEN}&sign=${SIGN}`;

  it('reaches no sink with its token or its signature, in the URL, an error, a header or a body', async () => {
    const sink = memorySink();
    const recorder = recorderWith([sink]);
    recorder.record(
      attempt({
        outcome: 'failure',
        request: { method: 'GET', url, headers: { 'didi-header-sign': SIGN }, body: { sign: SIGN, auth_token: TOKEN, design: 'kept' } },
        error: { class: 'Error', message: `GET ${url} failed` },
      }),
    );
    await recorder.flush();
    const stored = JSON.stringify(sink.records);
    expect(sink.records).toHaveLength(1);
    expect(stored).not.toContain(TOKEN);
    expect(stored).not.toContain(SIGN);
    // What a diagnosis needs stays.
    expect(stored).toContain('order_id=1001');
    expect(stored).toContain('kept');
  });
});

describe('record() is best-effort', () => {
  it('does not throw, and the other sinks still receive the record, when a sink throws synchronously', async () => {
    const first = memorySink('first');
    const last = memorySink('last');
    const throwing: IntegrationLogSink = {
      name: 'throwing',
      write() {
        throw new Error('disk full');
      },
    };
    const onSinkError = vi.fn();
    const recorder = recorderWith([first, throwing, last], { onSinkError });

    expect(() => recorder.record(attempt())).not.toThrow();
    await recorder.flush();

    expect(first.records).toHaveLength(1);
    expect(last.records).toHaveLength(1);
    expect(recorder.stats()).toMatchObject({ recorded: 1, written: 2, sinkFailed: 1 });
    expect(recorder.stats().bySink.throwing).toEqual({ written: 0, failed: 1, timedOut: 0 });
    expect(onSinkError).toHaveBeenCalledWith(
      expect.objectContaining({ sink: 'throwing', reason: 'failed', recordId: 'att-1' }),
    );
  });

  it('counts a rejecting sink and swallows an observer that throws too', async () => {
    const rejecting: IntegrationLogSink = { name: 'rejecting', write: () => Promise.reject(new Error('503')) };
    const recorder = recorderWith([rejecting], {
      onSinkError: () => {
        throw new Error('observer broke');
      },
    });
    recorder.record(attempt());
    await recorder.flush();
    expect(recorder.stats().sinkFailed).toBe(1);
  });

  it('returns before a slow sink settles, and times the hanging one out without stopping the others', async () => {
    const fast = memorySink('fast');
    const hanging: IntegrationLogSink = { name: 'hanging', write: () => new Promise<void>(() => undefined) };
    const recorder = recorderWith([hanging, fast], { policy: { sinkTimeoutMs: 20 } });

    recorder.record(attempt());
    // Nothing has run yet: the fan-out is a microtask the caller never awaits.
    expect(fast.records).toHaveLength(0);
    expect(recorder.stats().inFlight).toBe(1);

    await recorder.flush();
    expect(fast.records).toHaveLength(1);
    expect(recorder.stats()).toMatchObject({ sinkTimedOut: 1, written: 1, inFlight: 0 });
  });

  it('runs even a synchronous sink after the caller has continued', async () => {
    const order: string[] = [];
    const sink: IntegrationLogSink = { name: 'sync', write: () => void order.push('sink') };
    const recorder = recorderWith([sink]);
    recorder.record(attempt());
    order.push('caller');
    await recorder.flush();
    expect(order).toEqual(['caller', 'sink']);
  });

  it('drops (and counts) invalid input instead of throwing', async () => {
    const sink = memorySink();
    const recorder = recorderWith([sink]);
    const invalid = [
      attempt({ integration: '' }),
      attempt({ operation: 'has spaces' }),
      attempt({ direction: 'sideways' as never }),
      attempt({ outcome: 'meh' as never }),
      attempt({ startedAt: new Date('nope') }),
      attempt({ durationMs: Number.NaN }),
      attempt({ attempt: 0 }),
      null as never,
    ];
    for (const input of invalid) expect(() => recorder.record(input)).not.toThrow();
    await recorder.flush();
    expect(sink.records).toHaveLength(0);
    expect(recorder.stats()).toMatchObject({ received: 8, dropped: 8, recorded: 0 });
  });

  it('drops new records once the in-flight bound is reached, so a hanging sink cannot grow memory', async () => {
    const hanging: IntegrationLogSink = { name: 'hanging', write: () => new Promise<void>(() => undefined) };
    const recorder = recorderWith([hanging], { policy: { maxInFlight: 2, sinkTimeoutMs: 20 } });
    for (let index = 0; index < 5; index += 1) recorder.record(attempt({ outcome: 'failure' }));
    expect(recorder.stats()).toMatchObject({ recorded: 2, dropped: 3, inFlight: 2 });
    await recorder.flush();
  });

  it('N7: never drops a failure while a success still fits — successes stop at 80% of the bound', async () => {
    const hanging: IntegrationLogSink = { name: 'hanging', write: () => new Promise<void>(() => undefined) };
    const recorder = recorderWith([hanging], { policy: { maxInFlight: 5, sinkTimeoutMs: 20 } });
    for (let index = 0; index < 6; index += 1) recorder.record(attempt());
    expect(recorder.stats()).toMatchObject({ recorded: 4, dropped: 2, inFlight: 4 });
    recorder.record(attempt({ outcome: 'failure' }));
    expect(recorder.stats()).toMatchObject({ recorded: 5, dropped: 2, inFlight: 5 });
    recorder.record(attempt({ outcome: 'timeout' }));
    expect(recorder.stats()).toMatchObject({ recorded: 5, dropped: 3 });
    await recorder.flush();
  });

  it('rejects a correlation entry with a bad key or a value that looks like a secret, and keeps the rest', async () => {
    const sink = memorySink();
    const recorder = recorderWith([sink]);
    recorder.record(
      attempt({
        correlation: { payment: 'pay_1', 'bad key': 'x', contact: 'ana@example.com', order: 'o_1' },
      }),
    );
    await recorder.flush();
    expect(sink.records[0]?.correlation).toEqual({ payment: 'pay_1', order: 'o_1' });
    expect(recorder.stats().correlationRejected).toBe(2);
  });

  it('records nothing and fails nothing with no sinks', () => {
    const recorder = recorderWith([]);
    recorder.record(attempt());
    expect(recorder.stats()).toMatchObject({ recorded: 1, written: 0, inFlight: 0 });
  });
});

describe('the attempt shape round-trips through a stub sink', () => {
  it('records a one-shot exchange, deriving the outcome and the HTTP error from the status', async () => {
    const sink = memorySink();
    const recorder = recorderWith([sink]);
    recorder.recordExchange(
      { integration: 'acme-pay', operation: 'charge.create', correlation: { payment: 'pay_1' }, tenantId: 't_1' },
      {
        startedAt: T0,
        request: { method: 'post', url: 'https://api.acme.test/charges', headers: { 'content-type': 'application/json' }, body: { amount: 10 } },
        response: { status: 503, body: { message: 'unavailable' } },
      },
    );
    await recorder.flush();
    expect(sink.records).toEqual([
      {
        id: 'att-1',
        integration: 'acme-pay',
        operation: 'charge.create',
        correlation: { payment: 'pay_1' },
        tenantId: 't_1',
        attempt: 1,
        direction: 'outbound',
        startedAt: T0,
        durationMs: 250,
        outcome: 'failure',
        request: {
          method: 'POST',
          url: 'https://api.acme.test/charges',
          headers: { 'content-type': 'application/json' },
          body: { amount: 10 },
        },
        response: { status: 503, body: { message: 'unavailable' } },
        error: { class: 'http_5xx', message: 'HTTP 503', code: '503' },
        // Counted from when it was recorded (the clock, T0 + 250 ms), not from startedAt.
        expiresAt: new Date(T0_MS + 250 + 48 * 3600_000),
      },
    ]);
  });

  it('classifies a thrown error, and an abort as a timeout', async () => {
    const sink = memorySink();
    const recorder = recorderWith([sink]);
    const meta = { integration: 'acme-pay', operation: 'charge.create' };
    recorder.recordExchange(meta, { startedAt: T0, error: Object.assign(new TypeError('fetch failed'), { code: 'ECONNRESET' }) });
    recorder.recordExchange(meta, { startedAt: T0, error: new DOMException('aborted', 'AbortError') });
    recorder.recordExchange(meta, { startedAt: T0, error: 'plain string' });
    await recorder.flush();
    expect(sink.records.map((record) => [record.outcome, record.error])).toEqual([
      ['failure', { class: 'network', message: 'fetch failed', code: 'ECONNRESET' }],
      ['timeout', { class: 'timeout', message: 'aborted', code: 'AbortError' }],
      ['failure', { class: 'NonError', message: 'plain string' }],
    ]);
  });

  it('numbers a multi-attempt walk across a failover, keeping the correlation', async () => {
    const sink = memorySink();
    const recorder = recorderWith([sink]);
    const walk = recorder.startWalk({
      integration: 'acme-pay',
      operation: 'charge.create',
      correlation: { payment: 'pay_1' },
    });
    walk.record({ startedAt: T0, durationMs: 10, response: { status: 502 } });
    walk.record({ startedAt: new Date(T0_MS + 20), durationMs: 10, error: new Error('reset') });
    walk.record({ integration: 'other-pay', startedAt: new Date(T0_MS + 40), durationMs: 10, response: { status: 201 } });
    await recorder.flush();
    expect(walk.attempts).toBe(3);
    expect(sink.records.map((record) => [record.integration, record.attempt, record.outcome, record.correlation])).toEqual([
      ['acme-pay', 1, 'failure', { payment: 'pay_1' }],
      ['acme-pay', 2, 'failure', { payment: 'pay_1' }],
      ['other-pay', 3, 'ok', { payment: 'pay_1' }],
    ]);
  });

  it('records an inbound delivery with metadata only when no body is given', async () => {
    const sink = memorySink();
    const recorder = recorderWith([sink]);
    recorder.recordInbound(
      { integration: 'chat-channel', operation: 'webhook.message', correlation: { conversation: 'c_9' } },
      {
        startedAt: T0,
        durationMs: 3,
        request: { method: 'POST', url: '/hooks/chat', headers: { 'x-hub-signature-256': 'sha256=abc123def456' } },
        response: { status: 200 },
      },
    );
    await recorder.flush();
    const [record] = sink.records;
    expect(record).toMatchObject({ direction: 'inbound', outcome: 'ok', response: { status: 200 } });
    expect(record?.request).toEqual({
      method: 'POST',
      url: '/hooks/chat',
      headers: { 'x-hub-signature-256': '[redacted:secret:len=19]' },
    });
    expect(record?.request).not.toHaveProperty('body');
    expect(record?.expiresAt).toEqual(new Date(T0_MS + 250 + 24 * 3600_000));
  });

  it('caps a body over the limit after redacting it', async () => {
    const sink = memorySink();
    const recorder = recorderWith([sink], { policy: { maxBodyBytes: 64 } });
    recorder.record(attempt({ request: { body: { password: 'hunter2', filler: 'x'.repeat(500) } } }));
    await recorder.flush();
    const body = sink.records[0]?.request?.body as { $truncated: boolean; bytes: number; preview: string };
    expect(body.$truncated).toBe(true);
    expect(body.bytes).toBeGreaterThan(500);
    expect(new TextEncoder().encode(body.preview).length).toBeLessThanOrEqual(64);
    expect(body.preview).not.toContain('hunter2');
  });
});

describe('wrapFetch', () => {
  type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;
  type OpFetchFn = (url: string, op: string) => Promise<Response>;
  function fakeResponse(status: number, body: string, contentType = 'application/json') {
    return new Response(body, { status, headers: { 'content-type': contentType, 'set-cookie': 'sid=abc123456' } });
  }

  it('returns the exact response, reads the body from a clone, and records the redacted exchange', async () => {
    const sink = memorySink();
    const recorder = recorderWith([sink]);
    const original = fakeResponse(200, '{"id":"ch_1","client_secret":"pi_1_secret_zzz"}');
    const fetchLike = vi.fn<FetchFn>(async () => original);
    const wrapped = recorder.wrapFetch(fetchLike, {
      integration: 'acme-pay',
      operation: 'charge.create',
      correlation: { payment: 'pay_1' },
    });

    const response = await wrapped('https://api.acme.test/charges?api_key=k_live_123', {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_abcdefghijkl', 'Content-Type': 'application/json' },
      body: '{"amount":10}',
    });
    expect(response).toBe(original);
    expect(await response.json()).toEqual({ id: 'ch_1', client_secret: 'pi_1_secret_zzz' });

    await vi.waitFor(() => expect(sink.records).toHaveLength(1));
    const [record] = sink.records;
    expect(record?.request).toEqual({
      method: 'POST',
      url: 'https://api.acme.test/charges?api_key=[redacted:secret:len=10]',
      headers: { authorization: '[redacted:secret:len=23]', 'content-type': 'application/json' },
      body: { amount: 10 },
    });
    expect(record?.response?.body).toEqual({ id: 'ch_1', client_secret: '[redacted:secret:len=15]' });
    expect(record?.response?.headers?.['set-cookie']).toBe('[redacted:secret:len=13]');
  });

  it('records no body at all with captureBodies: false', async () => {
    const sink = memorySink();
    const recorder = recorderWith([sink]);
    const sendMessage: FetchFn = async () => fakeResponse(200, '{"text":"hello there"}');
    const wrapped = recorder.wrapFetch(sendMessage, {
      integration: 'chat-channel',
      operation: 'message.send',
      captureBodies: false,
    });
    await wrapped('https://chat.test/messages', { method: 'POST', body: '{"text":"hello there"}' });
    await vi.waitFor(() => expect(sink.records).toHaveLength(1));
    expect(sink.records[0]?.request).not.toHaveProperty('body');
    expect(sink.records[0]?.response).not.toHaveProperty('body');
    expect(JSON.stringify(sink.records[0])).not.toContain('hello there');
  });

  it('rethrows the exact error and records it', async () => {
    const sink = memorySink();
    const recorder = recorderWith([sink]);
    const boom = new TypeError('fetch failed');
    const failing: FetchFn = async () => Promise.reject(boom);
    const wrapped = recorder.wrapFetch(failing, {
      integration: 'acme-pay',
      operation: 'charge.create',
    });
    await expect(wrapped('https://api.acme.test/charges')).rejects.toBe(boom);
    await recorder.flush();
    expect(sink.records[0]).toMatchObject({ outcome: 'failure', error: { class: 'TypeError' }, request: { method: 'GET' } });
  });

  it('takes per-call meta, and a meta function that throws only skips recording', async () => {
    const sink = memorySink();
    const recorder = recorderWith([sink]);
    const getThing: OpFetchFn = async () => fakeResponse(404, 'not found', 'text/plain');
    const wrapped = recorder.wrapFetch(getThing, (...[, op]) => {
      if (op === 'broken') throw new Error('meta failed');
      return { integration: 'acme-pay', operation: op };
    });
    await wrapped('https://api.acme.test/x', 'charge.get');
    await expect(wrapped('https://api.acme.test/x', 'broken')).resolves.toBeInstanceOf(Response);
    await vi.waitFor(() => expect(sink.records).toHaveLength(1));
    expect(sink.records[0]).toMatchObject({ operation: 'charge.get', outcome: 'refused', response: { status: 404, body: 'not found' } });
  });
});
