import { describe, expect, it } from 'vitest';

import { endRefundSeriesFor } from '../core/refund-series-end';
import type { RefundSeriesKey } from '../core/refund-series-store';
import { B, MIN, STORES, WHOLE, world } from './refund-part-world';

/**
 * FUT-8764: a refund that names an amount, refused once and then lost, may have been paid. An undo that let the
 * host's claim go had the next cancel ask for the same amount again, out of money the store owes nobody.
 */

const NAMED: RefundSeriesKey = { ...WHOLE, amountCents: 6_000 };
type Kept = keyof typeof STORES;

const asked = [
  { what: "the order's own amount", key: NAMED },
  { what: 'a part', key: B },
];
const worlds = (['memory', 'prisma'] as const).flatMap((kept) => [true, false].map((readBack) => ({ kept, readBack })));
const cases = asked.flatMap((one) => worlds.map((each) => ({ ...one, ...each })));

/** Attempt 1 answered "not yet", attempt 2 answered `second`; then the host undoes the order. */
async function undone(key: RefundSeriesKey, { kept, readBack }: { kept: Kept; readBack: boolean }, second: 'LOST' | 'DOWN' | 'REFUSED' | 'NOT_YET') {
  const w = world({ kept, readBack });
  w.provider.script = ['NOT_YET', second];
  await w.retrier.firstAttempt(key);
  await w.sweepFor(5);
  expect(w.provider.sent).toHaveLength(2);
  const end = await endRefundSeriesFor(w.store, key, new Date(w.clock.at));
  w.clock.at += 5 * MIN;
  return { ...w, end };
}

describe('an undo over a named amount whose attempt 2 got no answer', () => {
  it.each(cases)('$what, lost but paid: the claim is kept, and nothing is sent on its own (read back: $readBack, $kept)', async ({ key, ...how }) => {
    const w = await undone(key, how, 'LOST');
    expect(w.end).toEqual({ ended: true, clearClaim: false });
    await w.sweepFor(60);
    expect(w.provider.sent).toHaveLength(2);
    expect(w.provider.back).toBe(key.amountCents);
    expect(await w.row(key)).toMatchObject({ settledHow: 'ENDED', refusal: 'UNKNOWN' });
  });

  it.each(cases)('$what, lost and not paid: the claim is kept too, nobody can tell yet (read back: $readBack, $kept)', async ({ key, ...how }) => {
    const w = await undone(key, how, 'DOWN');
    expect(w.end).toEqual({ ended: true, clearClaim: false });
  });

  it.each(cases)('$what, pressed under the kept claim after it was paid: never paid twice (read back: $readBack, $kept)', async ({ key, ...how }) => {
    const w = await undone(key, how, 'LOST');
    await w.retrier.press(key);
    await w.sweepFor(60);
    expect(w.provider.back).toBe(key.amountCents);
    expect(await w.row(key)).toMatchObject(how.readBack ? { settledHow: 'ADOPTED' } : { settledAt: null, exhausted: true, refusal: 'UNKNOWN' });
  });

  it.each(cases)('$what, pressed under the kept claim when it was not paid: sent once more only on proof (read back: $readBack, $kept)', async ({ key, ...how }) => {
    const w = await undone(key, how, 'DOWN');
    await w.retrier.press(key);
    await w.sweepFor(60);
    expect(w.provider.back).toBe(how.readBack ? key.amountCents : 0);
    expect(await w.row(key)).toMatchObject(how.readBack ? { settledHow: 'REFUNDED' } : { settledAt: null, exhausted: true, refusal: 'UNKNOWN' });
  });
});

describe('an undo that still lets the claim go', () => {
  it.each(cases.flatMap((one) => (['REFUSED', 'NOT_YET'] as const).map((second) => ({ ...one, second }))))('$what, attempt 2 answered $second (read back: $readBack, $kept)', async ({ key, second, ...how }) => {
    expect((await undone(key, how, second)).end).toEqual({ ended: true, clearClaim: true });
  });

  it.each(worlds)('the whole charge, attempt 2 lost: asked again it takes only what is left (read back: $readBack, $kept)', async (how) => {
    expect((await undone(WHOLE, how, 'LOST')).end).toEqual({ ended: true, clearClaim: true });
  });
});
