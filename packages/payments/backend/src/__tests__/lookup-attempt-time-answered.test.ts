import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { around, aroundNow, at, chargedAt, credentialsTake, KEY, lostWithNoCharge, othersFrom, stoppedRow, tooManyAt, world } from './lost-charge-world';

/**
 * A key whose every stop was ANSWERED is charged again (FUT-9790). The walk
 * looks before it sends money around now, for a charge made since the answer
 * and lost before its row was written: that is the proof. Around the last stop
 * it looks too, and a charge found there is adopted, but what it cannot read
 * there blocks nothing. Never a longer span: it grows until no lookup can read
 * it.
 */

const DAYS_3 = 3 * 24 * 60;

/** One stop at T0, asked about and proven to have charged nothing. */
async function answeredStop(w = world()) {
  await lostWithNoCharge(w);
  at(30);
  expect(await w.ask()).toEqual({ answer: 'NO_CHARGE' });
  return w;
}

/** A second stop three days after the first, answered too. */
async function answeredTwice(w = world()) {
  await answeredStop(w);
  at(DAYS_3);
  await w.ledger.record(stoppedRow({ attemptNo: 3 }));
  at(DAYS_3 + 20);
  expect(await w.ask()).toEqual({ answer: 'NO_CHARGE' });
  w.stripe.windows.length = 0;
  return w;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('two answered stops, days apart', () => {
  it('asks Stripe about now and about the last stop, and records one proof', async () => {
    const w = await answeredTwice();
    const before = w.provenAbsent().length;
    at(DAYS_3 + 60);
    expect(await w.charge()).toMatchObject({ provider: 'pagbank' });
    expect(w.stripe.windows).toEqual([aroundNow(DAYS_3 + 60), around(DAYS_3)]);
    expect(w.provenAbsent()).toHaveLength(before + 1);
  });

  it('with 1200 charges of others between them, charges the key, as the ask allowed', async () => {
    const w = await answeredTwice(world('STRIPE'));
    othersFrom(w, 60, 1200, 30);
    at(DAYS_3 + 120);
    expect(await w.ask()).toEqual({ answer: 'NO_CHARGE' });
    const charged = await w.charge({ provider: 'stripe' });
    expect(charged).toMatchObject({ provider: 'stripe', snapshot: { status: 'PAID' } });
    expect(await w.ask()).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: charged.providerChargeId } });
  });
});

describe('an answered stop, charged again soon', () => {
  it.each([5, 30, 31])('is looked for around now and around itself %s minutes after the answer', async (minutes) => {
    const lost = await answeredStop();
    at(30 + minutes);
    expect(await lost.charge()).toMatchObject({ provider: 'pagbank' });
    expect(lost.stripe.windows.slice(2)).toEqual([aroundNow(30 + minutes), around(0)]);
    expect(lost.provenAbsent()).toHaveLength(2);
  });

  it.each([20, 29, 60])('is charged on a store that sells 33 a minute, %s minutes after the stop', async (minutes) => {
    const lost = await lostWithNoCharge(world('STRIPE'));
    at(2);
    expect(await lost.ask()).toEqual({ answer: 'NO_CHARGE' });
    at(minutes);
    othersFrom(lost, -15, 33 * (15 + minutes), 60 / 33);
    expect(await lost.charge({ provider: 'stripe' })).toMatchObject({ provider: 'stripe', snapshot: { status: 'PAID' } });
  });
});

describe('an answered stop on a store that sells 33 a minute, and credentials that take 20 s to read', () => {
  it('is charged, though what came in those 20 s fills the last page', async () => {
    const w = await answeredStop(world('STRIPE'));
    at(50);
    othersFrom(w, 34, 33 * 16 + 11, 60 / 33);
    credentialsTake(w, 20);
    expect(await w.charge({ provider: 'stripe' })).toMatchObject({ provider: 'stripe', snapshot: { status: 'PAID' } });
  });
});

describe('an answered stop, and a charge Stripe has', () => {
  it('made again since the answer, with no row of its own, is adopted 5 minutes later', async () => {
    const w = await answeredStop();
    chargedAt(w, 60);
    at(65);
    expect(await w.charge()).toMatchObject({ provider: 'stripe', providerChargeId: 'pi_1' });
    expect(w.stripe.windows.slice(2)).toEqual([aroundNow(65)]);
    expect(w.atSecond).toEqual([]);
  });

  it('by the stop itself, listed only after the answer, is adopted hours later', async () => {
    const w = await answeredStop();
    chargedAt(w, 0);
    at(180);
    expect(await w.charge()).toMatchObject({ provider: 'stripe', providerChargeId: 'pi_1' });
    expect(w.atSecond).toEqual([]);
  });

  it.each([
    ['around now', 180, 0],
    ['around the stop', 0, 180],
  ])('is adopted though Stripe could not be read whole %s', async (_where, busy, made) => {
    const lost = await answeredStop();
    const { id } = chargedAt(lost, made);
    tooManyAt(lost, busy);
    at(180);
    expect(await lost.charge()).toMatchObject({ provider: 'stripe', providerChargeId: id });
    expect(lost.atSecond).toEqual([]);
  });
});

describe('an answered stop, and no charge found', () => {
  it('stops when Stripe could not be read whole around now, and nobody is charged', async () => {
    const w = await answeredStop();
    tooManyAt(w, 180);
    at(180);
    await expect(w.charge()).rejects.toMatchObject({ cause: { message: expect.stringMatching(/undetermined, not absent/) } });
    expect(w.provenAbsent()).toHaveLength(1);
    expect(w.stripe.intents).toHaveLength(1001);
    expect(w.atSecond).toEqual([]);
  });

  it('stops on a store that sells 36 a minute, and a charge lost since is not made again', async () => {
    const w = await answeredStop();
    chargedAt(w, 30);
    othersFrom(w, -15, 36 * 65, 60 / 36);
    at(50);
    await expect(w.charge()).rejects.toMatchObject({ cause: { message: expect.stringMatching(/undetermined, not absent/) } });
    expect(w.stripe.intents.filter((one) => one.metadata.reference === KEY)).toHaveLength(1);
    expect(w.atSecond).toEqual([]);
  });

  it.each([1, 20])('stops there too when reading the credentials takes %s s', async (seconds) => {
    const lost = await answeredStop();
    chargedAt(lost, 30);
    othersFrom(lost, -15, 36 * 65, 60 / 36);
    at(50);
    credentialsTake(lost, seconds);
    await expect(lost.charge()).rejects.toMatchObject({ cause: { message: expect.stringMatching(/undetermined, not absent/) } });
    expect(lost.stripe.intents.filter((one) => one.metadata.reference === KEY)).toHaveLength(1);
    expect(lost.atSecond).toEqual([]);
  });

  it('goes on when Stripe could not be read whole around the stop alone', async () => {
    const w = await answeredStop();
    tooManyAt(w, 0);
    at(180);
    expect(await w.charge()).toMatchObject({ provider: 'pagbank' });
    expect(w.provenAbsent()).toHaveLength(2);
  });
});

describe('a key with stops at two providers', () => {
  it('asks Stripe about the time of its own stop alone', async () => {
    const w = world();
    w.stripe.recover();
    await w.ledger.record(stoppedRow({ provider: 'pagbank', attemptNo: 1 }));
    at(180);
    await w.ledger.record(stoppedRow());
    chargedAt(w, 180);
    at(300);
    expect(await w.charge()).toMatchObject({ provider: 'stripe', providerChargeId: 'pi_1' });
    expect(w.stripe.windows).toEqual([aroundNow(300), around(180)]);
  });
});
