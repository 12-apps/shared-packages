import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ChargeLookup } from '../core/settlement-hints';
import { PT_BR_STRIPE_COPY } from '../providers/pt-BR';
import { stripeProvider } from '../providers/stripe';
import { around, aroundNow, at, chargedAt, CREDS, KEY, othersFrom, T0, tooManyAt } from './lost-charge-world';
import { fakeStripe } from './stripe-http-fake';

/**
 * A lookup whose proof takes in around NOW, and says so (FUT-9819): it is read
 * first, and the time of the attempts after it, up to where that proof begins.
 */

const when = (minutes: number) => new Date(T0 + minutes * 60_000);
/** Tried at T0, and around now too. */
const TRIED: ChargeLookup = { attemptedFrom: when(0), attemptedUntil: when(0), aroundNow: 'ALSO' };
const find = (lookup: ChargeLookup = TRIED) => stripeProvider(PT_BR_STRIPE_COPY).findChargeByReference!(KEY, CREDS, lookup);

function stripeUp() {
  const stripe = fakeStripe();
  stripe.recover();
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

describe('the two times of a lookup', () => {
  it('are read once when the attempt is as new as now', async () => {
    const up = stripeUp();
    await expect(find()).resolves.toBeNull();
    expect(up.stripe.windows).toEqual([aroundNow(0)]);
  });

  it('meet with no second between them, though the clock steps back while the first is read', async () => {
    const up = stripeUp();
    up.stripe.state.pageTakesSeconds = -60;
    at(3);
    const { id } = chargedAt(up, 3 - 15.5);
    await expect(find()).resolves.toMatchObject({ providerChargeId: id });
  });

  it('are both read whole when around now could not be: the attempts may hold what it did not reach', async () => {
    const up = stripeUp();
    at(3);
    const { id } = chargedAt(up, -10);
    othersFrom(up, -5, 550, 0);
    await expect(find()).resolves.toMatchObject({ providerChargeId: id });
  });

  it('do not prove an absence when around now could not be read', async () => {
    const up = stripeUp();
    at(60);
    tooManyAt(up, 60);
    await expect(find()).rejects.toThrow(/undetermined, not absent/);
  });

  it('do not prove an absence when the time of the attempts could not be read', async () => {
    const up = stripeUp();
    at(60);
    tooManyAt(up, 0);
    await expect(find()).rejects.toThrow(/undetermined, not absent/);
  });
});

describe('a canceled charge, which took no money', () => {
  it('around now does not hide the live one of the attempts, also where the two times overlap', async () => {
    const up = stripeUp();
    at(20);
    chargedAt(up, 18).status = 'canceled';
    const { id } = chargedAt(up, 10);
    await expect(find()).resolves.toMatchObject({ providerChargeId: id, status: 'PAID' });
  });

  it.each([['around now', 60], ['at the attempts', 0]])('%s alone is still the answer', async (_where, minutes) => {
    const up = stripeUp();
    at(60);
    chargedAt(up, minutes).status = 'canceled';
    await expect(find()).resolves.toMatchObject({ status: 'CANCELED' });
  });
});

describe('a lookup that does not say around now', () => {
  it('is read to 15 minutes after its time, though that time is the now of the caller', async () => {
    const up = stripeUp();
    await expect(find({ attemptedFrom: when(0), attemptedUntil: when(0), askedAt: when(0) })).resolves.toBeNull();
    expect(up.stripe.windows).toEqual([around(0)]);
  });
});
