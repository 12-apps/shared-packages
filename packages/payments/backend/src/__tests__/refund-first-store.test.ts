import { describe, expect, it, vi } from 'vitest';
import { REFUND_CLAIM_TTL_MS } from '../core/refund-retry';
import { createPrismaRefundRetryStore } from '../prisma/refund-retry-store';
import { type Answer, ASKS, CAPTURE, COLUMNS, PART, REST, runOne, SEC, sorted, STEPS, upTo, WHOLE, world } from './refund-first-world';

/**
 * FUT-8466: a refund's first send is stored before the provider is asked, and a host runs the one series it
 * reserved by its key (`runOne`) with the sweep's own claim, read-back and compare-and-set.
 */
describe.each(['memory', 'prisma'] as const)('one reserved series, run by its key (%s store)', (kind) => {
  describe('1. the answer', () => {
    it.each(ASKS)('1a. %s accepted: read, one send, the host told before the row settles, nothing left to sweep', async (_name, key, cents) => {
      const w = world(kind);
      expect(await w.reserve(key)).toBe(true);
      expect(w.calls).toEqual([]);
      expect(await runOne(key)(w.live)).toMatchObject({ ran: true, row: { settledHow: 'REFUNDED', claimedAt: null, refusal: null } });
      expect(w.calls).toEqual(['read', 'send']);
      expect(w.told).toEqual([{ subject: key.subject, adopted: false, settled: false }]);
      expect(w.inputs[0]).toMatchObject({ signal: expect.any(AbortSignal) });
      await w.sweepFor(40);
      expect(w.sent).toEqual([cents]);
    });

    it.each(ASKS)('1b. %s on the wire: the row is stored and held, and says it may have been asked', async (_name, key) => {
      const w = world(kind);
      await w.reserve(key);
      const sending = await w.onTheWire(runOne(key));
      const row = await w.stored(key);
      expect(row).toMatchObject({ attempt: 1, refusal: 'UNKNOWN', settledAt: null });
      expect(w.live.viewOf(row)).toMatchObject({ inFlight: true, refusal: null });
      expect(await w.live.settleByHand(key)).toBe(false);
      await sending.finish();
      expect(w.told).toHaveLength(1);
    });

    it.each(ASKS)('1c. %s refused: pending for a person, nothing sent again by itself, a press asks again', async (_name, key, cents) => {
      const w = world(kind);
      w.script(key, 'REFUSED');
      await w.reserve(key);
      expect(await runOne(key)(w.live)).toMatchObject({ ran: true, row: { exhausted: true, refusal: 'REFUSED', settledAt: null } });
      await w.sweepFor(40);
      expect(w.sent).toEqual([cents]);
      await w.live.press(key);
      expect(w.landed).toEqual([cents]);
    });

    it.each(ASKS)('1d. %s "not yet": the series of 3 goes on, and an early second run sends nothing', async (_name, key, cents) => {
      const w = world(kind);
      w.script(key, 'NOT_YET');
      await w.reserve(key);
      expect(await runOne(key)(w.live)).toMatchObject({ ran: true, row: { attempt: 1, of: 3, exhausted: false, refusal: 'NOT_YET' } });
      expect(await runOne(key)(w.live)).toMatchObject({ ran: false, row: { attempt: 1 } });
      expect(w.sent).toHaveLength(1);
      await w.sweepFor(6);
      expect(w.landed).toEqual([cents]);
    });

    it.each(ASKS)('1e. %s decided before the send (no capability): the row does not say it was asked', async (_name, key) => {
      const w = world(kind);
      w.script(key, 'UNSUPPORTED');
      await w.reserve(key);
      expect(await runOne(key)(w.live)).toMatchObject({ ran: true, row: { refusal: null, claimedAt: null, settledAt: null } });
    });

    it.each(ASKS)('1f. %s whose read fails: nothing is sent, and the row does not say it was asked', async (_name, key, cents) => {
      const w = world(kind);
      w.outage.reads = 1;
      await w.reserve(key);
      expect(await runOne(key)(w.live)).toMatchObject({ ran: true, row: { refusal: null, claimedAt: null, exhausted: false } });
      expect(w.sent).toEqual([]);
      await w.sweepFor(10);
      expect(w.sent).toEqual([cents]);
    });

    it.each(ASKS)('1g. %s accepted but the host cannot write it: the error reaches the caller, told later, one send', async (_name, key, cents) => {
      const w = world(kind);
      w.hostDown.times = 1;
      await w.reserve(key);
      await expect(runOne(key)(w.live)).rejects.toThrow('the host could not write');
      expect(await w.stored(key)).toMatchObject({ settledAt: null, refusal: 'UNKNOWN' });
      await w.sweepFor(10);
      expect(w.told).toHaveLength(1);
      expect(w.sent).toEqual([cents]);
    });
  });

  describe('2. a lost answer', () => {
    it.each(ASKS)('2a. %s, the money landed: the next attempt reads and adopts', async (_name, key, cents) => {
      const w = world(kind);
      w.script(key, 'LOST');
      await w.reserve(key);
      expect(await runOne(key)(w.live)).toMatchObject({ row: { refusal: 'UNKNOWN', of: 4, settledAt: null } });
      const before = w.calls.length;
      await w.sweepFor(10);
      expect(w.calls.slice(before)).toEqual(['read']);
      expect(w.sent).toEqual([cents]);
      expect(w.told).toEqual([{ subject: key.subject, adopted: true, settled: false }]);
    });

    it.each(ASKS)('2b. %s, nothing landed: read first, then sent again', async (_name, key, cents) => {
      const w = world(kind);
      w.script(key, 'DOWN');
      await w.reserve(key);
      await runOne(key)(w.live);
      const before = w.calls.length;
      await w.sweepFor(10);
      expect(w.calls.slice(before)).toEqual(['read', 'send']);
      expect(w.landed).toEqual([cents]);
    });
  });

  describe('3. asked once, whoever runs it', () => {
    it.each(ASKS)('3a. %s: two runs at once, then a third, ask once', async (_name, key, cents) => {
      const w = world(kind);
      await w.reserve(key);
      const runs = await Promise.all([runOne(key)(w.live), runOne(key)(w.live)]);
      expect(runs.map(({ ran }) => ran).sort()).toEqual([false, true]);
      expect(await runOne(key)(w.live)).toEqual({ ran: false, row: null });
      expect(w.sent).toEqual([cents]);
    });

    it.each(ASKS)('3b. %s: beside the sweep, at every interleaving, the provider is asked once', async (_name, key, cents) => {
      for (const i of upTo(STEPS)) {
        const w = world(kind);
        await w.reserve(key);
        const mine = w.start(runOne(key));
        await mine.step(i);
        const sweep = w.start((retrier) => retrier.runDue());
        await sweep.step(i % 4);
        await mine.finish();
        await sweep.finish();
        await w.sweepFor(20);
        expect([i, w.sent, w.landed]).toEqual([i, [cents], [cents]]);
      }
    });

    it.each(ASKS)('3c. %s: a run while the sweep holds it sends nothing and answers the held row', async (_name, key, cents) => {
      const w = world(kind);
      await w.reserve(key);
      const sweep = await w.onTheWire((retrier) => retrier.runDue());
      expect(await runOne(key)(w.live)).toMatchObject({ ran: false, row: { attempt: 1 } });
      await sweep.finish();
      expect(w.sent).toEqual([cents]);
    });

    it('3d. a clock behind the one that reserved it still runs a row nobody asked', async () => {
      const sim = world(kind);
      await sim.reserve(PART);
      sim.later(-5 * SEC);
      expect(await runOne(PART)(sim.live)).toMatchObject({ ran: true });
      expect(sim.landed).toEqual([1_000]);
    });

    it('3e. no row, another claim\'s row and an undone row run nothing', async () => {
      const sim = world(kind);
      const nothing = { ran: false, row: null };
      expect(await runOne(PART)(sim.live)).toEqual(nothing);
      await sim.reserve(PART);
      expect(await runOne({ ...PART, boundTo: 'another claim' })(sim.live)).toEqual(nothing);
      await sim.live.end(PART);
      expect(await runOne(PART)(sim.live)).toEqual(nothing);
      expect(sim.calls).toEqual([]);
    });
  });

  describe('4. the process dies', () => {
    it.each(ASKS)('4a. %s, right after the commit: the sweep sends it, once', async (_name, key, cents) => {
      const w = world(kind);
      await w.reserve(key);
      await w.sweepFor(40);
      expect(w.calls).toEqual(['read', 'send']);
      expect(w.landed).toEqual([cents]);
    });

    it.each(ASKS)('4b. %s, at every step of the run: it goes back once, by the sweep or by a press', async (_name, key, cents) => {
      const phases = new Set<string>();
      for (const how of ['sweep', 'press'] as const) {
        for (const i of upTo(STEPS)) {
          const w = world(kind);
          await w.reserve(key);
          if (!(await w.start(runOne(key)).step(i))) break;
          phases.add(w.sent.length === 0 ? 'before the send' : 'after the send');
          w.later(REFUND_CLAIM_TTL_MS + SEC);
          if (how === 'press') await w.live.press(key);
          await w.sweepFor(40);
          await w.live.press(key);
          expect([how, i, w.sent, w.landed]).toEqual([how, i, [cents], [cents]]);
          expect(w.told.length).toBeGreaterThan(0);
        }
      }
      expect([...phases]).toEqual(['before the send', 'after the send']);
    });

    it('4c. a part on a provider with no refunded total, at every step: asked at most once', async () => {
      const sends = new Set<number>();
      for (const i of upTo(STEPS)) {
        const sim = world(kind, { readBack: false });
        await sim.reserve(PART);
        await sim.start(runOne(PART)).step(i);
        sends.add(sim.sent.length);
        await sim.sweepFor(60);
        await sim.live.press(PART);
        expect(sim.sent.length).toBeLessThanOrEqual(1);
      }
      expect([...sends]).toEqual([0, 1]);
    });
  });

  describe('5. two parts of one charge', () => {
    const ANSWERS: readonly Answer[] = ['OK', 'LOST', 'DOWN'];
    const PAIRS = ANSWERS.flatMap((a) => ANSWERS.map((b) => [a, b] as const));

    it.each(PAIRS)('5a. the part answers %s and the rest %s: each goes back once, whatever the interleaving', async (partAnswer, restAnswer) => {
      const bad: string[] = [];
      for (const i of upTo(STEPS)) {
        for (const j of upTo(STEPS)) {
          const w = world(kind);
          w.script(PART, partAnswer);
          w.script(REST, restAnswer);
          await w.reserve(PART);
          await w.reserve(REST);
          const one = w.start(runOne(PART));
          const two = w.start(runOne(REST));
          await one.step(i);
          await two.step(j);
          await one.finish();
          await two.finish();
          await w.sweepFor(60);
          for (const key of [PART, REST]) await w.live.press(key);
          await w.sweepFor(40);
          if (sorted(w.landed).join() !== '6100,1000') bad.push(`${i},${j}: landed ${w.landed.join()} sent ${w.sent.join()}`);
        }
      }
      expect(bad.slice(0, 3)).toEqual([]);
    });

    it('5b. the rest waits while the part is on the wire, then the sweep sends it', async () => {
      const sim = world(kind);
      await sim.reserve(PART);
      await sim.reserve(REST);
      const part = await sim.onTheWire(runOne(PART));
      const saves = vi.spyOn(sim.store, 'saveIf');
      expect(await runOne(REST)(sim.live)).toMatchObject({ ran: false, row: { attempt: 0, claimedAt: null } });
      expect(saves).toHaveBeenCalledTimes(1);
      expect(sim.sent).toEqual([1_000]);
      await part.finish();
      await sim.sweepFor(40);
      expect(sim.landed).toEqual([1_000, 6_100]);
    });
  });
});

describe('6. the host\'s transaction (Prisma store)', () => {
  it.each(ASKS)('6a. %s: a rollback leaves no row and nothing to run', async (_name, key) => {
    const w = world('prisma');
    const rolledBack = w.table.transaction(async (tx) => {
      expect(await w.boot(w.passes, createPrismaRefundRetryStore(tx)).openDue(key)).toBe(true);
      throw new Error('the cancel was refused');
    });
    await expect(rolledBack).rejects.toThrow('the cancel was refused');
    expect(await runOne(key)(w.live)).toEqual({ ran: false, row: null });
    await w.sweepFor(40);
    expect(w.calls).toEqual([]);
    expect(await w.reserve(key)).toBe(true);
  });

  it('6b. no write names a column the published schema does not have', async () => {
    const sim = world('prisma');
    for (const key of [PART, REST]) {
      await sim.reserve(key);
      await runOne(key)(sim.live);
    }
    const whole = world('prisma');
    await whole.live.firstAttempt(WHOLE);
    const named = [...sim.table.seen.columns, ...whole.table.seen.columns];
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((name) => !COLUMNS.includes(name))).toEqual([]);
    expect([sim.landed, whole.landed]).toEqual([[1_000, 6_100], [CAPTURE]]);
  });
});
