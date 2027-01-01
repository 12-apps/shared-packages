import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ChargeLookup } from '../core/settlement-hints';
import { PT_BR_STRIPE_COPY } from '../providers/pt-BR';
import { stripeProvider } from '../providers/stripe';
import { around, at, chargedAt, CREDS, KEY, T0, tooManyAt } from './lost-charge-world';
import { fakeStripe } from './stripe-http-fake';

/**
 * Stripe is asked about the time of the attempts, and about one more moment
 * (FUT-9790). A charge at either is the answer. With none, the first must have
 * been read whole, and so must the second when it is `required`; when it is
 * not, it can only add a charge. Here the attempts are at T0 and the moment 3
 * hours on.
 */

const LATER = 180;
const minute = (minutes: number) => new Date(T0 + minutes * 60_000);
const TRIED = { attemptedFrom: minute(0), attemptedUntil: minute(0) };
const also = (required: boolean, when = minute(LATER)) => ({ alsoAround: { at: when, required } });
const BOTH = { ...TRIED, ...also(false) };
const BOTH_REQUIRED = { ...TRIED, ...also(true) };

const find = (lookup: ChargeLookup) => stripeProvider(PT_BR_STRIPE_COPY).findChargeByReference!(KEY, CREDS, lookup);

/** Stripe answering, as the helpers of the shared world take it. */
function stripeUp() {
  const stripe = fakeStripe();
  stripe.recover();
  return { stripe };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(LATER);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a charge around the other moment', () => {
  it('is found when the time of the attempts was read and had none', async () => {
    const up = stripeUp();
    const { id } = chargedAt(up, LATER);
    await expect(find(BOTH)).resolves.toMatchObject({ providerChargeId: id, status: 'PAID' });
    expect(up.stripe.windows).toEqual([around(0), around(LATER)]);
  });

  it('is found when the time of the attempts could not be read whole', async () => {
    const up = stripeUp();
    tooManyAt(up, 0);
    const { id } = chargedAt(up, LATER);
    await expect(find(BOTH)).resolves.toMatchObject({ providerChargeId: id });
  });

  it('is found when the time of the attempts is not known', async () => {
    const up = stripeUp();
    const { id } = chargedAt(up, LATER);
    await expect(find(also(true))).resolves.toMatchObject({ providerChargeId: id });
  });

  it('is not looked for when the attempts left one', async () => {
    const up = stripeUp();
    const { id } = chargedAt(up, 0);
    chargedAt(up, LATER);
    await expect(find(BOTH)).resolves.toMatchObject({ providerChargeId: id });
    expect(up.stripe.windows).toEqual([around(0)]);
  });
});

describe('no charge at either', () => {
  it('is null though the other moment, not required, could not be read whole', async () => {
    const up = stripeUp();
    tooManyAt(up, LATER);
    await expect(find(BOTH)).resolves.toBeNull();
  });

  it('throws when the other moment is required and could not be read whole', async () => {
    const up = stripeUp();
    tooManyAt(up, LATER);
    await expect(find(BOTH_REQUIRED)).rejects.toThrow(/undetermined, not absent/);
  });

  it('is null when the other moment is required and was read whole', async () => {
    const up = stripeUp();
    await expect(find(BOTH_REQUIRED)).resolves.toBeNull();
    expect(up.stripe.windows).toEqual([around(0), around(LATER)]);
  });

  it('throws when the other moment is required and is no date', async () => {
    stripeUp();
    await expect(find({ ...TRIED, ...also(true, new Date('x')) })).rejects.toThrow(/when it was tried is not known/);
  });

  it.each([
    ['is missing', {}],
    ['is no date and not required', also(false, new Date('x'))],
  ])('is null when the other moment %s, after one look', async (_what, other) => {
    const up = stripeUp();
    await expect(find({ ...TRIED, ...other })).resolves.toBeNull();
    expect(up.stripe.windows).toEqual([around(0)]);
  });

  it('throws the error of the attempts when their time could not be read, not the one of the other moment', async () => {
    const up = stripeUp();
    tooManyAt(up, LATER);
    await expect(find(also(true))).rejects.toThrow(/when it was tried is not known/);
  });

  it('throws when the time of the attempts could not be read whole and the other moment is empty', async () => {
    const up = stripeUp();
    tooManyAt(up, 0);
    await expect(find(BOTH)).rejects.toThrow(/undetermined, not absent/);
  });
});

describe('a charge at the attempts', () => {
  it('is the answer though the other moment is required and could not be read whole', async () => {
    const up = stripeUp();
    const { id } = chargedAt(up, 0);
    tooManyAt(up, LATER);
    await expect(find(BOTH_REQUIRED)).resolves.toMatchObject({ providerChargeId: id });
  });
});

describe('a canceled charge, which took no money', () => {
  it('at the attempts does not hide the charge around the other moment', async () => {
    const up = stripeUp();
    chargedAt(up, 0).status = 'canceled';
    const { id } = chargedAt(up, LATER);
    await expect(find(BOTH)).resolves.toMatchObject({ providerChargeId: id, status: 'PAID' });
  });

  it('at the attempts alone is still the answer', async () => {
    const up = stripeUp();
    chargedAt(up, 0).status = 'canceled';
    await expect(find(BOTH)).resolves.toMatchObject({ status: 'CANCELED' });
  });

  it('around the other moment proves nothing about attempts that could not be read', async () => {
    const up = stripeUp();
    tooManyAt(up, 0);
    chargedAt(up, LATER).status = 'canceled';
    await expect(find(BOTH)).rejects.toThrow(/undetermined, not absent/);
  });
});
