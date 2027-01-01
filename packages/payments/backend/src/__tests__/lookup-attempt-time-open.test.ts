import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AmbiguousChargeError } from '../core/errors';
import { around, at, chargedAt, credentialsTake, lostWithNoCharge, othersFrom, tooManyAt } from './lost-charge-world';

/**
 * A stop still OPEN, and a charge made again since (FUT-9790). When the
 * database goes down during that second charge, neither its rows nor the answer
 * to the stop are written: the ledger shows the old stop alone, and Stripe has
 * the money. Null needs both read whole: the time of the stop, and around now.
 * The next charge and the ask share the rule.
 */

/** A stop at T0 with no charge, never asked about since. */
const openStop = () => lostWithNoCharge();

/** The same stop, on a store that sells this many a minute, seen an hour later. */
async function openStopAtRate(rate: number) {
  const busy = await openStop();
  othersFrom(busy, -15, 30 * rate, 60 / rate);
  at(65);
  return busy;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('an open stop, and a charge made again with no row', () => {
  it('is adopted by the next charge, and the second provider is not called', async () => {
    const w = await openStop();
    chargedAt(w, 60);
    at(65);
    expect(await w.charge()).toMatchObject({ provider: 'stripe', providerChargeId: 'pi_1' });
    expect(w.stripe.windows).toEqual([around(0), around(65)]);
    expect(w.atSecond).toEqual([]);
    expect(w.provenAbsent()).toEqual([]);
  });

  it('is the answer of the ask', async () => {
    const w = await openStop();
    chargedAt(w, 60);
    at(65);
    expect(await w.ask()).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'pi_1' } });
    expect(w.stripe.windows).toEqual([around(0), around(65)]);
    expect(w.provenAbsent()).toEqual([]);
  });

  it('is found by both though Stripe could not be read whole around the stop', async () => {
    const asked = await openStop();
    tooManyAt(asked, 0);
    const { id } = chargedAt(asked, 60);
    at(65);
    expect(await asked.ask()).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: id } });

    at(0);
    const charged = await openStop();
    tooManyAt(charged, 0);
    chargedAt(charged, 60);
    at(65);
    expect(await charged.charge()).toMatchObject({ provider: 'stripe', providerChargeId: id });
    expect(charged.atSecond).toEqual([]);
  });
});

describe('an open stop, and no charge found', () => {
  it.each([18, 24, 33])('is proven for both on a store that sells %s a minute', async (rate) => {
    const asked = await openStopAtRate(rate);
    expect(await asked.ask()).toEqual({ answer: 'NO_CHARGE' });
    expect(asked.provenAbsent()).toHaveLength(1);

    at(0);
    const charged = await openStopAtRate(rate);
    expect(await charged.charge()).toMatchObject({ provider: 'pagbank' });
    expect(charged.provenAbsent()).toHaveLength(1);
  });

  it('blocks both when Stripe could not be read whole around the stop', async () => {
    const w = await openStop();
    tooManyAt(w, 0);
    at(65);
    expect(await w.ask()).toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_FAILED' });
    await expect(w.charge()).rejects.toBeInstanceOf(AmbiguousChargeError);
    expect(w.provenAbsent()).toEqual([]);
    expect(w.atSecond).toEqual([]);
  });

  it('blocks both when Stripe could not be read whole around now', async () => {
    const w = await openStop();
    tooManyAt(w, 65);
    at(65);
    expect(await w.ask()).toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_FAILED' });
    await expect(w.charge()).rejects.toBeInstanceOf(AmbiguousChargeError);
    expect(w.provenAbsent()).toEqual([]);
    expect(w.atSecond).toEqual([]);
  });
});

describe('an open stop on a store that is quiet then and sells 36 a minute now', () => {
  it('blocks both though a second passes before Stripe is asked', async () => {
    const w = await openStop();
    chargedAt(w, 20);
    othersFrom(w, 48, 36 * 17, 60 / 36);
    at(65);
    credentialsTake(w, 1);
    expect(await w.ask()).toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_FAILED' });
    await expect(w.charge()).rejects.toBeInstanceOf(AmbiguousChargeError);
    expect(w.atSecond).toEqual([]);
  });
});

describe('a quiet open stop, a lost charge with no row, and a busy last minute', () => {
  /** The charge was made again in minute 20; 1100 of other buyers came in the minute before 65. */
  async function busyLastMinute() {
    const lost = await openStop();
    chargedAt(lost, 20);
    othersFrom(lost, 64, 1100, 0.05);
    at(65);
    return lost;
  }

  it('stops the ask and the next charge, and nobody is charged twice', async () => {
    const w = await busyLastMinute();
    expect(await w.ask()).toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_FAILED' });
    await expect(w.charge()).rejects.toBeInstanceOf(AmbiguousChargeError);
    expect(w.provenAbsent()).toEqual([]);
    expect(w.atSecond).toEqual([]);
  });

  it('with no charge lost, lets the key go on once the minute is past', async () => {
    const w = await openStop();
    othersFrom(w, 64, 1100, 0.05);
    at(65);
    await expect(w.charge()).rejects.toBeInstanceOf(AmbiguousChargeError);
    at(81);
    expect(await w.charge()).toMatchObject({ provider: 'pagbank' });
    expect(w.provenAbsent()).toHaveLength(1);
  });
});
