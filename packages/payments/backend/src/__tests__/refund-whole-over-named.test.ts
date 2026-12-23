import { describe, expect, it } from 'vitest';

import { endRefundSeriesFor } from '../core/refund-series-end';
import type { RefundSeriesKey } from '../core/refund-series-store';
import { answered, B, MIN, STORES, WHOLE, world } from './refund-part-world';

/**
 * FUT-8764: a named amount was asked and its answer lost; it may have been paid. What is left on the charge is then
 * less than it was, so the host's next ask can read "the whole charge", and sent over the first it pays more than is
 * owed. It goes only when the provider's refunded total is what it was before the lost ask.
 */

const CAPTURE = 11_050;
const OWED = 6_000;
const NAMED: RefundSeriesKey = { ...WHOLE, amountCents: OWED };
const RECLAIMED: RefundSeriesKey = { ...WHOLE, boundTo: 'a later claim' };
type How = { kept: keyof typeof STORES; readBack: boolean };
type World = ReturnType<typeof world>;

const stores = (['memory', 'prisma'] as const).map((kept) => ({ kept }));
const undone = [{ undo: true }, { undo: false }];
const each = stores.flatMap((one) => undone.map((how) => ({ ...one, ...how })));

/** The named amount answered "not yet", then `second`; `undo`: the order undone and cancelled again, its claim kept. */
async function askedNamed(how: How, second: 'LOST' | 'DOWN', undo: boolean, back = 0): Promise<World> {
  const w = world(how);
  w.provider.back = back;
  w.provider.script = ['NOT_YET', second];
  await w.retrier.firstAttempt(NAMED);
  await w.sweepFor(5);
  expect(w.provider.sent).toEqual([OWED, OWED]);
  // The later attempts read nothing they can act on: the series runs out by itself, unless it is undone first.
  if (undo) await endRefundSeriesFor(w.store, NAMED, new Date(w.clock.at));
  else {
    w.provider.reads = Array.from({ length: 5 }, () => answered(503));
    await w.sweepFor(120);
    w.provider.reads = [];
  }
  w.clock.at += 5 * MIN;
  return w;
}

/** Nothing more was sent, and the row still says what may have been paid. */
async function leftForAPerson(w: World, key = WHOLE) {
  expect(w.provider.sent).toEqual([OWED, OWED]);
  expect(await w.row(key)).toMatchObject({ boundTo: key.boundTo, amountCents: OWED, refusal: 'UNKNOWN', exhausted: true, nextAt: null, claimedAt: null, settledAt: null });
}

describe('the whole charge pressed over a named amount that got no answer', () => {
  it.each(each)('it was paid, a total is read: nothing is sent, however often it is pressed (undone: $undo, $kept)', async ({ kept, undo }) => {
    const w = await askedNamed({ kept, readBack: true }, 'LOST', undo);
    for (let press = 0; press < 3; press += 1) {
      await w.retrier.press(WHOLE);
      await w.sweepFor(60);
    }
    await leftForAPerson(w);
    expect(w.provider.back).toBe(OWED);
  });

  it.each(each)('it was not paid, the total is what it was: the whole is sent once (undone: $undo, $kept)', async ({ kept, undo }) => {
    const w = await askedNamed({ kept, readBack: true }, 'DOWN', undo);
    await w.retrier.press(WHOLE);
    await w.sweepFor(60);
    expect(w.provider.sent).toEqual([OWED, OWED, CAPTURE]);
    expect(w.provider.back).toBe(CAPTURE);
    expect(await w.row(WHOLE)).toMatchObject({ amountCents: null, settledHow: 'REFUNDED', refundedBeforeCents: null, lastSentCents: null });
  });

  it.each(each.flatMap((one) => (['LOST', 'DOWN'] as const).map((second) => ({ ...one, second }))))('no total is read, $second: nothing is sent (undone: $undo, $kept)', async ({ kept, undo, second }) => {
    const w = await askedNamed({ kept, readBack: false }, second, undo);
    await w.retrier.press(WHOLE);
    await w.sweepFor(60);
    await leftForAPerson(w);
  });

  it.each(stores)('a baseline, and a provider that stops reading the total: nothing is sent ($kept)', async ({ kept }) => {
    const w = await askedNamed({ kept, readBack: true }, 'DOWN', true);
    w.provider.readBack = false;
    await w.retrier.press(WHOLE);
    await leftForAPerson(w);
  });

  it.each(stores)('no baseline, and a total read now: nothing is sent, not even over zero ($kept)', async ({ kept }) => {
    const w = await askedNamed({ kept, readBack: false }, 'DOWN', true);
    w.provider.readBack = true;
    await w.retrier.press(WHOLE);
    await leftForAPerson(w);
  });

  it.each(stores)('it was not paid, but another refund went back meanwhile: a person tells (limit, $kept)', async ({ kept }) => {
    const w = await askedNamed({ kept, readBack: true }, 'DOWN', true);
    w.provider.back += 1_000;
    await w.retrier.press(WHOLE);
    await w.sweepFor(60);
    await leftForAPerson(w);
  });

  it.each(stores)('money that was back before the ask is no difference: the rest is sent ($kept)', async ({ kept }) => {
    const w = await askedNamed({ kept, readBack: true }, 'DOWN', true, 1_000);
    await w.retrier.press(WHOLE);
    expect(w.provider.sent).toEqual([OWED, OWED, CAPTURE - 1_000]);
    expect(await w.row(WHOLE)).toMatchObject({ settledHow: 'REFUNDED' });
  });

  it.each(stores)('the charge cannot be read: nothing is sent, and the next press reads it ($kept)', async ({ kept }) => {
    const w = await askedNamed({ kept, readBack: true }, 'DOWN', true);
    w.provider.reads = [answered(503)];
    await w.retrier.press(WHOLE);
    await w.sweepFor(60);
    await leftForAPerson(w);
    await w.retrier.press(WHOLE);
    expect(w.provider.sent).toEqual([OWED, OWED, CAPTURE]);
  });

  it.each(stores)('pressed under another claim: the ask is remembered, press after press ($kept)', async ({ kept }) => {
    const w = await askedNamed({ kept, readBack: true }, 'LOST', true);
    await w.retrier.press(RECLAIMED);
    await w.retrier.press(RECLAIMED);
    await leftForAPerson(w, RECLAIMED);
  });

  it.each(stores)('left for a person, then the named amount pressed: read back as paid, sent never ($kept)', async ({ kept }) => {
    const w = await askedNamed({ kept, readBack: true }, 'LOST', true);
    await w.retrier.press(WHOLE);
    await w.retrier.press(NAMED);
    expect(w.provider.sent).toEqual([OWED, OWED]);
    expect(await w.row(NAMED)).toMatchObject({ settledHow: 'ADOPTED' });
  });

  it.each(stores)('the whole charge went back at the provider: adopted, and settled by it ($kept)', async ({ kept }) => {
    const w = await askedNamed({ kept, readBack: true }, 'DOWN', true);
    const gateway = { refund: async () => Promise.reject(new Error('never')), refreshCharge: async () => ({ status: 'REFUNDED' as const, amount: { amountCents: CAPTURE, currency: 'BRL' } }) };
    const { createRefundRetrier } = await import('../core/refund-series');
    await createRefundRetrier({ gateway, store: w.store, host: w.host, now: () => new Date(w.clock.at) } as never).press(WHOLE);
    expect(w.host.refunded).toHaveBeenLastCalledWith(expect.objectContaining({ amountCents: null }), { snapshot: null, adopted: true, refundedCents: CAPTURE });
    expect(await w.row(WHOLE)).toMatchObject({ settledHow: 'ADOPTED' });
  });

  it.each(stores)('nothing is owed any more: the series ends, unread ($kept)', async ({ kept }) => {
    const w = await askedNamed({ kept, readBack: true }, 'LOST', true);
    w.host.stillOwed.mockResolvedValueOnce(false);
    await w.retrier.press(WHOLE);
    expect(w.provider.sent).toEqual([OWED, OWED]);
    expect(await w.row(WHOLE)).toMatchObject({ settledHow: 'ENDED', amountCents: OWED, refusal: 'UNKNOWN' });
  });

  it.each(stores)('undone while its charge is read: nothing is sent ($kept)', async ({ kept }) => {
    const w = await askedNamed({ kept, readBack: true }, 'DOWN', true);
    w.before('refreshCharge', 1, () => w.retrier.end(WHOLE));
    await w.retrier.press(WHOLE);
    expect(w.provider.sent).toEqual([OWED, OWED]);
    expect(await w.row(WHOLE)).toMatchObject({ settledHow: 'ENDED', refusal: 'UNKNOWN' });
  });

  it.each(stores)('a first ask of the whole charge refused over it: the sweep does not ask again ($kept)', async ({ kept }) => {
    const w = await askedNamed({ kept, readBack: true }, 'LOST', true);
    w.provider.script = ['NOT_YET'];
    await w.retrier.firstAttempt(RECLAIMED);
    await w.sweepFor(60);
    expect(w.provider.back).toBe(OWED);
    expect(await w.row(RECLAIMED)).toMatchObject({ amountCents: OWED, refusal: 'UNKNOWN', exhausted: true, nextAt: null });
  });

  it.each(stores)('settled by a person after it was held: no press sends it ($kept)', async ({ kept }) => {
    const w = await askedNamed({ kept, readBack: false }, 'LOST', true);
    await w.retrier.press(WHOLE);
    expect(await w.retrier.settleByHand(WHOLE)).toBe(true);
    await w.retrier.press(WHOLE);
    expect(w.provider.sent).toEqual([OWED, OWED]);
  });
});

describe('what the lost named ask does not hold', () => {
  const answers = (['REFUSED', 'NOT_YET'] as const).flatMap((second) => stores.map((one) => ({ ...one, second })));
  it.each(answers)('the named amount answered $second: the whole is sent ($kept)', async ({ kept, second }) => {
    const w = world({ kept });
    w.provider.script = ['NOT_YET', second];
    await w.retrier.firstAttempt(NAMED);
    await w.sweepFor(5);
    await endRefundSeriesFor(w.store, NAMED, new Date(w.clock.at));
    await w.retrier.press(WHOLE);
    expect(w.provider.sent).toEqual([OWED, OWED, CAPTURE]);
  });

  const lost = (['LOST', 'DOWN'] as const).flatMap((second) => [true, false].flatMap((readBack) => stores.map((one) => ({ ...one, second, readBack }))));
  it.each(lost)('a whole charge asked before, $second: pressed again it takes what is left (read back: $readBack, $kept)', async ({ kept, readBack, second }) => {
    const w = world({ kept, readBack });
    w.provider.script = ['NOT_YET', second];
    await w.retrier.firstAttempt(WHOLE);
    await w.sweepFor(5);
    await endRefundSeriesFor(w.store, WHOLE, new Date(w.clock.at));
    await w.retrier.press(WHOLE);
    expect(w.provider.sent).toHaveLength(3);
    expect(w.provider.back).toBe(CAPTURE);
  });

  it.each(stores)("a part of another subject holds nothing of the order's ($kept)", async ({ kept }) => {
    const w = world({ kept });
    await w.ranOut(B, 'LOST');
    await w.retrier.press(WHOLE);
    expect(w.provider.back).toBe(CAPTURE);
  });
});
