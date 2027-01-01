import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_STRIPE_COPY } from '../providers/pt-BR';
import { stripeProvider } from '../providers/stripe';
import { at, chargedAt, CREDS, KEY, othersFrom, T0 } from './lost-charge-world';
import { fakeStripe } from './stripe-http-fake';

/**
 * How many pages a Stripe lookup may read (FUT-9790): 5 for each 15 minutes of
 * its window already past, never under 5 and never over 10. The charge was
 * tried at T0; the clock says how much of the window around it is past.
 */

const tried = { attemptedFrom: new Date(T0), attemptedUntil: new Date(T0) };
const find = (when = tried) => stripeProvider(PT_BR_STRIPE_COPY).findChargeByReference!(KEY, CREDS, when);

/** Stripe answering, with this many charges of other buyers a minute before T0. */
function stripeWith(others: number) {
  const stripe = fakeStripe();
  stripe.recover();
  othersFrom({ stripe }, -1, others, 0);
  return { stripe };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a window around now', () => {
  it.each([0, 400, 999])('is read for 5 pages, %s ms into the second', async (ms) => {
    const now = new Date(T0 + ms);
    vi.setSystemTime(now);
    const { stripe } = stripeWith(501);
    await expect(find({ attemptedFrom: now, attemptedUntil: now })).rejects.toThrow(/limit 5/);
    expect(stripe.windows).toHaveLength(5);
  });
});

describe('a window partly past', () => {
  it('10 minutes after the attempt is read for 9 pages, rounded up', async () => {
    at(10);
    const { stripe } = stripeWith(1001);
    await expect(find()).rejects.toThrow(/limit 9/);
    expect(stripe.windows).toHaveLength(9);
  });

  it('days after the attempt is read for 10 pages and no more', async () => {
    at(4320);
    const { stripe } = stripeWith(1001);
    await expect(find()).rejects.toThrow(/limit 10/);
    expect(stripe.windows).toHaveLength(10);
  });
});

describe('an attempt stamped ahead of our clock', () => {
  it.each([5, 20])('by %s minutes is still read for 5 pages, and answers', async (minutes) => {
    at(-minutes);
    const up = stripeWith(499);
    await expect(find()).resolves.toBeNull();
    const { id } = chargedAt(up, -2);
    await expect(find()).resolves.toMatchObject({ providerChargeId: id });
    expect(up.stripe.windows).toHaveLength(10);
  });
});
