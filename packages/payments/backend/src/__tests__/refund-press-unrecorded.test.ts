import { describe, expect, it } from 'vitest';
import { REFUND_CLAIM_TTL_MS } from '../core/refund-retry';
import { keyOf, runOne, SEC, WHOLE, world, type StoreKind } from './refund-first-world';

/**
 * FUT-8801: a refund the provider paid and nobody recorded, then "Tentar estornar de novo". A pedido of 7100
 * owes 3000 back. Providers differ in one declared thing: whether they report the charge's refunded total.
 */
const OWED = 3_000;
const KEY = keyOf('order', OWED);
const PRESSED = { ...KEY, boundTo: 'the press' };
const STORES: readonly StoreKind[] = ['memory', 'prisma'];
const TOTALS = [
  ['reports the refunded total', true],
  ['reports no refunded total', false],
] as const;
const WORLDS = STORES.flatMap((kind) => TOTALS.map(([name, readBack]) => [kind, name, readBack] as const));

/** The provider pays, and the process that asked it dies before it hears so. */
async function diesOnTheWire(dying: ReturnType<typeof world>): Promise<void> {
  await dying.onTheWire(runOne(KEY));
}

describe.each(WORLDS)('paid, never recorded (%s store, a provider that %s)', (kind, _name, readBack) => {
  /** The money goes back and what came of it is lost. */
  const LOSSES = {
    'the host cannot record it': async (w: ReturnType<typeof world>) => {
      w.hostDown.times = 1;
      await expect(runOne(KEY)(w.live)).rejects.toThrow('the host could not write');
    },
    'the row cannot be written after the send': async (w: ReturnType<typeof world>) => {
      w.storeDown.times = 1;
      await expect(runOne(KEY)(w.live)).rejects.toThrow('the database went away');
    },
    'the answer is lost and the row cannot be written': async (w: ReturnType<typeof world>) => {
      w.script(KEY, 'LOST');
      w.storeDown.times = 1;
      await expect(runOne(KEY)(w.live)).rejects.toThrow('the database went away');
    },
    'the process dies on the wire': diesOnTheWire,
  } as const;
  const PRESSES = [
    ['one press', KEY, 1],
    ['two presses', KEY, 2],
    ['one press under a new claim', PRESSED, 1],
    ['two presses under a new claim', PRESSED, 2],
  ] as const;
  const CASES = (Object.keys(LOSSES) as (keyof typeof LOSSES)[]).flatMap((loss) => PRESSES.map(([presses, key, times]) => [loss, presses, key, times] as const));

  it.each(CASES)('%s, %s: 3000 back, never 6000', async (loss, _presses, key, times) => {
    // Swept first, a provider with a total told the host the money is back: a claim taken after that is a new debt.
    for (const swept of key === PRESSED && readBack ? [0] : [0, 40]) {
      const w = world(kind, { readBack });
      await w.reserve(KEY);
      await LOSSES[loss](w);
      expect(w.landed).toEqual([OWED]);
      w.later(REFUND_CLAIM_TTL_MS + SEC);
      await w.sweepFor(swept);
      for (let press = 0; press < times; press += 1) {
        await w.live.press(key);
        w.later(REFUND_CLAIM_TTL_MS + SEC);
      }
      await w.sweepFor(60);
      expect([swept, w.sent, w.landed]).toEqual([swept, [OWED], [OWED]]);
    }
  });

  it('a press on the dead claim answers at once: read back and recorded, or left to a person', async () => {
    const sim = world(kind, { readBack });
    await sim.reserve(KEY);
    await diesOnTheWire(sim);
    sim.later(REFUND_CLAIM_TTL_MS + SEC);
    const before = sim.calls.length;
    const view = await sim.live.press(KEY);
    expect(sim.calls.slice(before)).toEqual(['read']);
    if (readBack) {
      expect(view).toBeNull();
      expect(sim.told).toEqual([{ subject: 'order', adopted: true, settled: false }]);
      return;
    }
    expect(view).toMatchObject({ exhausted: true, refusal: 'UNKNOWN', inFlight: false });
    expect(sim.told).toEqual([]);
    expect(await sim.live.settleByHand(KEY)).toBe(true);
  });

  it('while the claim is held, a press sends nothing and reads nothing', async () => {
    const sim = world(kind, { readBack });
    await sim.reserve(KEY);
    await diesOnTheWire(sim);
    const before = sim.calls.length;
    expect(await sim.live.press(KEY)).toMatchObject({ inFlight: true });
    expect(sim.calls.length).toBe(before);
  });

  it('due and held by nobody: the press answers the series and leaves the attempt to the sweep', async () => {
    const sim = world(kind, { readBack });
    sim.script(KEY, 'NOT_YET');
    await sim.reserve(KEY);
    await runOne(KEY)(sim.live);
    sim.later(REFUND_CLAIM_TTL_MS * 60);
    const before = sim.calls.length;
    expect(await sim.live.press(KEY)).toMatchObject({ attempt: 1, exhausted: false, inFlight: false });
    expect(sim.calls.length).toBe(before);
  });

  it('claimed and never sent: the press reads, then sends, once', async () => {
    const sim = world(kind, { readBack });
    await sim.reserve(KEY);
    const died = sim.start(runOne(KEY));
    while ((await sim.stored(KEY))?.claimedAt === null) await died.step();
    expect(sim.sent).toEqual([]);
    sim.later(REFUND_CLAIM_TTL_MS + SEC);
    const before = sim.calls.length;
    await sim.live.press(KEY);
    await sim.live.press(KEY);
    expect(sim.calls.slice(before)).toEqual(['read', 'send']);
    expect(sim.landed).toEqual([OWED]);
  });

  it.each([['the same claim', KEY], ['a new claim', PRESSED]] as const)('settled by hand, undone, then pressed under %s: nothing is sent beside the money already back', async (_claim, key) => {
    const w = world(kind, { readBack });
    w.script(KEY, 'LOST');
    await w.reserve(KEY);
    await runOne(KEY)(w.live);
    await w.live.settleByHand(KEY);
    await w.live.reopenByHand(KEY);
    await w.live.press(key);
    await w.sweepFor(60);
    expect(w.landed).toEqual([OWED]);
  });

  it('a press while the charge cannot be read sends nothing', async () => {
    const sim = world(kind, { readBack });
    await sim.reserve(KEY);
    await diesOnTheWire(sim);
    sim.later(REFUND_CLAIM_TTL_MS + SEC);
    sim.outage.reads = 1;
    expect(await sim.live.press(KEY)).toMatchObject({ inFlight: false, refusal: 'UNKNOWN' });
    expect(sim.sent).toEqual([OWED]);
  });
});

describe.each(STORES)('the whole charge, paid and never recorded (%s store)', (kind) => {
  it.each(TOTALS)('a provider that %s: the press reads it back and sends nothing', async (_name, readBack) => {
    const w = world(kind, { readBack });
    await w.onTheWire((retrier) => retrier.firstAttempt(WHOLE));
    w.later(REFUND_CLAIM_TTL_MS + SEC);
    expect(await w.live.press(WHOLE)).toBeNull();
    expect(w.sent).toHaveLength(1);
    expect(w.told).toEqual([{ subject: 'order', adopted: true, settled: false }]);
  });
});

/** A "no" to a later ask says nothing of an earlier one with no answer: it may still land. */
describe.each(STORES)('a refusal after an ask with no answer (%s store, a provider that reports the total)', (kind) => {
  it('the first ask never landed: a press under a new claim sends once more', async () => {
    const sim = world(kind);
    sim.script(KEY, 'DOWN', 'REFUSED');
    await sim.reserve(KEY);
    await runOne(KEY)(sim.live);
    await sim.sweepFor(2);
    await sim.live.press(PRESSED);
    await sim.live.press(PRESSED);
    expect(sim.sent).toEqual([OWED, OWED, OWED]);
    expect(sim.landed).toEqual([OWED]);
  });

  it('the first ask lands late, then a press under the claim the host kept: 3000 back, never 6000', async () => {
    const sim = world(kind);
    sim.script(KEY, 'DOWN', 'REFUSED');
    await sim.reserve(KEY);
    await runOne(KEY)(sim.live);
    await sim.sweepFor(2);
    expect(sim.sent).toEqual([OWED, OWED]);
    sim.landed.push(OWED);
    await sim.live.press(KEY);
    await sim.sweepFor(60);
    expect(sim.landed).toEqual([OWED]);
  });
});
