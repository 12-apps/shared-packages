import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AmbiguousChargeError } from '../core/errors';
import { at, credentialsTake, KEY, lostWithNoCharge, othersFrom, T0_SECONDS, world } from './lost-charge-world';

/**
 * A lookup runs on ONE reading of the clock, taken when it begins (FUT-9819).
 * The time the create took, the time the pages take, and a clock that steps
 * back must not make it prove an absence it has not read: an absence sends the
 * order to the second provider, and the buyer pays twice.
 */

type World = ReturnType<typeof world>;

/** This key's charge at Stripe, this many seconds after T0. The same key again gets it back. */
const keyChargedAt = (w: World, seconds: number) => w.stripe.add(KEY, T0_SECONDS + seconds, KEY);

/** Every charge the buyer pays for this order, at both providers. */
const liveCharges = (w: World) =>
  w.stripe.intents.filter((one) => one.metadata.reference === KEY).length + w.atSecond.length;

/** Charged 20 minutes ago with no row here; charged again now, and Stripe gives the same intent back. */
function chargedTwentyMinutesAgo(others: number, createTakesSeconds: number) {
  const made = world();
  made.stripe.state.listDown = false;
  made.stripe.state.answerTakesMinutes = createTakesSeconds / 60;
  keyChargedAt(made, -20 * 60);
  othersFrom(made, -12, others, 1);
  return made;
}

/** A create whose answer is lost after this long, its charge stamped this many minutes after it began. */
function createLost(takesMinutes: number, stampedMinutesLater: number) {
  const made = world();
  Object.assign(made.stripe.state, { listDown: false, answerTakesMinutes: takesMinutes, stampedMinutesLater });
  return made;
}

/** The answer to a create is still lost; Stripe's list works. */
async function openStop() {
  const made = await lostWithNoCharge();
  made.stripe.state.loseAnswers = true;
  at(45);
  return made;
}

/** Charged again 895 s ago, and 502 charges of others after it: 5 pages end just short of it. */
async function behindFivePages(pageTakesSeconds: number) {
  const made = await openStop();
  othersFrom(made, 0, 990, 0);
  keyChargedAt(made, 45 * 60 - 895);
  othersFrom(made, 45 - 892 / 60, 3, 0);
  othersFrom(made, 45 - 14, 499, 1);
  made.stripe.state.pageTakesSeconds = pageTakesSeconds;
  return made;
}

/** Charged again 903 s ago: inside 15 minutes of the clock once it has stepped back. */
async function clockStepsBack(seconds: number) {
  const made = await openStop();
  const { id } = keyChargedAt(made, 45 * 60 - 903);
  credentialsTake(made, -seconds);
  return { w: made, id };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the lookup after a create that lost its answer', () => {
  it.each([
    [501, 2],
    [550, 2],
    [600, 2],
    [550, 0],
    [601, 2],
  ])('with %i charges of others and a create of %i s, does not prove an absence', async (others, seconds) => {
    const w = chargedTwentyMinutesAgo(others, seconds);
    const outcome = await w.charge().catch((error: unknown) => error);
    expect({ live: liveCharges(w), second: w.atSecond }).toEqual({ live: 1, second: [] });
    expect(outcome).toBeInstanceOf(AmbiguousChargeError);
  });

  it.each([
    ['hung 20 minutes, its charge stamped at its start', 20, 0],
    ['hung 20 minutes, its charge stamped at minute 16', 20, 16],
    ['hung 20 minutes, its charge stamped at its end', 20, 20],
    ['took 2 s, our clock 16 minutes behind the one of Stripe', 2 / 60, 16],
  ])('adopts the charge of a create that %s', async (_what, takesMinutes, stampedMinutesLater) => {
    const w = createLost(takesMinutes, stampedMinutesLater);
    const outcome = await w.charge().catch((error: unknown) => error);
    expect({ live: liveCharges(w), second: w.atSecond }).toEqual({ live: 1, second: [] });
    expect(outcome).toMatchObject({ provider: 'stripe', providerChargeId: 'pi_1' });
  });
});

describe('an open stop 3 minutes old, on a store that sells 33 a minute', () => {
  it('is proven absent, though a page takes 2 s', async () => {
    const shop = await lostWithNoCharge();
    Object.assign(shop.stripe.state, { pageTakesSeconds: 2, listsOnlyPast: true });
    othersFrom(shop, -15, 23 * 33, 60 / 33);
    at(3);
    expect(await shop.ask()).toEqual({ answer: 'NO_CHARGE' });
    expect(shop.provenAbsent()).toHaveLength(1);
  });
});

describe('an open stop 45 minutes old, and a charge made again with no row', () => {
  it.each([0, 2])('is not charged at the second provider when a page takes %i s', async (seconds) => {
    const w = await behindFivePages(seconds);
    const outcome = await w.charge().catch((error: unknown) => error);
    expect({ live: liveCharges(w), second: w.atSecond }).toEqual({ live: 1, second: [] });
    expect(outcome).toBeInstanceOf(AmbiguousChargeError);
  });

  it.each([0, 2])('is not answered NO_CHARGE when a page takes %i s', async (seconds) => {
    const w = await behindFivePages(seconds);
    expect(await w.ask()).toMatchObject({ answer: 'CANNOT_SAY' });
    expect(w.provenAbsent()).toEqual([]);
  });

  it.each([5, 30])('is adopted when the clock steps back %i s', async (seconds) => {
    const { w, id } = await clockStepsBack(seconds);
    const outcome = await w.charge().catch((error: unknown) => error);
    expect({ live: liveCharges(w), second: w.atSecond }).toEqual({ live: 1, second: [] });
    expect(outcome).toMatchObject({ provider: 'stripe', providerChargeId: id });
  });

  it('is adopted though 15 minutes went by since it while the credentials were read', async () => {
    const shop = await openStop();
    const { id } = keyChargedAt(shop, 45 * 60 - 890);
    credentialsTake(shop, 30);
    expect(await shop.charge()).toMatchObject({ provider: 'stripe', providerChargeId: id });
    expect(shop.atSecond).toEqual([]);
  });

  it.each([5, 30])('is the answer of the ask when the clock steps back %i s', async (seconds) => {
    const { w, id } = await clockStepsBack(seconds);
    expect(await w.ask()).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: id } });
    expect(w.provenAbsent()).toEqual([]);
  });
});
