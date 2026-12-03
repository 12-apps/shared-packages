import { describe, expect, it, vi } from 'vitest';

import type { IntegrationLogSink } from '../../core/ports';
import { readerOf } from '../../core/ports';
import { createIntegrationRecorder } from '../../core/recorder';
import type { IntegrationAttempt } from '../../core/types';
import { createFakeDelegates } from '../../query/__tests__/fake-delegates';
import { createConsoleSink, formatAttemptLine } from '../console';
import { createFileSink, utcDay } from '../file';
import { createPrismaIntegrationLog } from '../prisma';
import { rowToAttempt } from '../prisma-delegates';
import type { SentryCaptureContext } from '../sentry';
import { createSentrySink } from '../sentry';

const T0 = new Date('2026-12-03T10:00:00.000Z');

const FAILURE: IntegrationAttempt = {
  id: 'att-failure',
  integration: 'acme-pay',
  operation: 'charge.create',
  correlation: { payment: 'pay_1', order: 'o_1' },
  tenantId: 't_1',
  attempt: 2,
  direction: 'outbound',
  startedAt: T0,
  durationMs: 812,
  outcome: 'failure',
  request: {
    method: 'POST',
    url: 'https://api.acme.test/charges',
    headers: { authorization: '[redacted:secret:len=20]' },
    body: { amount: 10, card: { number: '[redacted:card:len=16:last4=4242]' } },
  },
  response: { status: 503, headers: { 'retry-after': '1' }, body: 'upstream down' },
  error: { class: 'HttpStatus', message: 'HTTP 503', code: '503' },
  expiresAt: new Date(T0.getTime() + 48 * 3600_000),
};

const MINIMAL: IntegrationAttempt = {
  id: 'att-minimal',
  integration: 'acme-pay',
  operation: 'ping',
  correlation: {},
  tenantId: null,
  attempt: 1,
  direction: 'inbound',
  startedAt: T0,
  durationMs: 0,
  outcome: 'ok',
  expiresAt: new Date(T0.getTime() + 24 * 3600_000),
};

interface SinkUnderTest {
  readonly sink: IntegrationLogSink;
  /** What the sink's destination holds now, as text. */
  stored(): Promise<string>;
  readonly queryable: boolean;
}

const FACTORIES: readonly (readonly [string, () => Promise<SinkUnderTest>])[] = [
  [
    'console',
    async () => {
      const logger = { info: vi.fn(), warn: vi.fn() };
      const stored = async () => [...logger.info.mock.calls, ...logger.warn.mock.calls].flat().join('\n');
      return { sink: createConsoleSink({ logger, format: 'json' }), stored, queryable: false };
    },
  ],
  [
    'file',
    async () => {
      // The real-disk half (directory creation, rotation) is tests/integration/file-sink.test.ts.
      const append = vi.fn<(path: string, line: string) => Promise<void>>(async () => undefined);
      return {
        sink: createFileSink({ path: '/logs/attempts.jsonl', append }),
        stored: async () => append.mock.calls.map(([, line]) => line).join(''),
        queryable: false,
      };
    },
  ],
  [
    'sentry',
    async () => {
      const events: { message: string; context: SentryCaptureContext }[] = [];
      const client = { captureMessage: (message: string, context: SentryCaptureContext) => void events.push({ message, context }) };
      return { sink: createSentrySink({ client, include: 'all' }), stored: async () => JSON.stringify(events), queryable: false };
    },
  ],
  [
    'prisma',
    async () => {
      const delegates = createFakeDelegates();
      return {
        sink: createPrismaIntegrationLog(delegates).sink,
        stored: async () => JSON.stringify(delegates.rows.map(rowToAttempt)),
        queryable: true,
      };
    },
  ],
];

describe.each(FACTORIES)('the sink contract: %s', (_name, factory) => {
  it('has a name and stores a full failure record, keeping its id and its redaction markers', async () => {
    const { sink, stored } = await factory();
    expect(sink.name).toMatch(/\S/);
    await sink.write(FAILURE);
    const text = await stored();
    expect(text).toContain('att-failure');
    expect(text).toContain('[redacted:card:len=16:last4=4242]');
  });

  it('stores a minimal record with no request, response or error', async () => {
    const { sink, stored } = await factory();
    await expect(Promise.resolve(sink.write(MINIMAL))).resolves.toBeUndefined();
    expect(await stored()).toContain('att-minimal');
  });

  it('says plainly whether it can be queried', async () => {
    const { sink, queryable } = await factory();
    expect(readerOf(sink) !== null).toBe(queryable);
  });
});

describe('fan-out isolation', () => {
  it('with three sinks where the middle one throws, the other two still receive the record', async () => {
    const logger = { info: vi.fn(), warn: vi.fn() };
    const delegates = createFakeDelegates();
    const throwingSentry = createSentrySink({
      client: {
        captureMessage: () => {
          throw new Error('sentry transport down');
        },
      },
    });
    const recorder = createIntegrationRecorder({
      sinks: [createConsoleSink({ logger }), throwingSentry, createPrismaIntegrationLog(delegates).sink],
    });
    recorder.record({ ...FAILURE, id: undefined, expiresAt: undefined } as never);
    await recorder.flush();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(delegates.rows).toHaveLength(1);
    expect(recorder.stats().bySink).toEqual({
      'integration-log-console': { written: 1, failed: 0, timedOut: 0 },
      'integration-log-sentry': { written: 0, failed: 1, timedOut: 0 },
      'integration-log-db': { written: 1, failed: 0, timedOut: 0 },
    });
  });
});

describe('sink specifics', () => {
  it('console: one readable line, warn for a failure and info for an ok', () => {
    const logger = { info: vi.fn(), warn: vi.fn() };
    const sink = createConsoleSink({ logger });
    sink.write(FAILURE);
    sink.write(MINIMAL);
    expect(logger.warn).toHaveBeenCalledWith(
      '[integration-log] acme-pay charge.create #2 failure 503 812ms payment=pay_1 order=o_1 HttpStatus: HTTP 503',
    );
    expect(logger.info).toHaveBeenCalledWith(formatAttemptLine(MINIMAL));
    expect(formatAttemptLine(MINIMAL)).toBe('[integration-log] <- acme-pay ping #1 ok 0ms');
  });

  it('file: rotates by day when the path is a function of the start time', async () => {
    const appended: [string, string][] = [];
    const sink = createFileSink({
      path: (at) => `/logs/attempts-${utcDay(at)}.jsonl`,
      append: async (...call) => void appended.push(call),
    });
    await sink.write(FAILURE);
    expect(appended[0]?.[0]).toBe('/logs/attempts-2026-12-03.jsonl');
    expect(appended[0]?.[1].endsWith('\n')).toBe(true);
  });

  it('sentry: sends failures only by default, with correlation ids as tags and the exchange as context', () => {
    const captureMessage = vi.fn();
    const sink = createSentrySink({ client: { captureMessage } });
    sink.write(MINIMAL);
    sink.write(FAILURE);
    expect(captureMessage).toHaveBeenCalledTimes(1);
    const [message, context] = captureMessage.mock.calls[0] as [string, SentryCaptureContext];
    expect(message).toBe('acme-pay charge.create failure — HttpStatus: HTTP 503');
    expect(context.level).toBe('error');
    expect(context.tags).toMatchObject({
      'correlation.payment': 'pay_1',
      'correlation.order': 'o_1',
      'integration.name': 'acme-pay',
      'integration.error_class': 'HttpStatus',
      'integration.tenant': 't_1',
    });
    expect(context.contexts.integration_attempt).toMatchObject({ request: FAILURE.request, response: FAILURE.response });
    expect(context.fingerprint).toEqual(['integration-log', 'acme-pay', 'charge.create', 'HttpStatus']);
  });

  it('prisma: writes the attempt and one correlation row per key, omitting empty JSON columns', async () => {
    const delegates = createFakeDelegates();
    await createPrismaIntegrationLog(delegates).sink.write(MINIMAL);
    await createPrismaIntegrationLog(delegates).sink.write(FAILURE);
    const [minimalCall] = delegates.calls;
    expect(minimalCall?.args).not.toHaveProperty('requestHeaders');
    expect(minimalCall?.args).not.toHaveProperty('responseBody');
    expect(delegates.correlationRows.map((row) => [row.attemptId, row.kind, row.value])).toEqual([
      ['att-failure', 'payment', 'pay_1'],
      ['att-failure', 'order', 'o_1'],
    ]);
    expect(rowToAttempt(delegates.rows[1]!)).toEqual(FAILURE);
    expect(rowToAttempt(delegates.rows[0]!)).toEqual(MINIMAL);
  });
});
