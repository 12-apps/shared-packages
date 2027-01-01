import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AmbiguousChargeError } from '../core/errors';
import { around, at, KEY, lostWithNoCharge, stoppedRow, T0_SECONDS, world } from './lost-charge-world';

/**
 * A key whose every stop was ANSWERED is charged again (FUT-9790). The walk
 * looks before it sends money around now, for a charge made since the answer
 * and lost before its row was written, and around the last stop: one lookup
 * while the two windows meet, two once they are apart. Never a longer span: it
 * grows until no lookup can read it.
 */

const DAYS_3 = 3 * 24 * 60;

type World = Awaited<ReturnType<typeof lostWithNoCharge>>;

/** This many charges of other buyers, from this minute on. */
function othersFrom(w: World, minutes: number, count: number, secondsApart: number): void {
  for (let n = 0; n < count; n += 1) w.stripe.add(`other-${n}`, T0_SECONDS + minutes * 60 + n * secondsApart, `other-${n}`);
}

/** More charges of other buyers than one lookup reads, all in this minute. */
const tooManyAt = (w: World, minutes: number) => othersFrom(w, minutes, 501, 0);

/** This key's charge, made at Stripe in this minute, with no row here. */
const chargedAt = (w: World, minutes: number) => w.stripe.add(KEY, T0_SECONDS + minutes * 60, 'the-charge');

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
    expect(w.stripe.windows).toEqual([around(DAYS_3 + 60), around(DAYS_3)]);
    expect(w.provenAbsent()).toHaveLength(before + 1);
  });

  it('with 600 charges of others between them, charges the key, as the ask allowed', async () => {
    const w = await answeredTwice(world('STRIPE'));
    othersFrom(w, 60, 600, 60);
    at(DAYS_3 + 120);
    expect(await w.ask()).toEqual({ answer: 'NO_CHARGE' });
    const charged = await w.charge({ provider: 'stripe' });
    expect(charged).toMatchObject({ provider: 'stripe', snapshot: { status: 'PAID' } });
    expect(await w.ask()).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: charged.providerChargeId } });
  });
});

describe('an answered stop, charged again soon', () => {
  it.each([
    ['30 minutes after the stop, in one lookup', 30, [{ gte: around(0).gte, lte: around(30).lte }]],
    ['31 minutes after the stop, in two', 31, [around(31), around(0)]],
  ])('is looked for %s', async (_when, minutes, windows) => {
    const lost = await lostWithNoCharge();
    at(10);
    expect(await lost.ask()).toEqual({ answer: 'NO_CHARGE' });
    at(minutes);
    expect(await lost.charge()).toMatchObject({ provider: 'pagbank' });
    expect(lost.stripe.windows.slice(1)).toEqual(windows);
    expect(lost.provenAbsent()).toHaveLength(2);
  });
});

describe('an answered stop, and a charge Stripe has', () => {
  it('made again since the answer, with no row of its own, is adopted 5 minutes later', async () => {
    const w = await answeredStop();
    chargedAt(w, 60);
    at(65);
    expect(await w.charge()).toMatchObject({ provider: 'stripe', providerChargeId: 'pi_1' });
    expect(w.stripe.windows.slice(1)).toEqual([around(65)]);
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
  it.each([['around now', 180], ['around the stop', 0]])(
    'stops when Stripe could not be read whole %s, and nobody is charged',
    async (_where, busy) => {
      const lost = await answeredStop();
      tooManyAt(lost, busy);
      at(180);
      await expect(lost.charge()).rejects.toBeInstanceOf(AmbiguousChargeError);
      expect(lost.provenAbsent()).toHaveLength(1);
      expect(lost.stripe.intents).toHaveLength(501);
      expect(lost.atSecond).toEqual([]);
    },
  );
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
    expect(w.stripe.windows).toEqual([around(180)]);
  });
});
