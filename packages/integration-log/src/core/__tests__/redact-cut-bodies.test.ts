/**
 * IL1 review round 4, B-R2: a body judged as TEXT (a stream `wrapFetch` read
 * only the head of, a string past the 1 MiB parse limit, a body the caller
 * already cut) keeps its card context. Each case leaked on 7c35ed1.
 */
import { describe, expect, it, vi } from 'vitest';

import type { IntegrationLogSink } from '../ports';
import { createIntegrationRecorder } from '../recorder';
import { createRedactor } from '../redact';
import type { AttemptInput, IntegrationAttempt } from '../types';
import { REDACTION_FIXTURES } from './redact-fixtures';

const T0 = new Date(1_796_292_000_000);
const CHUNK = 16 * 1024;

function captureSink(): IntegrationLogSink & { records: IntegrationAttempt[] } {
  const records: IntegrationAttempt[] = [];
  return { name: 'capture', records, write: (record) => void records.push(record) };
}

/** The response body as an object, padded with `bytes` of filler before or after its fields. */
function paddedResponse(fixture: AttemptInput, bytes: number, where: 'before' | 'after'): Record<string, unknown> {
  const raw = fixture.response?.body;
  const body = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Record<string, unknown>;
  const note = 'lorem ipsum dolor sit amet '.repeat(Math.ceil(bytes / 27));
  return where === 'before' ? { note, ...body } : { ...body, note };
}

function streamOf(text: string): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  const chunks = Array.from({ length: Math.ceil(bytes.length / CHUNK) }, (_unused, index) =>
    bytes.slice(index * CHUNK, (index + 1) * CHUNK),
  );
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

function leaked(record: IntegrationAttempt | undefined, secrets: readonly string[]): string[] {
  const serialized = JSON.stringify(record);
  return secrets.filter((secret) => serialized.includes(secret));
}

const cases = REDACTION_FIXTURES.flatMap((fixture) =>
  (['before', 'after'] as const).map((where) => [fixture.name, where, fixture] as const),
);

describe('B-R2: a 500 KB response streamed through wrapFetch in 16 KB chunks', () => {
  it.each(cases)('%s, padding %s the fields, stores none of its secrets', async (_name, where, fixture) => {
    const sink = captureSink();
    const recorder = createIntegrationRecorder({ sinks: [sink], clock: () => T0 });
    const text = JSON.stringify(paddedResponse(fixture.input, 500_000, where));
    const response = {
      status: fixture.input.response?.status ?? 200,
      headers: { 'content-type': 'application/json' },
      clone: () => ({ text: async () => text, body: streamOf(text) }),
    };
    const wrapped = recorder.wrapFetch(async () => response, { integration: 'acme-pay', operation: 'stream' });
    await wrapped();
    await vi.waitFor(() => expect(sink.records).toHaveLength(1));
    expect(leaked(sink.records[0], fixture.secrets)).toEqual([]);
  });
});

describe('B-R2: the same bodies through record(), judged as text', () => {
  async function recordedBody(body: string, fixture: AttemptInput): Promise<IntegrationAttempt | undefined> {
    const sink = captureSink();
    const recorder = createIntegrationRecorder({ sinks: [sink], clock: () => T0 });
    recorder.record({ ...fixture, request: undefined, error: undefined, response: { status: 200, body } });
    await recorder.flush();
    return sink.records[0];
  }

  it.each(cases)('%s, padding %s, as a string past 1 MiB', async (_name, where, fixture) => {
    const body = JSON.stringify(paddedResponse(fixture.input, 1_100_000, where));
    expect(leaked(await recordedBody(body, fixture.input), fixture.secrets)).toEqual([]);
  });

  it.each(cases)('%s, padding %s, as a JSON string the caller cut at 32 KiB', async (_name, where, fixture) => {
    const body = JSON.stringify(paddedResponse(fixture.input, 40_000, where)).slice(0, 32_768);
    expect(leaked(await recordedBody(body, fixture.input), fixture.secrets)).toEqual([]);
  });
});

describe('B-R2: card context in text', () => {
  it('the review input: a card id and holder in a body cut before its card closes', () => {
    const scan = createRedactor();
    const out = scan.text('{"charges":[{"payment_method":{"type":"CREDIT_CARD","card":{"brand":"visa","last_digits":"1111","id":"CARD_AB12CD34","holder":{"name":"ANA SOUZA"');
    expect(out).not.toMatch(/CARD_AB12CD34|ANA SOUZA/);
    expect(out).toContain('"brand":"visa"');
    expect(out).toContain('"last_digits":"1111"');
  });

  it('the span closes with its card: ids and names after it are kept', () => {
    const scan = createRedactor();
    const out = scan.text('{"card":{"id":"CARD_1","note":"a } in a string"},"id":"ORDE_1A2B","customer_ref":"c-1","name":"Item"}');
    expect(out).not.toContain('CARD_1');
    expect(out).toContain('"note":"a } in a string"');
    expect(out).toContain('"id":"ORDE_1A2B"');
    expect(out).toContain('"name":"Item"');
  });

  it('a cartao object in a form-like text is a card too', () => {
    const out = createRedactor().text("cartao={ 'nome': 'x', name: 'BRUNO LIMA', 'number': '5555555555554444' }");
    expect(out).not.toMatch(/BRUNO LIMA|5555555555554444/);
  });

  it.each([
    ['closed card objects', '"card":{"id":"x"},'.repeat(55_000)],
    ['card objects that never close', '"card":{"id":"x",'.repeat(60_000)],
    ['quotes inside one card', `"card":{${'"\\"'.repeat(250_000)}`],
  ])('scans 1 MB of %s in bounded time', (_name, text) => {
    const scan = createRedactor();
    // eslint-disable-next-line test-flakiness/no-random-data -- the elapsed time IS the requirement (B1 for card spans)
    const started = performance.now();
    scan.text(text);
    // eslint-disable-next-line test-flakiness/no-random-data -- see above
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});
