import { describe, expect, it } from 'vitest';

import { MAX_PAGE_SIZE, MAX_TIMELINE_LIMIT } from '../../core/ports';
import { createIntegrationRecorder } from '../../core/recorder';
import type { AttemptInput, AttemptOutcome } from '../../core/types';
import { createPrismaIntegrationLog } from '../../sinks/prisma';
import { IntegrationLogQueryError, decodeCursor, encodeCursor } from '../prisma-reader';
import { createFakeDelegates } from './fake-delegates';

const T0 = new Date('2026-12-03T10:00:00.000Z');
const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000);

async function seeded(inputs: AttemptInput[]) {
  const delegates = createFakeDelegates();
  const log = createPrismaIntegrationLog(delegates);
  const ids = Array.from({ length: inputs.length }, (_unused, index) => `att-${String(index + 1).padStart(3, '0')}`);
  const recorder = createIntegrationRecorder({
    sinks: [log.sink],
    generateId: () => ids.shift() ?? 'att-overflow',
  });
  for (const input of inputs) recorder.record(input);
  await recorder.flush();
  expect(recorder.stats().written).toBe(inputs.length);
  return { delegates, log };
}

function attempt(
  integration: string,
  operation: string,
  startedAtSeconds: number,
  outcome: AttemptOutcome,
  extra: Partial<AttemptInput> = {},
): AttemptInput {
  return {
    integration,
    operation,
    direction: 'outbound',
    startedAt: at(startedAtSeconds),
    durationMs: 100,
    outcome,
    ...extra,
  };
}

describe('timeline', () => {
  it('returns a seeded multi-attempt walk in order, with every attempt number', async () => {
    const payment = { payment: 'pay_1' };
    const { log } = await seeded([
      attempt('acme-pay', 'charge.create', 2, 'ok', { correlation: payment, attempt: 3 }),
      attempt('acme-pay', 'charge.create', 0, 'failure', { correlation: payment, attempt: 1, response: { status: 502 } }),
      attempt('acme-pay', 'charge.create', 1, 'timeout', { correlation: payment, attempt: 2, error: { class: 'TimeoutError', message: 't' } }),
      attempt('acme-pay', 'charge.create', 1, 'ok', { correlation: { payment: 'pay_2' } }),
    ]);
    const timeline = await log.reader.timeline({ kind: 'payment', value: 'pay_1' });
    expect(timeline.truncated).toBe(false);
    expect(timeline.attempts.map((item) => [item.attempt, item.outcome])).toEqual([
      [1, 'failure'],
      [2, 'timeout'],
      [3, 'ok'],
    ]);
    expect(timeline.attempts[0]?.error).toEqual({ class: 'HttpStatus', message: 'HTTP 502', code: '502' });
  });

  it('interleaves a correlation id spanning two integrations by start time', async () => {
    const order = { order: 'o_7' };
    const { log } = await seeded([
      attempt('acme-pay', 'charge.create', 10, 'ok', { correlation: { ...order, payment: 'pay_7' } }),
      attempt('courier', 'dispatch.create', 5, 'ok', { correlation: order }),
      attempt('acme-pay', 'charge.capture', 30, 'failure', { correlation: order }),
      attempt('courier', 'dispatch.update', 20, 'refused', { correlation: order, direction: 'inbound' }),
      attempt('courier', 'dispatch.create', 15, 'ok', { correlation: { order: 'o_8' } }),
    ]);
    const timeline = await log.reader.timeline({ kind: 'order', value: 'o_7' });
    expect(timeline.attempts.map((item) => `${item.integration}:${item.operation}`)).toEqual([
      'courier:dispatch.create',
      'acme-pay:charge.create',
      'courier:dispatch.update',
      'acme-pay:charge.capture',
    ]);
    const byPayment = await log.reader.timeline({ kind: 'payment', value: 'pay_7' });
    expect(byPayment.attempts).toHaveLength(1);
  });

  it('is bounded: the limit is honoured and capped, and truncation is reported', async () => {
    const inputs = Array.from({ length: 5 }, (_unused, index) =>
      attempt('acme-pay', 'poll', index, 'ok', { correlation: { payment: 'pay_1' } }),
    );
    const { log, delegates } = await seeded(inputs);
    const timeline = await log.reader.timeline({ kind: 'payment', value: 'pay_1' }, { limit: 3 });
    expect(timeline.attempts).toHaveLength(3);
    expect(timeline.truncated).toBe(true);
    await log.reader.timeline({ kind: 'payment', value: 'pay_1' }, { limit: 100_000 });
    const lastCall = delegates.calls.at(-1)?.args as { take: number };
    expect(lastCall.take).toBe(MAX_TIMELINE_LIMIT + 1);
    await expect(log.reader.timeline({ kind: '', value: 'x' })).rejects.toBeInstanceOf(IntegrationLogQueryError);
  });
});

describe('list', () => {
  it('filters by integration, operation, outcome, tenant and window, newest first', async () => {
    const { log } = await seeded([
      attempt('acme-pay', 'charge.create', 0, 'ok', { tenantId: 't_1' }),
      attempt('acme-pay', 'charge.create', 10, 'failure', { tenantId: 't_1' }),
      attempt('acme-pay', 'charge.create', 20, 'timeout', { tenantId: 't_2' }),
      attempt('acme-pay', 'refund.create', 30, 'failure', { tenantId: 't_1' }),
      attempt('courier', 'dispatch.create', 40, 'failure', { tenantId: 't_1' }),
    ]);
    const failing = await log.reader.list({ integration: 'acme-pay', outcome: ['failure', 'timeout'] });
    expect(failing.items.map((item) => item.startedAt)).toEqual([at(30), at(20), at(10)]);

    const narrowed = await log.reader.list({
      integration: 'acme-pay',
      operation: 'charge.create',
      outcome: 'failure',
      tenantId: 't_1',
      from: at(5),
      to: at(15),
    });
    expect(narrowed.items.map((item) => item.startedAt)).toEqual([at(10)]);
    expect(narrowed.nextCursor).toBeNull();
  });

  it('pages with a keyset cursor that survives ties on the start time', async () => {
    const inputs = [0, 0, 0, 1, 2, 2, 3].map((seconds) => attempt('acme-pay', 'poll', seconds, 'ok'));
    const { log } = await seeded(inputs);
    const collect = async (cursor: string | null, pages: string[][]): Promise<string[][]> => {
      const page = await log.reader.list({}, { cursor, limit: 3 });
      const collected = [...pages, page.items.map((item) => item.id)];
      return page.nextCursor && collected.length < 10 ? collect(page.nextCursor, collected) : collected;
    };
    const pages = await collect(null, []);
    const seen = pages.flat();
    expect(pages).toHaveLength(3);
    expect(new Set(seen).size).toBe(7);
    expect(seen).toEqual(['att-007', 'att-006', 'att-005', 'att-004', 'att-003', 'att-002', 'att-001']);
  });

  it('caps the page size and refuses a bad cursor or limit', async () => {
    const { log, delegates } = await seeded([attempt('acme-pay', 'poll', 0, 'ok')]);
    await log.reader.list({}, { limit: 10_000 });
    expect((delegates.calls.at(-1)?.args as { take: number }).take).toBe(MAX_PAGE_SIZE + 1);
    await expect(log.reader.list({}, { cursor: 'garbage' })).rejects.toBeInstanceOf(IntegrationLogQueryError);
    await expect(log.reader.list({}, { limit: 0 })).rejects.toBeInstanceOf(IntegrationLogQueryError);
  });

  it('round-trips a cursor', () => {
    const cursor = encodeCursor({ startedAt: T0, id: 'id_with_underscores' });
    expect(decodeCursor(cursor)).toEqual({ startedAt: T0, id: 'id_with_underscores' });
  });
});

describe('failureSummary', () => {
  it('groups failures by integration + operation + error class, most recent first, and ignores successes', async () => {
    const { log } = await seeded([
      attempt('acme-pay', 'charge.create', 0, 'failure', { response: { status: 503 } }),
      attempt('acme-pay', 'charge.create', 10, 'failure', { response: { status: 503 } }),
      attempt('acme-pay', 'charge.create', 20, 'timeout', { error: { class: 'TimeoutError', message: 't' } }),
      attempt('acme-pay', 'charge.create', 25, 'ok'),
      attempt('courier', 'dispatch.create', 15, 'refused', { response: { status: 422 } }),
      attempt('courier', 'dispatch.create', 9_999, 'failure', { response: { status: 500 } }),
    ]);
    const groups = await log.reader.failureSummary({ from: at(0), to: at(3600) });
    expect(groups).toEqual([
      { integration: 'acme-pay', operation: 'charge.create', errorClass: 'TimeoutError', count: 1, lastSeen: at(20) },
      { integration: 'courier', operation: 'dispatch.create', errorClass: 'HttpStatus', count: 1, lastSeen: at(15) },
      { integration: 'acme-pay', operation: 'charge.create', errorClass: 'HttpStatus', count: 2, lastSeen: at(10) },
    ]);
    const onlyCourier = await log.reader.failureSummary({ from: at(0), to: at(3600) }, { integration: 'courier' });
    expect(onlyCourier).toHaveLength(1);
  });

  it('refuses an empty, inverted or over-wide window', async () => {
    const { reader } = (await seeded([])).log;
    await expect(reader.failureSummary({ from: at(10), to: at(10) })).rejects.toBeInstanceOf(IntegrationLogQueryError);
    await expect(reader.failureSummary({ from: at(0), to: at(8 * 24 * 3600) })).rejects.toBeInstanceOf(
      IntegrationLogQueryError,
    );
  });
});

describe('prune', () => {
  it('removes only attempts past their window, and their correlation rows with them', async () => {
    const store = await seeded([
      attempt('acme-pay', 'charge.create', 0, 'ok', { correlation: { payment: 'pay_1' } }),
      attempt('acme-pay', 'charge.create', 0, 'failure', { correlation: { payment: 'pay_1' } }),
      attempt('acme-pay', 'charge.create', 3600 * 20, 'ok', { correlation: { payment: 'pay_2' } }),
    ]);
    const { delegates } = store;
    const prune = store.log.prune;
    expect(await prune(at(30 * 3600))).toEqual({ deleted: 1 });
    expect(delegates.rows.map((row) => [row.outcome, row.startedAt])).toEqual([
      ['failure', at(0)],
      ['ok', at(3600 * 20)],
    ]);
    expect(delegates.correlationRows).toHaveLength(2);
    expect(await prune(at(49 * 3600))).toEqual({ deleted: 2 });
    expect(delegates.rows).toHaveLength(0);
    expect(delegates.correlationRows).toHaveLength(0);
  });
});
