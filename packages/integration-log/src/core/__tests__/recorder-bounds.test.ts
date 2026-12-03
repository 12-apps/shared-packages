/**
 * The recorder's bounds and per-integration policy (IL1 review round 1:
 * N4, N5, N8, N9, N12, N15). Each case failed on d28f30d.
 */
import { describe, expect, it, vi } from 'vitest';

import * as api from '../../index';
import type { IntegrationLogSink } from '../ports';
import { createIntegrationRecorder } from '../recorder';
import type { RecorderOptions } from '../recorder';
import type { AttemptInput, IntegrationAttempt } from '../types';

const T0_MS = 1_796_292_000_000;
const T0 = new Date(T0_MS);
const HOUR = 3_600_000;

function memorySink(): IntegrationLogSink & { records: IntegrationAttempt[] } {
  const records: IntegrationAttempt[] = [];
  return { name: 'memory', records, write: (record) => void records.push(record) };
}

function recorderWith(sink: IntegrationLogSink, extra: Partial<RecorderOptions> = {}) {
  return createIntegrationRecorder({ sinks: [sink], clock: () => T0, ...extra });
}

function attempt(overrides: Partial<AttemptInput> = {}): AttemptInput {
  return {
    integration: 'acme-pay',
    operation: 'charge.create',
    direction: 'outbound',
    startedAt: T0,
    durationMs: 10,
    outcome: 'ok',
    ...overrides,
  };
}

describe('N4: expiresAt is counted from when the attempt was recorded', () => {
  it('a startedAt a year in the future still expires 24 hours after recording', async () => {
    const sink = memorySink();
    const recorder = recorderWith(sink);
    recorder.record(attempt({ startedAt: new Date(T0_MS + 365 * 24 * HOUR) }));
    recorder.record(attempt({ startedAt: new Date(T0_MS - 30 * 24 * HOUR), outcome: 'failure' }));
    await recorder.flush();
    expect(sink.records.map((record) => record.expiresAt)).toEqual([
      new Date(T0_MS + 24 * HOUR),
      new Date(T0_MS + 48 * HOUR),
    ]);
  });
});

describe('N5: numbers fit the INT4 columns', () => {
  it('a duration of Date.now() and a huge attempt number are clamped, not lost at the insert', async () => {
    const sink = memorySink();
    const recorder = recorderWith(sink);
    recorder.record(attempt({ durationMs: T0_MS, attempt: 10_000_000_000 }));
    recorder.record(attempt({ durationMs: -5 }));
    await recorder.flush();
    expect(sink.records.map((record) => [record.durationMs, record.attempt])).toEqual([
      [2_147_483_647, 2_147_483_647],
      [0, 1],
    ]);
  });
});

describe('N8: per-integration policy applies on every recording path', () => {
  const policy = {
    integrations: {
      'chat-channel': { captureBodies: false },
      'acme-pay': { redaction: { keys: ['merchant_ref'] } },
    },
  };

  it('metadata-only on record, recordExchange, recordInbound and walks', async () => {
    const sink = memorySink();
    const recorder = recorderWith(sink, { policy });
    const meta = { integration: 'chat-channel', operation: 'message' };
    const exchange = { startedAt: T0, request: { method: 'POST', body: 'a person words' }, response: { status: 200, body: 'ok' } };
    recorder.record(attempt({ ...meta, request: exchange.request, response: exchange.response }));
    recorder.recordExchange(meta, exchange);
    recorder.recordInbound(meta, exchange);
    recorder.startWalk(meta).record(exchange);
    await recorder.flush();
    expect(sink.records).toHaveLength(4);
    for (const record of sink.records) {
      expect(record.request).toEqual({ method: 'POST' });
      expect(record.response).toEqual({ status: 200 });
    }
  });

  it('metadata-only on wrapFetch, without reading the response', async () => {
    const sink = memorySink();
    const recorder = recorderWith(sink, { policy });
    const clone = vi.fn(() => ({ text: async () => '{"text":"a person words"}' }));
    const fetchLike = async () => ({ status: 200, headers: { 'content-type': 'application/json' }, clone });
    const wrapped = recorder.wrapFetch(fetchLike, { integration: 'chat-channel', operation: 'send' });
    await wrapped();
    await vi.waitFor(() => expect(sink.records).toHaveLength(1));
    expect(clone).not.toHaveBeenCalled();
    expect(sink.records[0]?.response).toEqual({ status: 200, headers: { 'content-type': 'application/json' } });
  });

  it('an integration redaction rule applies to that integration only, on top of the base', async () => {
    const sink = memorySink();
    const recorder = recorderWith(sink, { policy });
    recorder.record(attempt({ request: { body: { merchant_ref: 'm-1', password: 'p' } } }));
    recorder.record(attempt({ integration: 'other-pay', request: { body: { merchant_ref: 'm-1' } } }));
    await recorder.flush();
    expect(sink.records[0]?.request?.body).toEqual({
      merchant_ref: '[redacted:secret:len=3]',
      password: '[redacted:secret:len=1]',
    });
    expect(sink.records[1]?.request?.body).toEqual({ merchant_ref: 'm-1' });
  });
});

describe('N12: wrapFetch never reads a long-lived stream to its end', () => {
  it('stops at the byte bound and cancels the clone of an endless stream', async () => {
    const sink = memorySink();
    const recorder = recorderWith(sink, { policy: { maxBodyBytes: 1024 } });
    const chunk = new TextEncoder().encode('x'.repeat(512));
    const pull = vi.fn((controller: ReadableStreamDefaultController<Uint8Array>) => controller.enqueue(chunk));
    const cancel = vi.fn();
    const endless = () => new ReadableStream<Uint8Array>({ pull, cancel });
    const response = {
      status: 200,
      headers: { 'content-type': 'text/plain' },
      clone: () => ({ text: async () => new Promise<string>(() => undefined), body: endless() }),
    };
    const wrapped = recorder.wrapFetch(async () => response, { integration: 'acme-pay', operation: 'stream' });
    await wrapped();
    await vi.waitFor(() => expect(sink.records).toHaveLength(1));
    await vi.waitFor(() => expect(cancel).toHaveBeenCalled());
    expect(pull.mock.calls.length).toBeLessThan(10);
    const body = sink.records[0]?.response?.body as { $truncated: boolean; bytes: number };
    expect(body.$truncated).toBe(true);
  });

  it('does not read an event stream at all', async () => {
    const sink = memorySink();
    const recorder = recorderWith(sink);
    const clone = vi.fn(() => ({ text: async () => '' }));
    const response = { status: 200, headers: { 'content-type': 'text/event-stream' }, clone };
    await recorder.wrapFetch(async () => response, { integration: 'acme-pay', operation: 'events' })();
    await vi.waitFor(() => expect(sink.records).toHaveLength(1));
    expect(clone).not.toHaveBeenCalled();
  });
});

describe('meta: small scalar facts on any attempt (the inbound verdict)', () => {
  it('keeps valid scalars, redacts credential-named ones, and counts what it refuses', async () => {
    const sink = memorySink();
    const recorder = recorderWith(sink);
    recorder.recordInbound(
      { integration: 'acme-pay', operation: 'webhook.charge' },
      {
        startedAt: T0,
        response: { status: 401 },
        meta: {
          verdict: 'refused',
          reason: 'bad_signature',
          attempts: 3,
          api_key: 'abc123',
          'bad key': 'x',
          long: 'x'.repeat(300),
          nested: { a: 1 } as unknown as string,
        },
      },
    );
    await recorder.flush();
    expect(sink.records[0]?.meta).toEqual({
      verdict: 'refused',
      reason: 'bad_signature',
      attempts: 3,
      api_key: '[redacted:secret:len=6]',
    });
    expect(recorder.stats().metaRejected).toBe(3);
  });

  it('an attempt without meta has no meta field', async () => {
    const sink = memorySink();
    const recorder = recorderWith(sink);
    recorder.record(attempt({ meta: {} }));
    await recorder.flush();
    expect(sink.records[0]).not.toHaveProperty('meta');
  });
});

describe('N15: counters', () => {
  it('an invalid success counts as dropped, not sampled out', () => {
    const recorder = recorderWith(memorySink(), { policy: { successSampleRate: 0 } });
    recorder.record(attempt({ operation: '' }));
    recorder.record(attempt());
    expect(recorder.stats()).toMatchObject({ received: 2, dropped: 1, sampledOut: 1, recorded: 0 });
  });
});

describe('N9: the root entry offers no way around redaction', () => {
  it('exports no fan-out, sink delivery or policy internals', () => {
    for (const name of ['fanOut', 'deliverToSink', 'capBody', 'shouldKeep', 'resolvePolicy', 'expiresAtFor', 'retentionMs']) {
      expect(api).not.toHaveProperty(name);
    }
    expect(api).toHaveProperty('createIntegrationRecorder');
  });
});
