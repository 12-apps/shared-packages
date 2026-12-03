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
  // Each attempt is recorded at its own start, so its expiry is start + window.
  const recordedAt = { value: T0 };
  const recorder = createIntegrationRecorder({
    sinks: [log.sink],
    generateId: () => ids.shift() ?? 'att-overflow',
    clock: () => recordedAt.value,
  });
  for (const input of inputs) {
    recordedAt.value = input.startedAt;
    recorder.record(input);
  }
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
    expect(timeline.attempts[0]?.error).toEqual({ class: 'http_5xx', message: 'HTTP 502', code: '502' });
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
  it('groups failures by integration + operation + error class + outcome, most recent first, and ignores successes', async () => {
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
      { integration: 'acme-pay', operation: 'charge.create', errorClass: 'TimeoutError', outcome: 'timeout', count: 1, lastSeen: at(20) },
      { integration: 'courier', operation: 'dispatch.create', errorClass: 'http_4xx', outcome: 'refused', count: 1, lastSeen: at(15) },
      { integration: 'acme-pay', operation: 'charge.create', errorClass: 'http_5xx', outcome: 'failure', count: 2, lastSeen: at(10) },
    ]);
    const onlyCourier = await log.reader.failureSummary({ from: at(0), to: at(3600) }, { integration: 'courier' });
    expect(onlyCourier).toHaveLength(1);
  });

  it('never folds a refusal into a failure of the same integration, operation and error class', async () => {
    const auth = { response: { status: 401 } };
    const { log } = await seeded([
      attempt('acme-pay', 'webhook.charge', 0, 'failure', auth),
      attempt('acme-pay', 'webhook.charge', 5, 'refused', { ...auth, direction: 'inbound' }),
      attempt('acme-pay', 'webhook.charge', 6, 'refused', { ...auth, direction: 'inbound' }),
    ]);
    const groups = await log.reader.failureSummary({ from: at(0), to: at(3600) });
    expect(groups.map((group) => [group.outcome, group.count])).toEqual([
      ['refused', 2],
      ['failure', 1],
    ]);
    expect(new Set(groups.map((group) => group.errorClass)).size).toBe(1);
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
    expect(await prune(at(30 * 3600))).toEqual({ deleted: 1, done: true });
    expect(delegates.rows.map((row) => [row.outcome, row.startedAt])).toEqual([
      ['failure', at(0)],
      ['ok', at(3600 * 20)],
    ]);
    expect(delegates.correlationRows).toHaveLength(2);
    expect(await prune(at(49 * 3600))).toEqual({ deleted: 2, done: true });
    expect(delegates.rows).toHaveLength(0);
    expect(delegates.correlationRows).toHaveLength(0);
  });

  it('N3: deletes in bounded batches and says when rows remain', async () => {
    const store = await seeded(
      Array.from({ length: 5 }, (_unused, index) => attempt('acme-pay', 'charge.create', index, 'ok')),
    );
    const now = at(48 * 3600);
    expect(await store.log.prune(now, { batchSize: 2, maxBatches: 1 })).toEqual({ deleted: 2, done: false });
    expect(store.delegates.rows).toHaveLength(3);
    expect(await store.log.prune(now, { batchSize: 2, maxBatches: 5 })).toEqual({ deleted: 3, done: true });
    expect(store.delegates.rows).toHaveLength(0);
    const deletes = store.delegates.calls.filter((call) => call.method === 'attempts.deleteMany');
    expect(deletes).toHaveLength(3);
  });
});

describe('N2: timeline pages, either way, and filters by tenant', () => {
  async function walk() {
    const payment = { payment: 'pi_3MtwBwLkdIwHu7ix28a3tqPa' };
    return seeded(
      Array.from({ length: 5 }, (_unused, index) =>
        attempt('acme-pay', 'charge.create', index, 'failure', {
          correlation: payment,
          attempt: index + 1,
          tenantId: index === 2 ? 't_other' : 't_1',
        }),
      ),
    );
  }

  it('oldest first, two per page, reaches every attempt once', async () => {
    const { log } = await walk();
    const ref = { kind: 'payment', value: 'pi_3MtwBwLkdIwHu7ix28a3tqPa' };
    const first = await log.reader.timeline(ref, { limit: 2 });
    const second = await log.reader.timeline(ref, { limit: 2, cursor: first.nextCursor });
    const third = await log.reader.timeline(ref, { limit: 2, cursor: second.nextCursor });
    expect([first, second, third].map((page) => page.attempts.map((item) => item.attempt))).toEqual([[1, 2], [3, 4], [5]]);
    expect(third.nextCursor).toBeNull();
    expect(first.truncated).toBe(true);
  });

  it('newest first puts the latest attempts on the first page', async () => {
    const { log } = await walk();
    const ref = { kind: 'payment', value: 'pi_3MtwBwLkdIwHu7ix28a3tqPa' };
    const first = await log.reader.timeline(ref, { limit: 2, order: 'desc' });
    const second = await log.reader.timeline(ref, { limit: 2, order: 'desc', cursor: first.nextCursor });
    expect(first.attempts.map((item) => item.attempt)).toEqual([5, 4]);
    expect(second.attempts.map((item) => item.attempt)).toEqual([3, 2]);
  });

  it('a tenant sees only its own attempts', async () => {
    const { log } = await walk();
    const timeline = await log.reader.timeline({ kind: 'payment', value: 'pi_3MtwBwLkdIwHu7ix28a3tqPa' }, { tenantId: 't_1' });
    expect(timeline.attempts.map((item) => item.attempt)).toEqual([1, 2, 4, 5]);
  });
});

describe('meta round-trips through the database sink, redacted', () => {
  it('an inbound verdict is stored and read back; a credential-named field is not', async () => {
    const { log } = await seeded([
      attempt('acme-pay', 'webhook.charge', 0, 'refused', {
        direction: 'inbound',
        correlation: { payment: 'pay_1' },
        meta: { verdict: 'refused', reason: 'bad_signature', signer: 'v1', retried: false, webhook_secret: 'whk-1' },
      }),
    ]);
    const [item] = (await log.reader.timeline({ kind: 'payment', value: 'pay_1' })).attempts;
    expect(item?.meta).toEqual({
      verdict: 'refused',
      reason: 'bad_signature',
      signer: 'v1',
      retried: false,
      webhook_secret: '[redacted:secret:len=5]',
    });
  });
});
