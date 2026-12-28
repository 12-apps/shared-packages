import { describe, expect, it, vi } from 'vitest';

import { REFUND_CLAIM_TTL_MS } from '../core/refund-retry';
import type { RefundRetrier } from '../core/refund-series';
import type { RefundSeriesKey } from '../core/refund-series-store';
import { A, answered, B, inDoubtRow, MIN, T0, world } from './refund-part-world';

/**
 * FUT-5306, round 1 of the review: each process has a clock of its own, a read that fails sends
 * nothing and says nothing, and a row tells a lost answer from a known one whatever claim asks next.
 */

type Door = 'firstAttempt' | 'press' | 'sweep';
type World = ReturnType<typeof world>;
const DOORS: Door[] = ['firstAttempt', 'press', 'sweep'];

/** `key` asked through `door` by the process `by`. */
async function ask(w: World, by: RefundRetrier, door: Door, key: RefundSeriesKey): Promise<void> {
  if (door !== 'sweep') return void (await by[door](key));
  await w.retrier.openDue(key);
  await by.runDue();
}

/** The process dies at the `nth` call of `name` from now: neither that call nor any after it is made. */
function diesAt(w: World, name: string, nth: number, act: () => Promise<unknown>): Promise<void> {
  return new Promise<void>((dead) => {
    w.before(name, nth, () => {
      dead();
      return new Promise<never>(() => undefined);
    });
    void act();
  });
}

/** Each part's money back once, and the host never told of one that is not. */
function expectEachOnce(w: World): void {
  expect([...w.provider.landed].sort()).toEqual([1_000, 700]);
}

describe('two processes, two clocks', () => {
  const ahead = [300, 2_000].flatMap((ms) => DOORS.map((door) => ({ ms, door })));

  it.each(ahead)('a sibling settled by a clock $ms ms ahead, then a part whose answer is lost ($door): each back once', async ({ ms, door }) => {
    const w = world();
    // A's own cancel takes 100 ms, so it settles well after its baseline.
    w.before('refund', 1, () => void (w.clock.at += 100));
    await ask(w, w.processOf(ms), door, A);
    w.clock.at += 50;
    w.provider.script = ['LOST'];
    await ask(w, w.retrier, door, B);
    expect(Date.parse((await w.row(B))?.refundedBeforeAt ?? '')).toBeGreaterThanOrEqual(Date.parse((await w.row(A))?.settledAt ?? ''));
    await w.sweepFor(60);
    expectEachOnce(w);
  });

  it.each(ahead)('a sibling settled by a clock $ms ms ahead while the part looks ($door): each back once', async ({ ms, door }) => {
    const calls = ['find', 'findByReference', 'refreshCharge', 'saveIf'].flatMap((name) => [1, 2, 3].map((nth) => ({ name, nth })));
    for (const { name, nth } of calls) {
      const w = world();
      const other = w.processOf(ms);
      w.provider.script = [];
      w.before(name, nth, async () => {
        await other.press(A);
        w.provider.script = ['LOST'];
      });
      await ask(w, w.retrier, door, B);
      await w.sweepFor(60);
      await w.retrier.press(A);
      await w.sweepFor(60);
      expect({ name, nth, landed: [...w.provider.landed].sort() }).toEqual({ name, nth, landed: [1_000, 700] });
    }
  });

  it.each([300, 2_000])('a part that ran out, then a sibling settled by a clock %i ms behind: its money is not taken for the part', async (ms) => {
    const w = world();
    w.provider.script = ['DOWN', 'DOWN', 'DOWN', 'DOWN'];
    await w.retrier.firstAttempt(B);
    await w.sweepFor(20);
    expect(await w.row(B)).toMatchObject({ exhausted: true, settledAt: null });
    // The last attempt's baseline was written at this very minute.
    w.clock.at = Date.parse((await w.row(B))?.refundedBeforeAt ?? '') + 100;
    await w.processOf(-ms).press(A);
    w.clock.at += MIN;
    await w.retrier.press(B);
    expectEachOnce(w);
  });
});

describe('a charge that cannot be read', () => {
  const shapes = [true, false].flatMap((readBack) => (['firstAttempt', 'sweep'] as const).map((door) => ({ readBack, door })));

  it.each(shapes)('two reads in a row fail: a part never sent still goes by itself (read back: $readBack, $door)', async ({ readBack, door }) => {
    const w = world({ readBack });
    w.provider.reads = [answered(503), answered(503)];
    await ask(w, w.retrier, door, A);
    await w.sweepFor(1);
    expect(await w.row(A)).toMatchObject({ attempt: 2, exhausted: false, refusal: null });
    await w.sweepFor(10);
    expect(w.provider.sent).toEqual([1_000]);
    expect(await w.row(A)).toMatchObject({ settledHow: 'REFUNDED' });
  });

  it.each([true, false])('every read fails until the series ends: nothing says it was sent, and a press sends it (read back: %s)', async (readBack) => {
    const w = world({ readBack });
    w.provider.back = 500;
    w.provider.reads = Array.from({ length: 4 }, () => answered(503));
    await w.retrier.firstAttempt(A);
    await w.sweepFor(30);
    expect(await w.row(A)).toMatchObject({ exhausted: true, refusal: null });
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([1_000]);
  });

  it('a part sent with nothing to read it back by, pressed while the charge cannot be read: never sent again', async () => {
    const one = world({ readBack: false });
    one.provider.script = ['LOST'];
    await one.retrier.firstAttempt(A);
    one.provider.reads = [answered(503)];
    await one.retrier.press(A);
    await one.sweepFor(30);
    await one.retrier.press(A);
    expect(one.provider.sent).toEqual([1_000]);
  });
});

describe('a process that dies', () => {
  it.each([true, false])('in its read: the row does not say it may have been sent, and the sweep sends it (read back: %s)', async (readBack) => {
    const w = world({ readBack });
    w.provider.back = 500;
    await diesAt(w, 'refreshCharge', 1, () => w.retrier.firstAttempt(A));
    expect(await w.row(A)).toMatchObject({ refusal: null, exhausted: false, claimedAt: new Date(T0).toISOString() });
    await w.sweepFor(5);
    expect(w.provider.sent).toEqual([1_000]);
  });

  it.each([true, false])('in the read of every attempt: the series ends saying nothing was sent, and a press sends it (read back: %s)', async (readBack) => {
    const w = world({ readBack });
    w.provider.back = 500;
    await diesAt(w, 'refreshCharge', 1, () => w.retrier.firstAttempt(A));
    for (let attempts = (await w.row(A))?.of ?? 4; attempts > 1; attempts -= 1) {
      w.clock.at += REFUND_CLAIM_TTL_MS + 1_000;
      await diesAt(w, 'refreshCharge', 1, () => w.retrier.runDue());
    }
    await w.sweepFor(30);
    expect(await w.row(A)).toMatchObject({ exhausted: true, refusal: null });
    expect(w.provider.sent).toEqual([]);
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([1_000]);
  });

  it.each([true, false])('after its first ask: the row says it may have been sent, and it is never sent twice (read back: %s)', async (readBack) => {
    const w = world({ readBack });
    // The answer's write is never made.
    await diesAt(w, 'saveIf', 2, () => w.retrier.firstAttempt(A));
    expect(w.provider.sent).toEqual([1_000]);
    expect(await w.row(A)).toMatchObject({ refusal: 'UNKNOWN', settledAt: null, exhausted: !readBack });
    await w.sweepFor(30);
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([1_000]);
  });

  it('in the read of a press, after an ask with nothing to read it back by: the sweep does not send it again', async () => {
    const one = world({ readBack: false });
    one.provider.script = ['LOST'];
    await one.retrier.firstAttempt(A);
    await diesAt(one, 'refreshCharge', 1, () => one.retrier.press(A));
    await one.sweepFor(30);
    expect(one.provider.sent).toEqual([1_000]);
  });
});

/** The same part, asked under another claim of the host (it cancelled, undid it, and cancelled again). */
const AGAIN = { ...A, boundTo: 'claim-2' };

describe('the same part under a new claim', () => {
  const known = [true, false].flatMap((readBack) => (['REFUSED', 'FAILED', 'NOT_CONNECTED'] as const).map((answer) => ({ readBack, answer })));

  it.each(known)('$answer, over money nobody explains: it is sent, once (read back: $readBack)', async ({ readBack, answer }) => {
    const w = world({ readBack });
    w.provider.back = 500;
    w.provider.script = [answer];
    await w.retrier.firstAttempt(A).catch(() => undefined);
    w.provider.sent.length = 0;
    w.clock.at += MIN;
    await w.retrier.press(AGAIN);
    await w.sweepFor(30);
    await w.retrier.press(AGAIN);
    expect(w.provider.sent).toEqual([1_000]);
    expect(w.provider.back).toBe(1_500);
  });

  it.each([true, false])('a "not yet", then an attempt lost with its process, ended by an undo: held for a person (read back: %s)', async (readBack) => {
    const w = world({ readBack });
    w.provider.script = ['NOT_YET'];
    await w.retrier.firstAttempt(A);
    w.clock.at += 6 * MIN;
    await diesAt(w, 'saveIf', 3, () => w.retrier.runDue());
    expect(w.provider.back).toBe(1_000);
    w.clock.at += REFUND_CLAIM_TTL_MS + 1_000;
    await w.retrier.end(A);
    expect(await w.row(A)).toMatchObject({ refusal: 'UNKNOWN', settledHow: 'ENDED' });
    w.provider.sent.length = 0;
    for (const door of ['press', 'firstAttempt', 'press'] as const) {
      await w.retrier[door](AGAIN);
      await w.sweepFor(30);
      expect(await w.row(A)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN' });
    }
    expect(w.provider.sent).toEqual([]);
  });

  it('back under the first claim, its row still saying "no answer" (the release before): sent for the next claim', async () => {
    const one = world();
    await one.store.insert(inDoubtRow(A, T0 - 10 * MIN, { settledAt: new Date(T0).toISOString(), settledHow: 'ADOPTED', nextAt: null }));
    one.provider.back = 1_000;
    await one.retrier.press(AGAIN);
    expect(one.provider.sent).toEqual([1_000]);
  });

  it('back under the first claim: the next claim owes it anew, and it is sent', async () => {
    const one = world();
    await one.retrier.firstAttempt(A);
    one.clock.at += MIN;
    await one.retrier.press(AGAIN);
    expect(one.provider.sent).toEqual([1_000, 1_000]);
  });
});

describe('a row the release before left with a known refusal and a baseline, ended by an undo', () => {
  const ended = { settledAt: new Date(T0).toISOString(), settledHow: 'ENDED' as const, nextAt: null, refusal: 'NOT_YET' as const, refundedBeforeCents: 500 };
  it.each([
    ['the total is what it was: the ask was answered, so the part is sent', 500, false, [1_000]],
    ['the total rose by a sibling settled since: the part is sent', 1_200, true, [1_000]],
    ['the total rose, and no sibling explains it: a person looks', 1_500, false, []],
    ['the total rose by more than the sibling took: a person looks', 1_201, true, []],
  ])('%s', async (_what, total, sibling, sent) => {
    const w = world();
    await w.store.insert(inDoubtRow(A, T0 - 10 * MIN, ended));
    if (sibling) await w.store.insert(inDoubtRow(B, T0 - 5 * MIN, { settledAt: new Date(T0 - 4 * MIN).toISOString(), settledHow: 'REFUNDED', refundedBeforeCents: 500, refusal: null }));
    w.provider.back = total;
    await w.retrier.press(AGAIN);
    await w.retrier.press(AGAIN);
    expect(w.provider.sent).toEqual(sent);
    if (sent.length === 0) expect(await w.row(A)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN' });
  });
});

describe('the mark that a send may have started', () => {
  it.each([true, false])('is on the row while the cancel runs, and the view does not call it a lost answer (read back: %s)', async (readBack) => {
    const w = world({ readBack });
    const seen: unknown[] = [];
    w.before('refund', 1, async () => {
      const row = await w.row(A);
      seen.push(row?.refusal, w.retrier.viewOf(row));
    });
    await w.retrier.press(A);
    expect(seen).toMatchObject(['UNKNOWN', { inFlight: true, refusal: null }]);
    expect(await w.row(A)).toMatchObject({ settledHow: 'REFUNDED', refusal: null });
  });

  it.each([true, false])('a plain REFUSED replaces it: pressed later, the part is sent once (read back: %s)', async (readBack) => {
    const w = world({ readBack });
    await w.retrier.openDue(A);
    w.provider.script = ['REFUSED'];
    await w.retrier.runDue();
    expect(await w.row(A)).toMatchObject({ refusal: 'REFUSED', exhausted: true, settledAt: null });
    w.provider.sent.length = 0;
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([1_000]);
  });

  it('a FAILED answer with nothing to read back by replaces it too', async () => {
    const one = world({ readBack: false });
    await one.retrier.openDue(A);
    one.provider.script = ['FAILED'];
    await one.retrier.runDue();
    expect(await one.row(A)).toMatchObject({ refusal: 'REFUSED', exhausted: true });
  });

  it('an attempt given back after it was written restores what the row said', async () => {
    const one = world();
    one.provider.script = ['NOT_YET'];
    await one.retrier.openDue(A);
    await one.retrier.runDue();
    const before = await one.row(A);
    one.clock.at += 6 * MIN;
    one.before('findByReference', 3, () => one.store.insert(inDoubtRow(B, T0, { exhausted: true, nextAt: null })));
    await one.retrier.runDue();
    expect(one.provider.sent).toEqual([1_000]);
    expect(await one.row(A)).toMatchObject({ attempt: before?.attempt, refusal: 'NOT_YET', refundedBeforeCents: before?.refundedBeforeCents });
  });

  it.each([true, false])('the deadline passes after it was written: nothing is sent, and the row says what it said (read back: %s)', async (readBack) => {
    const w = world({ readBack });
    w.provider.script = ['NOT_YET'];
    await w.retrier.openDue(A);
    await w.retrier.runDue();
    w.clock.at += 6 * MIN;
    const attempt = new AbortController();
    const deadline = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(attempt.signal);
    // The claim is the attempt's first write, the mark its second.
    w.before('saveIf', 2, () => attempt.abort());
    await w.retrier.runDue();
    deadline.mockRestore();
    expect(w.provider.sent).toEqual([1_000]);
    expect(await w.row(A)).toMatchObject({ attempt: 2, refusal: 'NOT_YET' });
    await w.sweepFor(15);
    expect(w.provider.sent).toEqual([1_000, 1_000]);
  });

  it('the length of the series does not change with it', async () => {
    const one = world();
    one.provider.script = ['NOT_YET'];
    await one.retrier.firstAttempt(A);
    one.clock.at += 6 * MIN;
    await diesAt(one, 'refund', 1, () => one.retrier.runDue());
    expect(await one.row(A)).toMatchObject({ refusal: 'UNKNOWN', attempt: 2, of: 3 });
  });
});
