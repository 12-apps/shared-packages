import { describe, expect, it } from 'vitest';
import type { RefundRetrier } from '../core/refund-series';
import type { RefundSeriesKey } from '../core/refund-series-store';
import { REFUND_CLAIM_TTL_MS } from '../core/refund-retry';
import { CAPTURE, PART, runOne, SEC, WHOLE, world, type StoreKind } from './refund-first-world';

/** FUT-8466: money is back and two callers find that the host does not know. One takes the row and tells it; the other tells nothing. */
type World = ReturnType<typeof world>;
type Act = (retrier: RefundRetrier, key: RefundSeriesKey) => Promise<unknown>;

const press: Act = (retrier, key) => retrier.press(key);
const sweep: Act = (retrier) => retrier.runDue();
const one: Act = (retrier, key) => runOne(key)(retrier);
const PAIRS: [string, Act, Act][] = [
  ['a press, then a press', press, press],
  ['a press, then the sweep', press, sweep],
  ['the sweep, then a press', sweep, press],
  ['a press, then runOne', press, one],
  ['runOne, then a press', one, press],
];

/** Attempt 1 is paid; the host recorded nothing, or lost what it had recorded. */
const ROWS: [string, RefundSeriesKey, (sim: World) => Promise<void>][] = [
  ['waiting for the host', WHOLE, async () => undefined],
  ['due', WHOLE, async (sim) => sim.later(REFUND_CLAIM_TTL_MS + SEC)],
  [
    'closed, and owed again',
    WHOLE,
    async (sim) => {
      sim.owed.now = false;
      await sim.sweepFor(3);
      sim.owed.now = true;
    },
  ],
  ['of a part, closed', PART, async () => undefined],
];
const CASES = (['memory', 'prisma'] as const).flatMap((kind) => ROWS.map(([name, key, reach]) => [kind, name, key, reach] as const));

async function paid(kind: StoreKind, key: RefundSeriesKey, reach: (sim: World) => Promise<void>): Promise<World> {
  const fresh = world(kind, { recording: true });
  await fresh.live.firstAttempt(key);
  await reach(fresh);
  return fresh;
}
/** A process whose press took the row and has not told the host yet. */
async function telling(at: World, key: RefundSeriesKey) {
  const taking = at.start((retrier) => retrier.press(key));
  const before = (await at.stored(key))!.version;
  while ((await at.stored(key))!.version === before) if (!(await taking.step())) throw new Error('it ended and never took the row');
  return taking;
}
const cents = (key: RefundSeriesKey) => key.amountCents ?? CAPTURE;

describe.each(CASES)('money back, the host not told (%s store), the row %s', (kind, _name, key, reach) => {
  it.each(PAIRS)('%s, at every interleaving: told once, nothing sent', async (_pair, first, second) => {
    for (let stop = 0; ; stop += 1) {
      const both = await paid(kind, key, reach);
      const running = both.start((retrier) => first(retrier, key));
      const more = await running.step(stop);
      await second(both.live, key);
      await running.finish();
      await both.live.press(key);
      expect([stop, both.toldCents, both.sent]).toEqual([stop, [cents(key)], [cents(key)]]);
      expect(await both.stored(key)).toMatchObject({ settledHow: 'REFUNDED', nextAt: null, claimedAt: null });
      if (!more) break;
    }
  });

  it('two presses in the same instant: told once, nothing sent', async () => {
    const sim = await paid(kind, key, reach);
    expect(await Promise.all([sim.live.press(key), sim.live.press(key)])).toEqual([null, null]);
    expect([sim.toldCents, sim.sent]).toEqual([[cents(key)], [cents(key)]]);
  });

  it('the host throws at a press: the next press tells it at once', async () => {
    const sim = await paid(kind, key, reach);
    sim.hostDown.times = 1;
    await expect(sim.live.press(key)).rejects.toThrow('the host could not write');
    await sim.live.press(key);
    expect([sim.toldCents, sim.sent]).toEqual([[cents(key)], [cents(key)]]);
  });

  it('the host throws and the row cannot be written either: the host error is what the press rejects with, and it is told later', async () => {
    const sim = await paid(kind, key, reach);
    const over = { ...sim.store, saveIf: async (...args: Parameters<typeof sim.store.saveIf>) => {
      if (sim.hostDown.times === 0) throw new Error('the database went away');
      return sim.store.saveIf(...args);
    } };
    sim.hostDown.times = 1;
    await expect(sim.bootLive(over).press(key)).rejects.toThrow('the host could not write');
    sim.later(REFUND_CLAIM_TTL_MS + SEC);
    await sim.live.press(key);
    expect([sim.toldCents, sim.sent]).toEqual([[cents(key)], [cents(key)]]);
  });

  it('the process dies while it tells: nobody else tells for the life of a claim, then a press does', async () => {
    const sim = await paid(kind, key, reach);
    await telling(sim, key);
    await sim.live.press(key);
    await sim.live.runDue();
    expect(sim.told).toEqual([]);
    sim.later(REFUND_CLAIM_TTL_MS + SEC);
    await sim.live.press(key);
    expect([sim.toldCents, sim.sent]).toEqual([[cents(key)], [cents(key)]]);
  });
});

describe.each(['memory', 'prisma'] as const)('a whole charge, the host told by the sweep (%s store)', (kind) => {
  it('the host throws at the sweep: the row is due again, and a press tells it at once', async () => {
    const sim = await paid(kind, WHOLE, async (at) => at.later(REFUND_CLAIM_TTL_MS + SEC));
    sim.hostDown.times = 1;
    await expect(sim.live.runDue()).rejects.toThrow('the host could not write');
    await sim.live.press(WHOLE);
    expect([sim.toldCents, sim.sent]).toEqual([[CAPTURE], [CAPTURE]]);
  });

  it('the process that settled it had a clock ahead: a press beside another still tells nothing', async () => {
    const sim = await paid(kind, WHOLE, async (at) => at.later(-SEC));
    const teller = await telling(sim, WHOLE);
    await sim.live.press(WHOLE);
    await teller.finish();
    expect(sim.toldCents).toEqual([CAPTURE]);
  });

  it('owed again while a press tells: the sweep asks the host once more when that time is over', async () => {
    const sim = await paid(kind, WHOLE, async () => undefined);
    const teller = await telling(sim, WHOLE);
    await sim.live.openDue(WHOLE);
    await teller.finish();
    sim.owed.now = true;
    sim.later(REFUND_CLAIM_TTL_MS + SEC);
    await sim.live.runDue();
    expect([sim.toldCents, sim.sent]).toEqual([[CAPTURE, CAPTURE], [CAPTURE]]);
  });

  it('the host throws at a press: with no second press, the next sweep tells it', async () => {
    const sim = await paid(kind, WHOLE, async () => undefined);
    sim.hostDown.times = 1;
    await expect(sim.live.press(WHOLE)).rejects.toThrow('the host could not write');
    await sim.live.runDue();
    expect([sim.toldCents, sim.sent]).toEqual([[CAPTURE], [CAPTURE]]);
  });

  it('openDue beside a press that is telling: answers true, and the sweep does not tell it a second time', async () => {
    const sim = await paid(kind, WHOLE, async () => undefined);
    const teller = await telling(sim, WHOLE);
    // Past its question to the host: it tells whatever the host records from here on.
    await teller.step();
    expect(await sim.live.openDue(WHOLE)).toBe(true);
    await sim.live.runDue();
    await teller.finish();
    expect(sim.toldCents).toEqual([CAPTURE]);
  });

  it('a part whose press died while telling holds back no other part', async () => {
    const sim = await paid(kind, PART, async () => undefined);
    await telling(sim, PART);
    expect(await sim.stored(PART)).toMatchObject({ settledAt: expect.any(String), nextAt: null });
    expect((await sim.live.firstAttempt({ ...PART, subject: 'another part' })).kind).toBe('REFUNDED');
  });
});
