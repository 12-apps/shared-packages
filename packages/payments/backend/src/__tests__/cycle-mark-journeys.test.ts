import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { at, T0 } from './lost-charge-world';
import { type Fate, type How, markedHost } from './marked-host';

/**
 * TWO CALLS ON ONE CYCLE, AND A PLAN CHANGE (FUT-9789): every way they can
 * interleave, over the real collector, gateway and Stripe adapter. One debt is
 * paid once, whoever dies and whenever.
 */

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); at(0); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const HOWS: How[] = ['CARD', 'PIX'];

describe.each(HOWS)('a payment by %s whose process died', (how) => {
  it('stops a plan change for an hour, and is found by it after that', async () => {
    const host = markedHost();
    expect(await host.pay('dies', how)).toBe('parked');
    at(59);
    expect(await host.changePlan()).toBe('being-processed');
    at(61);
    expect(await host.changePlan()).toBe('charged');
    expect(host.row()).toMatchObject({ id: 'cycle-1', providerChargeId: 'pi_1' });
  });

  it('lets the plan change after an hour when the provider has nothing', async () => {
    const host = markedHost();
    await host.pay('dies-first', how);
    at(61);
    expect(await host.changePlan()).toBe('changed (free)');
    expect(await host.pay('charged', how)).toBe('charged');
    expect(host.taken()).toBe(1);
  });

  it('is paid once when the customer taps again, before the hour or after', async () => {
    for (const minutes of [1, 61, 300]) {
      at(0);
      const host = markedHost();
      await host.pay('dies', how);
      at(minutes);
      expect(await host.pay('charged', how)).toBe('charged');
      expect(host.taken()).toBe(1);
    }
  });

  it('CONTROL: without the mark, the plan change opens a second payment', async () => {
    const host = markedHost({ marks: false });
    await host.pay('dies', how);
    at(61);
    expect(await host.changePlan()).toBe('changed (free)');
    await host.pay('charged', how);
    expect(host.chargedKeys()).toEqual(['cycle-1', 'cycle-2']);
  });
});

describe('two calls at once', () => {
  it('reach the provider with one key, and charge once', async () => {
    const host = markedHost();
    await host.pay('slow');
    at(1);
    expect(await host.pay('charged')).toBe('charged');
    await host.answer();
    expect(host.taken()).toBe(1);
  });

  it('a call that is declined and alone lets the card be tried again at once', async () => {
    const host = markedHost();
    expect(await host.pay('declined')).toBe('declined');
    expect(await host.pay('charged')).toBe('charged');
    expect(host.chargedKeys()).toEqual(['cycle-2']);
  });

  it('the first is declined while the second runs: the mark stays', async () => {
    const host = markedHost();
    await host.pay('slow-decline');
    await host.pay('dies');
    await host.answer();
    expect(host.row().mark).not.toBeNull();
    expect(await host.changePlan()).toBe('being-processed');
    at(61);
    // The store holds the decline, and the other call took the money: a person decides.
    expect(await host.pay('charged')).toBe('unknown');
    expect(host.taken()).toBe(1);
  });

  it('the second is declined while the first runs: the mark stays', async () => {
    const host = markedHost();
    await host.pay('slow-decline');
    expect(await host.pay('declined')).toBe('declined, kept');
    expect(host.row().mark).not.toBeNull();
    expect(await host.changePlan()).toBe('being-processed');
  });

  it('both declined: the retry waits the hour, then is free', async () => {
    const host = markedHost();
    await host.pay('slow-decline');
    await host.pay('declined');
    await host.answer();
    at(61);
    expect(await host.pay('charged')).toBe('charged');
    expect(host.chargedKeys()).toEqual(['cycle-2']);
  });

  it('in the same millisecond still read as two', async () => {
    const host = markedHost();
    await host.pay('slow-decline');
    await host.pay('slow-decline');
    const { firstCallAt, lastCallAt } = host.row().mark!;
    expect([firstCallAt.getTime(), lastCallAt.getTime()]).toEqual([T0, T0 + 1]);
  });

  it('a row replaced in the meantime is not charged by a late call', async () => {
    const host = markedHost();
    await host.pay('dies-first');
    at(61);
    await host.changePlan();
    expect(host.row()).toMatchObject({ id: 'cycle-2', mark: null });
    expect(host.taken()).toBe(0);
  });
});

describe('another acquirer', () => {
  it('is refused while the first may still be charging', async () => {
    const host = markedHost();
    await host.pay('dies');
    host.switchAcquirer();
    at(59);
    expect(await host.pay('charged')).toBe('being-processed');
    at(61);
    expect(await host.pay('charged')).toBe('charged');
    expect(host.taken()).toBe(1);
  });

  it('is found by a plan change when the Pix died there, after the first failed', async () => {
    const host = markedHost();
    expect(await host.pay(['refused', 'dies'], 'PIX')).toBe('parked');
    expect(host.ledger.all().map((row) => [row.provider, row.outcome])).toEqual([['stripe', 'FAILED_OVER']]);
    at(61);
    expect(await host.changePlan()).toBe('charged');
    expect(host.row().providerChargeId).toBe('pb_cycle-1');
  });
});

describe('a provider that stays silent', () => {
  it('stops paying for as long as it lasts, and the plan change only for an hour', async () => {
    const host = markedHost();
    await host.pay('dies');
    host.lookupsDown(true);
    at(600);
    expect(await host.pay('charged')).toBe('unknown');
    expect(await host.changePlan()).toBe('changed (unknown)');
    expect(host.taken()).toBe(1);
  });

  it('counts the hour from the last call', async () => {
    const host = markedHost();
    await host.pay('dies');
    at(50);
    await host.pay('dies');
    at(109);
    expect(await host.changePlan()).toBe('being-processed');
    at(111);
    expect(await host.changePlan()).toBe('charged');
  });
});

/** The same numbers for a seed, always: a failing journey can be run again. */
function numbers(seed: number) {
  const held = { state: seed };
  return () => {
    held.state = (held.state + 0x6d2b79f5) | 0;
    const { state } = held;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const FATES: Fate[] = ['charged', 'declined', 'declined', 'lost', 'refused', 'vanished', 'dies', 'dies', 'dies-first', 'slow', 'slow-decline', 'slow-decline'];

async function journey(seed: number, marks: boolean) {
  const random = numbers(seed * 7919);
  const pick = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)]!;
  at(0);
  const played = markedHost({ marks });
  const how = pick(HOWS);
  const lines: string[] = [how];
  const clock = { minute: 0 };
  for (let step = 0; step < 9; step += 1) {
    clock.minute += pick([0, 0, 1, 20, 50, 61, 90, 400]);
    at(clock.minute);
    played.lookupsDown(random() < 0.25);
    const act = pick(['pay', 'pay', 'pay', 'change', 'change', 'answer', 'switch'] as const);
    if (act === 'pay') {
      const fate = [pick(FATES), pick(FATES)];
      lines.push(`${clock.minute} ${fate.join('+')}: ${await played.pay(fate, how)}`);
    } else if (act === 'change') lines.push(`${clock.minute} change: ${await played.changePlan()}`);
    else if (act === 'answer') await played.answer();
    else played.switchAcquirer();
  }
  return { host: played, trail: lines };
}

describe('random journeys', () => {
  it('never pay one debt twice, but for a plan changed after an hour with no answer', async () => {
    const twice: string[] = [];
    const found: number[] = [];
    for (let seed = 1; seed <= 1500; seed += 1) {
      const { host, trail } = await journey(seed, true);
      if (trail.some((one) => one.endsWith('change: charged'))) found.push(seed);
      if (host.acceptedUnknown()) continue;
      if (host.chargedKeys().length > 1 || (trail[0] === 'CARD' && host.taken() > 1)) twice.push(`${seed}: ${trail.join(' | ')}`);
    }
    expect(twice).toEqual([]);
    // The journeys do reach what they are for.
    expect(found.length).toBeGreaterThan(50);
  }, 120_000);

  it('CONTROL: without the mark they pay twice', async () => {
    const twice: number[] = [];
    for (let seed = 1; seed <= 300; seed += 1) {
      const { host } = await journey(seed, false);
      if (!host.acceptedUnknown() && host.chargedKeys().length > 1) twice.push(seed);
    }
    expect(twice.length).toBeGreaterThan(10);
  }, 120_000);
});
