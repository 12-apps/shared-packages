import { describe, expect, it } from 'vitest';

import { chargeStillFree, refundRowsOfCharge } from '../index';
import { heardOver } from '../core/refund-series-open-asks';
import { baselineFor } from '../core/refund-series-part';
import type { RefundSeriesKey, RefundSeriesRow } from '../core/refund-series-store';
import type { ChargeSnapshot } from '../index';
import { A, B, STORES, T0, WHOLE, world } from './refund-part-world';

/**
 * FUT-9338: one part asked more than once. What another claim may do after "no answer, then no" (FUT-8801), and how
 * far the figure can be from the truth when two asks of one claim both land.
 */

type World = ReturnType<typeof world>;
const CHARGED = 11_050;
const KEPT = Object.keys(STORES) as (keyof typeof STORES)[];
const claimed = (key: RefundSeriesKey, boundTo: string): RefundSeriesKey => ({ ...key, boundTo });

const snapshotAt = (back: number, readBack = true, status?: ChargeSnapshot['status']): ChargeSnapshot => ({
  provider: 'pagbank',
  providerChargeId: 'CHAR_1',
  method: 'CARD',
  amount: { amountCents: CHARGED, currency: 'BRL' },
  status: status ?? (back === 0 ? 'PAID' : 'PARTIALLY_REFUNDED'),
  ...(readBack || back > 0 ? { refundedAmount: { amountCents: back, currency: 'BRL' } } : {}),
});
const figureOf = async (sim: World, back = 0, readBack = true) => chargeStillFree(snapshotAt(back, readBack), await refundRowsOfCharge(sim.store, WHOLE));

describe('a part whose row went "no answer, then no", asked by another claim', () => {
  const noThenHeld = async (kept: keyof typeof STORES) => {
    const sim = world({ kept });
    sim.provider.script = ['DOWN', 'REFUSED'];
    await sim.retrier.openDue(A);
    await sim.sweepFor(40);
    const again = claimed(A, 'asked-again');
    await sim.retrier.firstAttempt(again).catch(() => undefined);
    return { sim, again };
  };

  it.each(KEPT)('%s, a provider that reports its total: held for a press, which reads the charge and returns the part once', async (kept) => {
    const { sim, again } = await noThenHeld(kept);
    await sim.sweepFor(40);
    expect(sim.provider.sent).toHaveLength(2);
    expect((await figureOf(sim)).freeCents).toBe(CHARGED - 1_000);
    const reads = sim.calls.filter((call) => call === 'refreshCharge').length;
    await sim.retrier.press(again);
    await sim.retrier.press(again);
    expect(sim.calls.filter((call) => call === 'refreshCharge').length).toBeGreaterThan(reads);
    expect(sim.provider).toMatchObject({ back: 1_000, sent: [1_000, 1_000, 1_000] });
    expect(await sim.row(A)).toMatchObject({ settledHow: 'REFUNDED' });
  });

  it.each(KEPT)('%s, a provider that reports none: no first ask and no press sends it again', async (kept) => {
    const sim = world({ kept, readBack: false });
    sim.provider.script = ['LOST'];
    await sim.retrier.openDue(A);
    await sim.sweepFor(40);
    const again = claimed(A, 'asked-again');
    await sim.retrier.firstAttempt(again).catch(() => undefined);
    await sim.retrier.press(again);
    await sim.sweepFor(40);
    expect(sim.provider).toMatchObject({ back: 1_000, sent: [1_000] });
    expect(await figureOf(sim, 0, false)).toMatchObject({ freeCents: CHARGED - 1_000, unknown: true });
  });
});

/** The first send of the part stalls past its claim, the sweep asks again, and the first lands last. */
async function stalled(kept: keyof typeof STORES, second: 'OK' | 'LOST', readBack = true) {
  const sim = world({ kept, readBack });
  sim.provider.script = [second, 'LOST'];
  await sim.retrier.openDue(A);
  sim.before('refund', 1, () => sim.sweepFor(4));
  await sim.retrier.runDue();
  return sim;
}
const STALLED = KEPT.flatMap((kept) => (['OK', 'LOST'] as const).map((second) => ({ kept, second })));

describe('one claim whose part was asked twice, both landing', () => {
  it.each(STALLED)('$kept, the second says $second: only a provider that reports its total is asked twice', async ({ kept, second }) => {
    expect((await stalled(kept, second)).provider).toMatchObject({ back: 2_000, sent: [1_000, 1_000] });
    expect((await stalled(kept, second, false)).provider).toMatchObject({ back: 1_000, sent: [1_000] });
  });

  it.each(STALLED)('$kept, the second says $second: a snapshot newer than both makes the figure exact, and unknown', async ({ kept, second }) => {
    const sim = await stalled(kept, second);
    const exact = { freeCents: CHARGED - 2_000, unknown: true, reasons: ['RETURNED_UNEXPLAINED'] };
    expect(await figureOf(sim, 2_000)).toMatchObject(exact);
    // On a charge the provider still calls paid, all of its total is on the way: still as much is gone.
    const rows = await refundRowsOfCharge(sim.store, WHOLE);
    expect(chargeStillFree(snapshotAt(2_000, true, 'PAID'), rows)).toMatchObject(exact);
    await sim.sweepFor(60);
    expect(await figureOf(sim, 2_000)).toMatchObject(exact);
  });

  it.each(STALLED)('$kept, the second says $second: with an older snapshot free is too high by the one ask, and no more', async ({ kept, second }) => {
    const sim = await stalled(kept, second);
    expect((await figureOf(sim)).freeCents).toBe(CHARGED - 2_000 + 1_000);
    expect((await figureOf(sim, 1_000)).freeCents).toBe(CHARGED - 2_000 + 1_000);
  });

  it.each(KEPT)('%s: a total the asks do not add up to is still all outside', async (kept) => {
    const sim = await stalled(kept, 'OK');
    expect((await figureOf(sim, 2_001)).freeCents).toBe(CHARGED - 1_000 - 2_001);
    // Asked once: twice its amount is not its own.
    const once = world({ kept });
    await once.retrier.openDue(A);
    await once.retrier.runDue();
    expect((await figureOf(once, 2_000)).freeCents).toBe(CHARGED - 3_000);
  });

  it.each(KEPT)('%s: a sibling back beside them is not taken for one of them', async (kept) => {
    const sim = await stalled(kept, 'OK');
    await sim.retrier.openDue(B);
    await sim.retrier.runDue();
    expect((await figureOf(sim, sim.provider.back)).freeCents).toBe(CHARGED - sim.provider.back);
  });
});

/** `first` stalls, is undone, and is asked again, by `again`, with no answer: two open asks. */
async function twoOpen(kept: keyof typeof STORES, script: World['provider']['script'], again: RefundSeriesKey = A) {
  const sim = world({ kept });
  sim.provider.script = script;
  await sim.retrier.openDue(A);
  sim.before('refund', 1, async () => {
    await sim.retrier.end(A);
    await sim.retrier.press(again);
  });
  await sim.retrier.runDue();
  return sim;
}

describe('two open asks of one part', () => {
  it.each(KEPT)('%s: a third ask that is refused leaves both open', async (kept) => {
    const sim = await twoOpen(kept, ['DOWN', 'DOWN', 'REFUSED']);
    await sim.sweepFor(40);
    expect(sim.provider.sent).toHaveLength(3);
    expect((await figureOf(sim)).freeCents).toBe(CHARGED - 2_000);
  });

  it.each(KEPT)('%s: another claim that never reaches the provider leaves both open', async (kept) => {
    const sim = await twoOpen(kept, ['DOWN', 'DOWN', 'CREDENTIALS']);
    await sim.retrier.end(A);
    await sim.retrier.press(claimed(A, 'third')).catch(() => undefined);
    expect(await sim.row(A)).toMatchObject({ boundTo: 'third' });
    expect((await figureOf(sim)).freeCents).toBe(CHARGED - 2_000);
  });

  it.each(KEPT)('%s: pressed again and again, both are still counted', async (kept) => {
    const sim = await twoOpen(kept, ['LOST', 'LOST'], claimed(A, 'asked-again'));
    await sim.retrier.press(A);
    await sim.retrier.press(A);
    await sim.retrier.press(A);
    expect(sim.provider).toMatchObject({ back: 2_000, sent: [1_000, 1_000] });
    expect(await sim.row(A)).toMatchObject({ refusal: 'UNKNOWN', lastSentCents: -4 });
    expect((await figureOf(sim)).freeCents).toBe(CHARGED - 2_000);
  });

  it.each(KEPT)('%s: undone, pressed with no credentials, then read: the money is found', async (kept) => {
    const sim = await twoOpen(kept, ['LOST', 'DOWN', 'CREDENTIALS']);
    await sim.retrier.end(A);
    await sim.retrier.press(A).catch(() => undefined);
    await sim.retrier.press(A).catch(() => undefined);
    expect(sim.provider.back).toBe(1_000);
    expect((await figureOf(sim)).freeCents).toBeLessThanOrEqual(CHARGED - 1_000);
  });
});

const row = (over: Partial<RefundSeriesRow>): RefundSeriesRow => ({
  ...A, id: 'a', version: 1, series: 1, attempt: 1, nextAt: null, claimedAt: null, exhausted: true, refusal: null, reported: false,
  settledAt: null, settledHow: null, cause: null, amountCents: 1_000, ...over,
});

describe('what a total can be of one row alone', () => {
  const back = { settledAt: new Date(T0).toISOString(), settledHow: 'REFUNDED' as const, attempt: 2 };
  const baseline = { refundedBeforeCents: 0, refundedBeforeAt: new Date(T0).toISOString() };
  it.each([
    ['asked twice for all of it, and read back', { ...back, ...baseline, lastSentCents: 1_000 }, 2_000],
    ['asked with no total to read it back by', { ...back, lastSentCents: 1_000 }, 3_000],
    ['whose last ask was for the rest only', { ...back, ...baseline, lastSentCents: 600 }, 3_000],
    ['waiting, never asked', { ...baseline, attempt: 0, exhausted: false }, 3_000],
  ])('a part %s, and twice its amount back', (_what, over, gone) => {
    expect(chargeStillFree(snapshotAt(2_000), [row(over)])).toMatchObject({ freeCents: CHARGED - gone, unknown: true });
  });

  it('undone and asked again under its own claim, a part keeps its own baseline; under another, it is the older ask\'s', () => {
    const undone = row({ ...baseline, refusal: 'UNKNOWN', lastSentCents: 1_000, settledAt: baseline.refundedBeforeAt, settledHow: 'ENDED' });
    expect(baselineFor(undone, A)).toEqual({ lastSentCents: -2 });
    expect(baselineFor(undone, claimed(A, 'third'))).toEqual({ lastSentCents: -1 });
  });
});

describe('what a "no" leaves of the asks before it', () => {
  const asked = { refusal: 'UNKNOWN' as const };
  const before = { refundedBeforeCents: 0, refundedBeforeAt: new Date(T0).toISOString() };
  it.each([
    ['a part that marks its send', row({}), { ...asked, lastSentCents: 1_000 }, asked],
    ['a part of a release that marked no send, by its baseline', row({}), { ...asked, ...before }, asked],
    ['a part never asked', row({}), asked, {}],
    ['a whole charge', row({ amountCents: null }), asked, asked],
    ['a whole charge the provider had answered', row({ amountCents: null }), { refusal: 'NOT_YET' as const }, {}],
    ['a part the provider had answered', row({}), { refusal: 'NOT_YET' as const, lastSentCents: 1_000 }, {}],
  ])('%s', (_what, sent, said, keeps) => {
    expect(heardOver(sent, said)).toEqual(keeps);
  });

  it('a part given back to a sibling with no answer of its own still counts the older ask', () => {
    expect(chargeStillFree(snapshotAt(0), [row({ lastSentCents: -1 })])).toMatchObject({ freeCents: CHARGED - 1_000 });
  });

  it.each(KEPT)('%s: a part the provider refused, then never sent, frees its money', async (kept) => {
    const sim = world({ kept });
    sim.provider.script = ['REFUSED', 'CREDENTIALS'];
    await sim.retrier.openDue(A);
    await sim.sweepFor(40);
    await sim.retrier.firstAttempt(A).catch(() => undefined);
    expect(await sim.row(A)).toMatchObject({ refundedBeforeCents: null });
    expect(await figureOf(sim)).toMatchObject({ freeCents: CHARGED, unknown: false });
  });

  it.each(KEPT)('%s: a part back over an open ask, then a first ask that never left, keeps the open one', async (kept) => {
    const sim = await twoOpen(kept, ['OK', 'DOWN', 'CREDENTIALS']);
    await sim.retrier.firstAttempt(claimed(A, 'third')).catch(() => undefined);
    expect((await figureOf(sim)).freeCents).toBeLessThanOrEqual(CHARGED - 1_000);
  });
});
