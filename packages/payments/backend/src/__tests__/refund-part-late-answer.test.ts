import { describe, expect, it } from 'vitest';

import type { RefundSeriesKey, RefundSeriesRow } from '../core/refund-series-store';
import { A, answered, B, inDoubtRow, MIN, STORES, T0, world } from './refund-part-world';

/**
 * FUT-5306, round 3 of the review: the answer to a part's send that comes after the order was undone, and a
 * part stored by this release and sent by one that marks no send. Each case on both stores.
 */

type World = ReturnType<typeof world>;
type Door = 'firstAttempt' | 'press' | 'sweep';
const KEPT = Object.keys(STORES) as (keyof typeof STORES)[];
const DOORS: Door[] = ['firstAttempt', 'press', 'sweep'];
/** Each proves that nothing left. */
const NOTHING_LEFT = ['REFUSED', 'NOT_YET', 'CREDENTIALS', 'UNSUPPORTED'] as const;
/**
 * A part first asked by a person, with nothing stored, may have been asked by a release that kept no row (O2): one
 * refused before it left still says so, and money nobody explains holds it for a person, undone or not.
 */
const mayBeOlder = (door: Door, answer: (typeof NOTHING_LEFT)[number]): boolean => door === 'press' && (answer === 'CREDENTIALS' || answer === 'UNSUPPORTED');
const NO_ANSWER = ['LOST', 'DOWN'] as const;
/** B, cancelled again after an undo, and once more. */
const AGAIN = { ...B, boundTo: 'claim-2' };
const THIRD = { ...B, boundTo: 'claim-3' };
/** Refunded outside the series: no part explains it. */
const ELSEWHERE = 500;

const cross = <T extends object>(...shapes: T[]) => KEPT.flatMap((kept) => shapes.map((shape) => ({ kept, ...shape })));

async function ask(w: World, door: Door, key: RefundSeriesKey): Promise<void> {
  if (door === 'sweep') {
    await w.retrier.openDue(key);
    await w.retrier.runDue();
    return;
  }
  // A send refused before it left is thrown to the host of a first attempt.
  await w.retrier[door](key).catch(() => undefined);
}

/** B asked by `door`, and `meanwhile` run while its send is in flight, before the provider's answer. */
async function askedWhile(w: World, door: Door, answer: (typeof NOTHING_LEFT | typeof NO_ANSWER)[number] | 'FAILED', meanwhile: () => Promise<unknown>): Promise<void> {
  w.provider.script = [answer];
  w.before('refund', 1, meanwhile);
  await ask(w, door, B);
}

/** Pressed until nothing more can come of it. */
async function insist(w: World, key: RefundSeriesKey): Promise<void> {
  await w.retrier.press(key);
  await w.sweepFor(60);
  await w.retrier.press(key);
  await w.sweepFor(60);
}

describe('a part undone while its send is in flight', () => {
  const shapes = cross(...NOTHING_LEFT.flatMap((answer) => DOORS.flatMap((door) => [true, false].map((readBack) => ({ answer, door, readBack })))));

  it.each(shapes)('answered $answer, $door, cancelled again: sent, once (read back: $readBack, $kept)', async ({ kept, answer, door, readBack }) => {
    const w = world({ readBack, kept });
    await askedWhile(w, door, answer, () => w.retrier.end(B));
    expect(await w.row(B)).toMatchObject({ settledHow: 'ENDED', nextAt: null });
    w.provider.back += readBack && mayBeOlder(door, answer) ? 0 : ELSEWHERE;
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([700]);
  });

  it.each(cross(...NO_ANSWER.flatMap((answer) => DOORS.map((door) => ({ answer, door })))))('no answer ($answer), $door, no refunded total: held ($kept)', async ({ kept, answer, door }) => {
    const w = world({ readBack: false, kept });
    await askedWhile(w, door, answer, () => w.retrier.end(B));
    await insist(w, AGAIN);
    expect(w.provider.sent).toEqual([700]);
    expect(await w.row(B)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN', settledAt: null });
  });

  it.each(cross(...DOORS.map((door) => ({ door }))))('answered FAILED, $door, no refunded total: sent, once ($kept)', async ({ kept, door }) => {
    const w = world({ readBack: false, kept });
    await askedWhile(w, door, 'FAILED', () => w.retrier.end(B));
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([700]);
  });

  it.each(cross({}))('never sent, after an ask that got no answer: that ask stays open, and is compared ($kept)', async ({ kept }) => {
    const w = world({ kept });
    w.provider.script = ['DOWN'];
    await w.retrier.firstAttempt(B);
    w.provider.script = ['CREDENTIALS'];
    w.before('refund', 1, () => w.retrier.end(B));
    await w.sweepFor(30);
    expect(await w.row(B)).toMatchObject({ settledHow: 'ENDED', refusal: 'UNKNOWN', lastSentCents: 700, refundedBeforeCents: 0 });
    // The first ask landed after all.
    w.provider.back = 700;
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([]);
  });

  it.each(cross({}))('given back to a sibling after its mark, the undone row says it was never sent ($kept)', async ({ kept }) => {
    const w = world({ kept });
    // B's attempt has marked its send, and reads its siblings one last time.
    w.before('findByReference', 3, async () => {
      expect(await w.row(B)).toMatchObject({ refusal: 'UNKNOWN', lastSentCents: 700 });
      await w.store.insert({ ...inDoubtRow(A, w.clock.at), lastSentCents: 1_000 });
      w.before('saveIf', 1, () => w.retrier.end(B));
    });
    await w.retrier.firstAttempt(B);
    expect(w.provider.sent).toEqual([]);
    expect(await w.row(B)).toMatchObject({ settledHow: 'ENDED', refusal: null, lastSentCents: 0, refundedBeforeCents: null });
  });
});

describe('a part undone and cancelled again while its send is in flight', () => {
  const answers = cross(...NOTHING_LEFT.flatMap((answer) => DOORS.map((door) => ({ answer, door }))));

  it.each(answers)('$answer, $door, no refunded total, pressed and held: a press sends it, once ($kept)', async ({ kept, answer, door }) => {
    const w = world({ readBack: false, kept });
    await askedWhile(w, door, answer, async () => {
      await w.retrier.end(B);
      expect(await w.retrier.press(AGAIN)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN' });
    });
    expect(await w.row(B)).toMatchObject({ exhausted: true, nextAt: null, settledAt: null, boundTo: 'claim-2' });
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([700]);
  });

  it.each(answers.filter(({ door, answer }) => !mayBeOlder(door, answer)))('$answer, $door, a total that money elsewhere moved, pressed and held: a press sends it, once ($kept)', async ({ kept, answer, door }) => {
    const w = world({ kept });
    await askedWhile(w, door, answer, async () => {
      await w.retrier.end(B);
      w.provider.back += ELSEWHERE;
      expect(await w.retrier.press(AGAIN)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN' });
    });
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([700]);
  });

  /** B undone while `door`'s send is in flight, and the new claim pressed: its read ends only after B's answer. */
  async function answeredWhileRead(w: World, door: Door, answer: (typeof NOTHING_LEFT)[number]): Promise<void> {
    const pressed: Promise<unknown>[] = [];
    const gate = { open: (): void => undefined };
    const shut = new Promise<void>((resolve) => Object.assign(gate, { open: resolve }));
    await askedWhile(w, door, answer, async () => {
      await w.retrier.end(B);
      await new Promise<void>((reading) => {
        w.before('refreshCharge', 1, () => {
          reading();
          return shut;
        });
        pressed.push(w.retrier.press(AGAIN));
      });
    });
    gate.open();
    await Promise.all(pressed);
  }

  it.each(answers)('$answer, $door, no refunded total, the new claim still reading: the next press sends it, once ($kept)', async ({ kept, answer, door }) => {
    const w = world({ readBack: false, kept });
    await answeredWhileRead(w, door, answer);
    expect(w.provider.landed).toEqual([]);
    await w.retrier.press(AGAIN);
    expect(w.provider.landed).toEqual([700]);
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([700]);
  });

  it.each(answers)('$answer, $door, a refunded total, the new claim still reading: that same press sends it, once ($kept)', async ({ kept, answer, door }) => {
    const w = world({ kept });
    await answeredWhileRead(w, door, answer);
    expect(w.provider.landed).toEqual([700]);
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([700]);
  });

  it.each(answers.filter(({ door, answer }) => !mayBeOlder(door, answer)))('$answer, $door, money refunded elsewhere, the new claim not read back yet: sent, once ($kept)', async ({ kept, answer, door }) => {
    const w = world({ kept });
    await askedWhile(w, door, answer, async () => {
      await w.retrier.end(B);
      w.provider.back += ELSEWHERE;
      w.provider.reads = [answered(503)];
      await w.retrier.press(AGAIN);
    });
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([700]);
  });

  /** The host's own first attempt leaves no series when it is held: its row is ended. */
  const ended: { name: string; run: (w: World) => Promise<unknown> }[] = [
    { name: 'asked by the host, and held', run: (w) => w.retrier.firstAttempt(AGAIN) },
    { name: 'pressed, held and undone', run: (w) => w.retrier.press(AGAIN).then(() => w.retrier.end(AGAIN)) },
    {
      name: 'pressed, and undone while it reads',
      run: async (w) => {
        w.before('refreshCharge', 1, () => w.retrier.end(AGAIN));
        await w.retrier.press(AGAIN);
      },
    },
  ];
  const endedAgain = answers.filter(({ door, answer }) => !mayBeOlder(door, answer)).flatMap((shape) => ended.flatMap((one) => [true, false].map((readBack) => ({ ...shape, ...one, readBack }))));

  it.each(endedAgain)('$answer, $door, $name: cancelled once more, it is sent, once (read back: $readBack, $kept)', async ({ kept, answer, door, run, readBack }) => {
    const w = world({ readBack, kept });
    await askedWhile(w, door, answer, async () => {
      await w.retrier.end(B);
      w.provider.back += ELSEWHERE;
      await run(w);
      expect(await w.row(B)).toMatchObject({ settledHow: 'ENDED', refusal: 'UNKNOWN', boundTo: 'claim-2' });
    });
    expect(w.provider.landed).toEqual([]);
    await insist(w, THIRD);
    expect(w.provider.landed).toEqual([700]);
  });

  it.each(cross({}))('two claims stored behind a sibling, and undone, no refunded total: the old "no" is written ($kept)', async ({ kept }) => {
    const w = world({ readBack: false, kept });
    await askedWhile(w, 'press', 'REFUSED', async () => {
      await w.retrier.end(B);
      await w.store.insert({ ...inDoubtRow(A, w.clock.at), claimedAt: new Date(w.clock.at).toISOString() });
      await w.retrier.press(AGAIN);
      await w.retrier.press(THIRD);
      await w.retrier.end(THIRD);
      expect(await w.row(B)).toMatchObject({ settledHow: 'ENDED', refusal: 'UNKNOWN', boundTo: 'claim-3', attempt: 0 });
    });
    expect(await w.row(B)).toMatchObject({ settledHow: 'ENDED', refusal: 'REFUSED', boundTo: 'claim-3' });
  });

  it.each(cross(...NO_ANSWER.flatMap((answer) => ended.map((one) => ({ ...one, answer })))))('no answer ($answer), $name: held at every press ($kept)', async ({ kept, answer, run }) => {
    const w = world({ readBack: false, kept });
    await askedWhile(w, 'firstAttempt', answer, async () => {
      await w.retrier.end(B);
      await run(w);
    });
    await insist(w, THIRD);
    expect(w.provider.sent).toEqual([700]);
  });

  it.each(cross(...NO_ANSWER.map((answer) => ({ answer }))))('no answer ($answer), pressed and held: held at every press ($kept)', async ({ kept, answer }) => {
    const w = world({ readBack: false, kept });
    await askedWhile(w, 'press', answer, async () => {
      await w.retrier.end(B);
      await w.retrier.press(AGAIN);
    });
    await insist(w, AGAIN);
    expect(w.provider.sent).toEqual([700]);
  });

  /** What the newer claim did before the old answer comes: its own ask is the open one. */
  const newer: { name: string; run: (w: World) => Promise<unknown> }[] = [
    { name: 'sent, with no answer', run: (w) => w.retrier.press(AGAIN) },
    {
      name: 'undone, sent under the same claim with no answer, undone again',
      run: async (w) => {
        await w.retrier.end(B);
        await w.retrier.press(B);
        await w.retrier.end(B);
      },
    },
    {
      name: 'sent with no answer, undone, held under a third claim',
      run: async (w) => {
        await w.retrier.press(AGAIN);
        await w.retrier.end(AGAIN);
        w.provider.readBack = false;
        await w.retrier.press(THIRD);
      },
    },
    {
      name: 'in flight, and a third claim stored behind a sibling',
      run: async (w) => {
        w.before('refund', 1, async () => {
          await w.store.insert({ ...inDoubtRow(A, w.clock.at), claimedAt: new Date(w.clock.at).toISOString() });
          await w.retrier.press(THIRD);
        });
        await w.retrier.press(AGAIN);
      },
    },
    {
      name: 'in flight, and a third claim stored behind a sibling, then undone',
      run: async (w) => {
        w.before('refund', 1, async () => {
          await w.store.insert({ ...inDoubtRow(A, w.clock.at), claimedAt: new Date(w.clock.at).toISOString() });
          await w.retrier.press(THIRD);
          await w.retrier.end(THIRD);
        });
        await w.retrier.press(AGAIN);
      },
    },
    {
      name: 'in flight, and a third claim undone while it reads',
      run: async (w) => {
        w.before('refund', 1, async () => {
          w.before('refreshCharge', 1, () => w.retrier.end(THIRD));
          await w.retrier.press(THIRD);
        });
        await w.retrier.press(AGAIN);
      },
    },
    {
      name: 'stored behind a sibling, then sent by a release that marks no send',
      run: async (w) => {
        await w.store.insert({ ...inDoubtRow(A, w.clock.at), claimedAt: new Date(w.clock.at).toISOString() });
        await w.retrier.press(AGAIN);
        const held = (await w.row(B))!;
        w.provider.landed.push(700);
        w.provider.script = ['REFUSED'];
        await w.store.saveIf({ ...held, series: held.series + 1, attempt: 1, exhausted: true, refusal: 'UNKNOWN' }, held.version);
      },
    },
  ];

  it.each(cross(...newer.flatMap((one) => [true, false].flatMap((undone) => [true, false].map((readBack) => ({ ...one, undone, readBack }))))))('$name (undone first: $undone, read back: $readBack): the old "no" clears nothing ($kept)', async ({ kept, run, undone, readBack }) => {
    const w = world({ readBack, kept });
    const seen: (RefundSeriesRow | null)[] = [];
    // The old ask is refused, and the newer one lands with its answer lost.
    w.provider.script = ['LOST', 'REFUSED'];
    w.before('refund', 1, async () => {
      if (undone) await w.retrier.end(B);
      await run(w);
      seen.push(await w.row(B));
    });
    await w.retrier.press(B);
    expect(w.provider.landed).toEqual([700]);
    expect(await w.row(B)).toEqual(seen[0]);
  });
});

describe('a first attempt that comes to a sibling late', () => {
  it.each(cross({}))('pressed twice at once behind a sibling: both presses answer the one series stored ($kept)', async ({ kept }) => {
    const w = world({ kept });
    await w.store.insert({ ...inDoubtRow(A, w.clock.at), claimedAt: new Date(w.clock.at).toISOString() });
    const other: unknown[] = [];
    w.before('insert', 1, async () => void other.push(await w.retrier.press(B)));
    expect(await w.retrier.press(B)).toEqual(other[0]);
    expect(other[0]).toMatchObject({ series: 1, attempt: 0, exhausted: false });
  });

  it.each(cross({}))('undone before it was stored, and pressed under a new claim meanwhile: that claim keeps its series, and pays once ($kept)', async ({ kept }) => {
    const w = world({ kept });
    // A holds the charge: whatever B asks waits for it.
    await w.store.insert({ ...inDoubtRow(A, w.clock.at), claimedAt: new Date(w.clock.at).toISOString() });
    w.before('insert', 1, async () => {
      await w.retrier.end(B);
      await w.retrier.press(AGAIN);
    });
    await w.retrier.firstAttempt(B);
    expect(await w.row(B)).toMatchObject({ boundTo: 'claim-2', attempt: 0, settledAt: null });
    await w.sweepFor(60);
    await insist(w, AGAIN);
    expect(w.provider.landed.filter((cents) => cents === 700)).toEqual([700]);
  });
});

describe('a first attempt that finds the live series of another claim', () => {
  const nothingSaid = { kind: 'UNKNOWN', error: expect.any(Error), row: null };
  /** The late first attempt of B: it sends nothing, tells the host of no series, and leaves the row as it is. */
  async function leftAlone(w: World): Promise<void> {
    const [row, sent, told] = [await w.row(B), [...w.provider.sent], w.host.attempted.mock.calls.length];
    expect(row).toMatchObject({ boundTo: 'claim-2', settledAt: null });
    expect(await w.retrier.firstAttempt(B)).toEqual(nothingSaid);
    expect(await w.row(B)).toEqual(row);
    expect(w.provider.sent).toEqual(sent);
    expect(w.host.attempted).toHaveBeenCalledTimes(told);
  }
  const due = (w: World) => w.retrier.openDue(AGAIN);
  const retried = async (w: World): Promise<void> => {
    w.provider.script = ['NOT_YET'];
    await w.retrier.firstAttempt(AGAIN);
  };
  const waiting = async (w: World): Promise<void> => {
    await w.store.insert({ ...inDoubtRow(A, w.clock.at), claimedAt: new Date(w.clock.at).toISOString() });
    await w.retrier.press(AGAIN);
  };
  const newer = [{ name: 'due', run: due }, { name: 'to be retried', run: retried }, { name: 'waiting for a sibling', run: waiting }];
  const shapes = cross(...newer.flatMap((one) => [true, false].map((readBack) => ({ ...one, readBack }))));

  it.each(shapes)('$name: it is left alone, and that claim pays once (read back: $readBack, $kept)', async ({ kept, run, readBack }) => {
    const w = world({ readBack, kept });
    await run(w);
    await leftAlone(w);
    await w.sweepFor(60);
    await insist(w, AGAIN);
    expect(w.provider.landed.filter((cents) => cents === 700)).toEqual([700]);
    expect(await w.row(B)).toMatchObject({ boundTo: 'claim-2', settledHow: 'REFUNDED' });
  });

  it.each(cross({}))('pressed, sent with no answer, no refunded total: still held, never sent again ($kept)', async ({ kept }) => {
    const w = world({ readBack: false, kept });
    w.provider.script = ['LOST'];
    await w.retrier.press(AGAIN);
    await leftAlone(w);
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([700]);
  });

  it.each(cross({ write: 'insert' as const }, { write: 'saveIf' as const }))('stored just before its own claim is written ($write): left alone, and paid once ($kept)', async ({ kept, write }) => {
    const w = world({ kept });
    if (write === 'saveIf') {
      // The row of an earlier claim, undone.
      await w.retrier.openDue(THIRD);
      await w.retrier.end(THIRD);
    }
    w.before(write, 1, () => retried(w));
    expect(await w.retrier.firstAttempt(B)).toEqual(nothingSaid);
    expect(w.provider.landed).toEqual([]);
    expect(await w.row(B)).toMatchObject({ boundTo: 'claim-2', refusal: 'NOT_YET', settledAt: null });
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([700]);
  });

  it.each(cross({ readBack: true }, { readBack: false }))('one its undo failed to end: nothing is sent until a press, which sends it once (read back: $readBack, $kept)', async ({ kept, readBack }) => {
    const w = world({ readBack, kept });
    await retried(w);
    // "claim-2" is undone and its series stays open: B is the claim that follows it.
    await leftAlone(w);
    await insist(w, B);
    expect(w.provider.landed).toEqual([700]);
    expect(await w.row(B)).toMatchObject({ boundTo: B.boundTo, settledHow: 'REFUNDED' });
  });
});

describe('a part stored by this release and sent by one that marks no send', () => {
  /** B's row as that release leaves it: its baseline and its answer written, "never sent" untouched. */
  const sentUnmarked = (over: Partial<RefundSeriesRow>) => ({ ...inDoubtRow(B, T0), nextAt: new Date(T0 + MIN).toISOString(), lastSentCents: 0, ...over });
  const pending = { exhausted: true, nextAt: null };

  it.each(cross({ door: 'sweep' as const, over: {} }, { door: 'press' as const, over: pending }))('the money landed, the answer lost, $door: adopted ($kept)', async ({ kept, door, over }) => {
    const w = world({ kept });
    await w.store.insert(sentUnmarked(over));
    w.provider.back = 700;
    w.clock.at += 2 * MIN;
    await (door === 'press' ? w.retrier.press(B) : w.retrier.runDue());
    expect(await w.row(B)).toMatchObject({ settledHow: 'ADOPTED' });
    expect(w.provider.sent).toEqual([]);
  });

  it.each(cross({ refusal: 'UNKNOWN' as const }, { refusal: 'NOT_YET' as const }, { refusal: 'REFUSED' as const }))(
    'answered $refusal, money refunded elsewhere: what is left is sent ($kept)',
    async ({ kept, refusal }) => {
      const w = world({ kept });
      await w.store.insert(sentUnmarked({ ...pending, refusal }));
      w.provider.back = ELSEWHERE;
      await w.retrier.press(B);
      expect(w.provider.sent).toEqual([200]);
      expect(await w.row(B)).toMatchObject({ settledHow: 'REFUNDED' });
    },
  );

  it.each(cross({ mark: 0 }, { mark: -1 }))('a sibling settled by a release that writes no figure ($mark kept): its whole amount counts ($kept)', async ({ kept, mark }) => {
    const w = world({ kept });
    await w.store.insert(sentUnmarked({ ...pending, lastSentCents: 700 }));
    await w.store.insert({ ...inDoubtRow(A, T0 + MIN), nextAt: null, refusal: null, settledAt: new Date(T0 + 2 * MIN).toISOString(), settledHow: 'REFUNDED', lastSentCents: mark });
    w.provider.back = 1_000;
    w.clock.at += 3 * MIN;
    await w.retrier.press(B);
    expect(w.provider.sent).toEqual([700]);
  });
});

describe('a part held under a new claim, then read with no refunded total', () => {
  const doors = (['firstAttempt', 'press'] as const).flatMap((door) => (['firstAttempt', 'press'] as const).map((next) => ({ door, next })));

  it.each(cross(...doors))('asked by $door, then $next: never sent again ($kept)', async ({ kept, door, next }) => {
    const w = world({ kept });
    w.provider.script = ['LOST'];
    await ask(w, door, B);
    await w.retrier.end(B);
    await w.retrier.press(AGAIN);
    w.provider.readBack = false;
    await ask(w, next, AGAIN);
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([700]);
  });
});

/** Attempts enough for any schedule to run out. */
const EVERY_TIME = 40;
/** "claim-2" sent by the sweep, answered `answer` every time, until it asks no more: its row stays open, for a person. */
async function answeredNo(w: World, answer: 'REFUSED' | 'NOT_YET'): Promise<void> {
  w.provider.script = Array.from({ length: EVERY_TIME }, () => answer);
  await ask(w, 'sweep', AGAIN);
  await w.sweepFor(24 * 60);
  expect(await w.row(B)).toMatchObject({ boundTo: 'claim-2', exhausted: true, claimedAt: null, refusal: answer, settledAt: null });
  expect(w.provider.landed).toEqual([]);
  w.provider.script = [];
}

describe('a first attempt that finds the refund of another claim answered "no", its series still open', () => {
  const answers = cross(...(['REFUSED', 'NOT_YET'] as const).flatMap((answer) => [true, false].map((readBack) => ({ answer, readBack }))));

  // The host freed its claim when the provider refused, so the undo had no series to end (I1).
  it.each(answers)('$answer: it is sent at once, and only once (read back: $readBack, $kept)', async ({ kept, answer, readBack }) => {
    const w = world({ readBack, kept });
    await answeredNo(w, answer);
    const sent = w.provider.sent.length;
    expect(await w.retrier.firstAttempt(THIRD)).toMatchObject({ kind: 'REFUNDED' });
    expect(w.provider.sent.slice(sent)).toEqual([700]);
    expect(await w.row(B)).toMatchObject({ boundTo: 'claim-3', settledHow: 'REFUNDED' });
    await insist(w, THIRD);
    expect(w.provider.landed).toEqual([700]);
  });

  it.each(answers)('$answer, and refused again: the host hears it, and a press pays once (read back: $readBack, $kept)', async ({ kept, answer, readBack }) => {
    const w = world({ readBack, kept });
    await answeredNo(w, answer);
    w.provider.script = ['REFUSED'];
    expect(await w.retrier.firstAttempt(THIRD)).toMatchObject({ kind: 'REFUSED' });
    expect(w.provider.landed).toEqual([]);
    await insist(w, THIRD);
    expect(w.provider.landed).toEqual([700]);
  });

  it.each(answers)('$answer, but an attempt holds its claim: nothing is sent (read back: $readBack, $kept)', async ({ kept, answer, readBack }) => {
    const w = world({ readBack, kept });
    await w.store.insert({ ...inDoubtRow(AGAIN, w.clock.at), exhausted: true, nextAt: null, refusal: answer, claimedAt: new Date(w.clock.at).toISOString() });
    // Asked before this attempt began: only the claim holds it.
    w.clock.at += 1_000;
    expect(await w.retrier.firstAttempt(THIRD)).toMatchObject({ kind: 'UNKNOWN', row: null });
    expect(w.provider.sent).toEqual([]);
    expect(await w.row(B)).toMatchObject({ boundTo: 'claim-2', refusal: answer });
  });

  const unanswered = cross(...(['LOST', 'DOWN'] as const).flatMap((answer) => [true, false].map((readBack) => ({ answer, readBack }))));
  it.each(unanswered)('$answer, out of attempts: no answer is not a "no", and nothing is sent (read back: $readBack, $kept)', async ({ kept, answer, readBack }) => {
    const w = world({ readBack, kept });
    await w.ranOut(AGAIN, answer);
    const [row, sent] = [await w.row(B), [...w.provider.sent]];
    expect(row).toMatchObject({ refusal: 'UNKNOWN' });
    expect(await w.retrier.firstAttempt(THIRD)).toMatchObject({ kind: 'UNKNOWN', row: null });
    expect(w.provider.sent).toEqual(sent);
    expect(await w.row(B)).toEqual(row);
  });

  const unsent = [{ still: 'to be tried again', times: 1, minutes: 0, exhausted: false }, { still: 'out of attempts', times: EVERY_TIME, minutes: 24 * 60, exhausted: true }];
  it.each(cross(...unsent.flatMap((one) => [true, false].map((readBack) => ({ ...one, readBack })))))('not connected, never sent, $still: nothing is sent until a press, which pays once (read back: $readBack, $kept)', async ({ kept, readBack, times, minutes, exhausted }) => {
    const w = world({ readBack, kept });
    w.provider.script = Array.from({ length: times }, () => 'CREDENTIALS' as const);
    await ask(w, 'sweep', AGAIN);
    await w.sweepFor(minutes);
    w.provider.script = [];
    expect(await w.row(B)).toMatchObject({ boundTo: 'claim-2', exhausted, refusal: null, settledAt: null });
    expect(await w.retrier.firstAttempt(THIRD)).toMatchObject({ kind: 'UNKNOWN', row: null });
    expect(w.provider.sent).toEqual([]);
    await insist(w, THIRD);
    expect(w.provider.landed).toEqual([700]);
  });

  /** "part:b" asked by a first attempt that stops before it reads anything; undone meanwhile, and pressed for "claim-2" `later` ms on, by a clock `ahead`: the provider says "no". */
  async function overtaken(w: World, later: number, ahead = 0) {
    w.before('find', 1, async () => {
      await w.retrier.end(B);
      w.clock.at += later;
      w.provider.script = ['REFUSED'];
      await w.processOf(ahead).press(AGAIN);
    });
    return w.retrier.firstAttempt(B);
  }

  // The same instant is held too: a "no" older than the attempt took a provider's round trip before it began, so
  // only a newer one can share its millisecond; and to hold costs a press, where to send can refund twice.
  it.each(cross({ when: 'a minute after', later: MIN }, { when: '1 ms after', later: 1 }, { when: 'in the instant', later: 0 }))('refused $when the attempt began: held for the newer claim, paid once ($kept)', async ({ kept, later }) => {
    const w = world({ kept });
    expect(await overtaken(w, later)).toMatchObject({ kind: 'UNKNOWN', row: null });
    expect(w.provider.sent).toEqual([700]);
    expect(w.provider.landed).toEqual([]);
    expect(await w.row(B)).toMatchObject({ boundTo: 'claim-2', exhausted: true, claimedAt: null, refusal: 'REFUSED', refundedBeforeAt: new Date(T0 + later).toISOString(), settledAt: null });
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([700]);
  });

  it.each(cross({ ahead: 5 * MIN }, { ahead: -MIN / 2 }))('refused a minute after it began, by a clock $ahead ms ahead: held, paid once ($kept)', async ({ kept, ahead }) => {
    const w = world({ kept });
    expect(await overtaken(w, MIN, ahead)).toMatchObject({ kind: 'UNKNOWN', row: null });
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual([700]);
  });

  // One minute after the "no". A clock further ahead than that dates it after the attempt: held, and a press pays.
  it.each(cross({ ahead: -5 * MIN, kind: 'REFUNDED' }, { ahead: MIN / 2, kind: 'REFUNDED' }, { ahead: 5 * MIN, kind: 'UNKNOWN' }))('refused a minute before it began, by a clock $ahead ms ahead: $kind, paid once ($kept)', async ({ kept, ahead, kind }) => {
    const w = world({ kept });
    w.provider.script = ['REFUSED'];
    await w.processOf(ahead).press(AGAIN);
    w.clock.at += MIN;
    expect(await w.retrier.firstAttempt(THIRD)).toMatchObject({ kind });
    await insist(w, THIRD);
    expect(w.provider.landed).toEqual([700]);
  });
});

describe('a first attempt overtaken by a newer claim whose refund is settled', () => {
  /** How the newer claim's part came to be settled, and what the provider paid for it. */
  const SETTLED = {
    REFUNDED: async (w: World) => void (await w.retrier.press(AGAIN)),
    // The provider paid it and the answer was lost: the row as the attempt that adopted the money leaves it.
    ADOPTED: async (w: World) => {
      w.provider.back += 700;
      w.provider.landed.push(700);
      const at = new Date(w.clock.at).toISOString();
      await w.store.insert(inDoubtRow(AGAIN, w.clock.at, { settledAt: at, settledHow: 'ADOPTED', refusal: null, nextAt: null, ...(w.provider.readBack ? {} : { refundedBeforeCents: null, refundedBeforeAt: null }) }));
    },
    // Refused, then paid outside the provider by a person.
    BY_HAND: async (w: World) => {
      w.provider.script = ['REFUSED'];
      await w.retrier.press(AGAIN);
      expect(await w.retrier.settleByHand(AGAIN)).toBe(true);
    },
    ENDED: async (w: World) => {
      w.provider.script = ['REFUSED'];
      await w.retrier.press(AGAIN);
      await w.retrier.end(AGAIN);
    },
  };
  type How = keyof typeof SETTLED;
  const PAID: { how: How; landed: number[] }[] = [{ how: 'REFUNDED', landed: [700] }, { how: 'ADOPTED', landed: [700] }, { how: 'BY_HAND', landed: [] }];
  const each = <T extends object>(...shapes: T[]) => cross(...shapes.flatMap((shape) => [true, false].map((readBack) => ({ ...shape, readBack }))));

  /** "part:b" asked for "claim-1" by an attempt that stops before it reads anything, "claim-2" settled `later` ms on. */
  async function overtaken(w: World, how: How, later: number) {
    w.before('find', 1, async () => {
      await w.retrier.end(B);
      w.clock.at += later;
      await SETTLED[how](w);
      expect(await w.row(B)).toMatchObject({ boundTo: 'claim-2', settledHow: how, settledAt: new Date(w.clock.at).toISOString() });
    });
    return w.retrier.firstAttempt(B);
  }

  // The same instant is held too: to hold costs a press, where to send can refund twice.
  it.each(each(...PAID.flatMap((one) => [{ ...one, when: 'a minute after', later: MIN }, { ...one, when: 'in the instant', later: 0 }])))('$how $when the attempt began: nothing sent over it, nor by a press of that claim (read back: $readBack, $kept)', async ({ kept, readBack, how, landed, later }) => {
    const w = world({ readBack, kept });
    expect(await overtaken(w, how, later)).toMatchObject({ kind: 'UNKNOWN', row: null });
    expect(w.provider.landed).toEqual(landed);
    expect(await w.row(B)).toMatchObject({ boundTo: 'claim-2', settledHow: how });
    await insist(w, AGAIN);
    expect(w.provider.landed).toEqual(landed);
  });

  it.each(each(...PAID))('$how 1 ms before the attempt began: a cancel after a finished refund, sent ($readBack, $kept)', async ({ kept, readBack, how, landed }) => {
    const w = world({ readBack, kept });
    await SETTLED[how](w);
    w.clock.at += 1;
    expect(await w.retrier.firstAttempt(THIRD)).toMatchObject({ kind: 'REFUNDED' });
    expect(w.provider.landed).toEqual([...landed, 700]);
  });

  it.each(each({ later: MIN }, { later: 0 }))('undone $later ms after the attempt began: nothing went back, sent once (read back: $readBack, $kept)', async ({ kept, readBack, later }) => {
    const w = world({ readBack, kept });
    expect(await overtaken(w, 'ENDED', later)).toMatchObject({ kind: 'REFUNDED' });
    expect(w.provider.landed).toEqual([700]);
  });
});
