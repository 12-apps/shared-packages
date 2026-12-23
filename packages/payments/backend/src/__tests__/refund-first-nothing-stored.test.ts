import { describe, expect, it } from 'vitest';

import type { RefundSeriesRow } from '../core/refund-series-store';
import { A, answered, B, inDoubtRow, MIN, part, T0, world } from './refund-part-world';

/**
 * FUT-8058: what a part's first attempt asks of the store. A host that has just read, under its claim, that nothing is
 * stored says so, and the attempt's own two reads of that go. Nothing else may: the row is stored before the send, and
 * a row the host did not see is met all the same.
 */

const FRESH = { nothingStored: true };
const STORE = new Set(['find', 'findByReference', 'insert', 'saveIf']);
const storeCalls = (calls: readonly string[]) => calls.filter((call) => STORE.has(call));

const BLIND = { readBack: false };
const TOTAL = { readBack: true };
const ANSWERS = ['OK', 'REFUSED', 'FAILED', 'NOT_YET', 'LOST', 'DOWN', 'NOT_CONNECTED', 'CREDENTIALS'] as const;
const EVERY_ANSWER = [BLIND, TOTAL].flatMap((how) => (['memory', 'prisma'] as const).flatMap((kept) => ANSWERS.map((answer) => ({ ...how, kept, answer }))));

/** The first attempt's answer and the row it leaves, for a comparison. */
async function firstAsk(how: { readBack: boolean; kept?: 'memory' | 'prisma' }, answer: (typeof ANSWERS)[number], options?: typeof FRESH) {
  const w = world(how);
  w.provider.script = [answer];
  const result = await w.retrier.firstAttempt(A, { reason: 'canceled' }, options).catch((error: unknown) => ({ kind: 'THROWN', error }));
  return { result, row: await w.row(A), sent: w.provider.sent, reasons: w.provider.reasons, reports: w.onProviderFailure.mock.calls, trail: w.host.attempted.mock.calls };
}

describe('the statements of a first attempt', () => {
  it.each(['OK', 'REFUSED', 'FAILED', 'LOST'] as const)('no refunded total, answered %s: the row, the mark before the send, the answer', async (answer) => {
    const w = world(BLIND);
    w.provider.script = [answer];
    await w.retrier.firstAttempt(A, {}, FRESH);
    expect(storeCalls(w.calls)).toEqual(['insert', 'saveIf', 'saveIf']);
    expect(w.calls.indexOf('refund'), 'the mark is stored before the send').toBe(w.calls.indexOf('saveIf') + 1);
  });

  it.each(['OK', 'REFUSED'] as const)('with a refunded total, answered %s: the siblings are still read twice', async (answer) => {
    const w = world(TOTAL);
    w.provider.script = [answer];
    await w.retrier.firstAttempt(A, {}, FRESH);
    expect(storeCalls(w.calls)).toEqual(['insert', 'findByReference', 'saveIf', 'findByReference', 'saveIf']);
  });

  it('a host that says nothing of the store: both reads stay', async () => {
    const w = world(BLIND);
    await w.retrier.firstAttempt(A);
    expect(storeCalls(w.calls)).toEqual(['find', 'findByReference', 'insert', 'saveIf', 'saveIf']);
  });

  it.each(EVERY_ANSWER)('answers and stores what it did with its reads: %o', async ({ answer, ...how }) => {
    expect(await firstAsk(how, answer, FRESH)).toEqual(await firstAsk(how, answer));
  });
});

describe('a refusal no attempt follows is ended by the save that keeps it', () => {
  it.each([
    [BLIND, 'REFUSED', { refusal: 'REFUSED', exhausted: false, refundedBeforeCents: null }],
    [TOTAL, 'REFUSED', { refusal: 'REFUSED', exhausted: false, refundedBeforeCents: null, refundedBeforeAt: null }],
    [BLIND, 'LOST', { refusal: 'UNKNOWN', exhausted: true, lastSentCents: 1_000 }],
  ] as const)('%o, answered %s', async (how, answer, left) => {
    const { row } = await firstAsk(how, answer, FRESH);
    expect(row).toMatchObject({ ...left, settledHow: 'ENDED', settledAt: new Date(T0).toISOString(), claimedAt: null, nextAt: null, reported: true });
  });

  it('one with attempts left stays live', async () => {
    const { row } = await firstAsk(TOTAL, 'NOT_YET', FRESH);
    expect(row).toMatchObject({ refusal: 'NOT_YET', exhausted: false, settledAt: null, settledHow: null });
  });
});

describe('the process dies between the send and the save of its answer', () => {
  const died = async (how: { readBack: boolean }) => {
    const w = world(how);
    w.before('saveIf', 2, () => Promise.reject(new Error('the process died')));
    await expect(w.retrier.firstAttempt(A, {}, FRESH)).rejects.toThrow('the process died');
    expect(await w.row(A)).toMatchObject({ refusal: 'UNKNOWN', lastSentCents: 1_000, settledAt: null });
    await w.sweepFor(30);
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([1_000]);
    return w;
  };

  it('no refunded total: the row waits for a person, and neither the sweep, a press nor the next cancel sends again', async () => {
    const w = await died(BLIND);
    const next = { ...A, boundTo: 'the next cancel' };
    await w.retrier.firstAttempt(next);
    w.clock.at += 5 * MIN;
    await w.retrier.press(next);
    expect(w.provider.sent).toEqual([1_000]);
    expect(await w.row(A)).toMatchObject({ refusal: 'UNKNOWN', exhausted: true, settledAt: null });
  });

  it('with a refunded total: the sweep reads the charge and records the money as back', async () => {
    const w = await died(TOTAL);
    expect(await w.row(A)).toMatchObject({ settledHow: 'ADOPTED' });
    expect(w.provider.back).toBe(1_000);
  });
});

describe('a row stored after the host looked', () => {
  /** A's row as another process left it, and what the first attempt then does, with the host's word and without. */
  const meets = async (over: Partial<RefundSeriesRow>, options?: typeof FRESH) => {
    const w = world(BLIND);
    await w.store.insert(inDoubtRow(A, T0 - 10 * MIN, { refundedBeforeCents: null, refundedBeforeAt: null, lastSentCents: 1_000, ...over }));
    const result = await w.retrier.firstAttempt(A, {}, options);
    return { result, row: await w.row(A), sent: w.provider.sent };
  };
  const back = { settledAt: new Date(T0 - MIN).toISOString(), nextAt: null, refusal: null };

  it.each<[string, Partial<RefundSeriesRow>]>([
    ['an attempt of this claim in flight', { claimedAt: new Date(T0 - 1_000).toISOString() }],
    ['this claim already paid', { ...back, settledHow: 'REFUNDED' }],
    ['another claim open and unanswered', { boundTo: 'other', exhausted: true, nextAt: null }],
    ['an unanswered ask an undo ended', { boundTo: 'other', exhausted: true, nextAt: null, settledAt: back.settledAt, settledHow: 'ENDED' }],
  ])('%s: the insert loses, the part is looked at, and nothing is sent', async (_what, over) => {
    const met = await meets(over, FRESH);
    expect(met.sent).toEqual([]);
    expect(met).toEqual(await meets(over));
  });

  it('a "no" an undo ended: looked at, and the part is asked', async () => {
    const over = { boundTo: 'other', refusal: 'REFUSED' as const, exhausted: true, nextAt: null, settledAt: back.settledAt, settledHow: 'ENDED' as const };
    const met = await meets(over, FRESH);
    expect(met.sent).toEqual([1_000]);
    expect(met).toEqual(await meets(over));
  });

  const lost = inDoubtRow(B, T0 - MIN);
  it.each<[string, Partial<RefundSeriesRow>]>([
    ['in doubt', {}],
    ['settled meanwhile', { ...back, settledHow: 'REFUNDED', lastSentCents: 700 }],
    ['out of attempts', { exhausted: true, nextAt: null }],
  ])('a sibling %s, on a provider with a total: the attempt is given back, nothing sent', async (_what, over) => {
    const w = world(TOTAL);
    await w.store.insert({ ...lost, ...over });
    expect(await w.retrier.firstAttempt(A, {}, FRESH)).toMatchObject({ kind: 'UNKNOWN', row: { attempt: 0, exhausted: false } });
    expect(w.provider.sent).toEqual([]);
    await w.sweepFor(3);
    expect(w.provider.sent, 'the sweep sends the part once').toContain(1_000);
    expect(w.provider.sent.filter((cents) => cents === 1_000)).toHaveLength(1);
  });

  it('a sibling stored between the mark and the send is met by the last read', async () => {
    const w = world(TOTAL);
    w.before('findByReference', 2, () => w.store.insert(lost));
    expect(await w.retrier.firstAttempt(A, {}, FRESH)).toMatchObject({ kind: 'UNKNOWN', row: { attempt: 0 } });
    expect(w.provider.sent).toEqual([]);
  });
});

describe('a whole charge', () => {
  it('is sent as before, whatever the host says of the store', async () => {
    const w = world(BLIND);
    w.provider.script = [];
    expect(await w.retrier.firstAttempt(part('order', null), {}, FRESH)).toMatchObject({ kind: 'REFUNDED' });
    expect(storeCalls(w.calls)).toEqual([]);
  });

  it('refused with no answer still opens its series', async () => {
    const w = world(BLIND);
    w.provider.script = ['DOWN'];
    const result = await w.retrier.firstAttempt(part('order', null), {}, FRESH);
    expect(result).toMatchObject({ kind: 'UNKNOWN', error: answered(503), row: { amountCents: null } });
  });
});
