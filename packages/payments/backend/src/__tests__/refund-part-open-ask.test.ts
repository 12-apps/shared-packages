import { describe, expect, it } from 'vitest';

import { REFUND_CLAIM_TTL_MS } from '../core/refund-retry';
import type { RefundSeriesKey } from '../core/refund-series-store';
import { A, answered, B, MIN, STORES, world } from './refund-part-world';

/**
 * FUT-5306, round 2 of the review: a part whose last ask is still open is never opened to the sweep,
 * and a part never sent, or answered "no", still goes when pressed. Each case on both stores.
 */

type World = ReturnType<typeof world>;
type Door = 'firstAttempt' | 'press' | 'sweep';
const KEPT = Object.keys(STORES) as (keyof typeof STORES)[];
const DOORS: Door[] = ['firstAttempt', 'press', 'sweep'];
/** B, cancelled again after an undo. */
const AGAIN = { ...B, boundTo: 'claim-2' };
/** Refunded outside the series: no part explains it. */
const ELSEWHERE = 500;

const cross = <T extends object>(...shapes: T[]) => KEPT.flatMap((kept) => shapes.map((shape) => ({ kept, ...shape })));

async function ask(w: World, door: Door, key: RefundSeriesKey): Promise<void> {
  if (door !== 'sweep') return void (await w.retrier[door](key));
  await w.retrier.openDue(key);
  await w.retrier.runDue();
}

/** What was sent of B, whose amount no other part has. */
const sentOfB = (w: World): number[] => w.provider.sent.filter((cents) => cents === B.amountCents);

/** `key` pressed while the host's first cancel of A is in flight, which then goes back. */
async function pressBesideA(w: World, key: RefundSeriesKey): Promise<void> {
  w.before('refund', 1, () => w.retrier.press(key));
  await w.retrier.firstAttempt(A);
  expect(await w.row(A)).toMatchObject({ settledHow: 'REFUNDED' });
}

/** B's process dies in the read of its first attempt, and the next attempt cannot read either. */
async function neverReadNorSent(w: World, door: Door): Promise<void> {
  await new Promise<void>((dead) => {
    w.before('refreshCharge', 1, () => {
      dead();
      return new Promise<never>(() => undefined);
    });
    void ask(w, door, B);
  });
  w.clock.at += REFUND_CLAIM_TTL_MS + 1_000;
  w.provider.reads = Array.from({ length: 4 }, () => answered(503));
  await w.sweepFor(30);
  w.provider.reads = [];
  expect(w.provider.sent).toEqual([]);
}

describe('a part whose ask got no answer, pressed beside a sibling in flight', () => {
  const asked = cross(...DOORS.flatMap((door) => [B, AGAIN].map((key) => ({ door, key, claim: key === B ? 'same' : 'new' }))));

  it.each(asked)('no refunded total, $door, $claim claim: never sent again ($kept)', async ({ kept, door, key }) => {
    const w = world({ readBack: false, kept });
    w.provider.script = ['LOST'];
    await ask(w, door, B);
    if (key !== B) await w.retrier.end(B);
    await pressBesideA(w, key);
    expect(await w.row(B)).toMatchObject({ exhausted: true, nextAt: null, refusal: 'UNKNOWN', settledAt: null });
    await w.sweepFor(60);
    await w.retrier.press(key);
    await w.sweepFor(60);
    expect(sentOfB(w)).toEqual([700]);
    expect([...w.provider.landed].sort()).toEqual([1_000, 700]);
  });

  it.each(cross({ door: 'firstAttempt' as const }, { door: 'sweep' as const }))('with a total, $door, the money moved: held at every press ($kept)', async ({ kept, door }) => {
    const w = world({ kept });
    w.provider.script = ['LOST'];
    await ask(w, door, B);
    await w.retrier.end(B);
    await pressBesideA(w, AGAIN);
    for (let presses = 0; presses < 3; presses += 1) {
      await w.sweepFor(20);
      await w.retrier.press(AGAIN);
      expect(await w.row(B)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN', settledAt: null });
    }
    expect(sentOfB(w)).toEqual([700]);
  });

  it.each(cross({ door: 'firstAttempt' as const }, { door: 'sweep' as const }))('with a total, $door, nothing moved: kept for a person, and the press compares and sends ($kept)', async ({ kept, door }) => {
    const w = world({ kept });
    w.provider.back = ELSEWHERE;
    w.provider.script = ['DOWN'];
    await ask(w, door, B);
    await w.retrier.end(B);
    w.provider.sent.length = 0;
    await pressBesideA(w, AGAIN);
    expect(await w.row(B)).toMatchObject({ exhausted: true, nextAt: null, refusal: 'UNKNOWN', refundedBeforeCents: ELSEWHERE });
    await w.sweepFor(60);
    expect(sentOfB(w)).toEqual([]);
    await w.retrier.press(AGAIN);
    expect(sentOfB(w)).toEqual([700]);
    expect(await w.row(B)).toMatchObject({ settledHow: 'REFUNDED' });
  });
});

describe('a part whose ask got no answer, pressed under a new claim while the total is hard to read', () => {
  it.each(cross({}))('a sibling refunded between the check and the claim: kept for a person, and the press compares and sends ($kept)', async ({ kept }) => {
    const w = world({ kept });
    w.provider.back = ELSEWHERE;
    w.provider.script = ['DOWN'];
    await ask(w, 'firstAttempt', B);
    await w.retrier.end(B);
    w.provider.sent.length = 0;
    w.before('saveIf', 1, () => w.processOf(0).firstAttempt(A));
    await w.retrier.press(AGAIN);
    expect(await w.row(A)).toMatchObject({ settledHow: 'REFUNDED' });
    expect(await w.row(B)).toMatchObject({ exhausted: true, nextAt: null, refusal: 'UNKNOWN', refundedBeforeCents: ELSEWHERE });
    await w.sweepFor(60);
    expect(sentOfB(w)).toEqual([]);
    await w.retrier.press(AGAIN);
    expect(sentOfB(w)).toEqual([700]);
  });

  it.each(cross({ answer: 'DOWN' as const, sent: [700, 700] }, { answer: 'LOST' as const, sent: [700] }))(
    'an older sibling adopted since, B answered $answer: held, then sent only if the parts explain the total ($kept)',
    async ({ kept, answer, sent }) => {
      const w = world({ kept });
      await w.ranOut(A, 'LOST');
      w.provider.script = [answer];
      await ask(w, 'firstAttempt', B);
      await w.retrier.end(B);
      w.clock.at += MIN;
      await w.retrier.press(A);
      expect(await w.row(A)).toMatchObject({ settledHow: 'ADOPTED' });
      await w.retrier.press(AGAIN);
      expect(sentOfB(w)).toEqual([700]);
      await w.retrier.press(AGAIN);
      expect(sentOfB(w)).toEqual(sent);
      expect(w.provider.landed).toEqual([1_000, 700]);
    },
  );
});

describe('a part answered "no", pressed under a new claim', () => {
  const answers = cross(...(['NOT_YET', 'REFUSED'] as const).flatMap((answer) => (['firstAttempt', 'sweep'] as const).map((door) => ({ answer, door }))));

  it.each(answers)('$answer, $door, beside a sibling, over money nobody explains: sent once by itself ($kept)', async ({ kept, answer, door }) => {
    const w = world({ kept });
    w.provider.back = ELSEWHERE;
    w.provider.script = [answer];
    await ask(w, door, B);
    await w.retrier.end(B);
    w.provider.sent.length = 0;
    await pressBesideA(w, AGAIN);
    await w.sweepFor(60);
    expect([...w.provider.landed].sort()).toEqual([1_000, 700]);
    expect(await w.row(B)).toMatchObject({ settledHow: 'REFUNDED' });
  });

  it.each(cross({ answer: 'NOT_YET' as const }, { answer: 'REFUSED' as const }))('$answer, then money refunded elsewhere: the whole part is sent ($kept)', async ({ kept, answer }) => {
    const w = world({ kept });
    w.provider.script = [answer];
    await ask(w, 'sweep', B);
    await w.retrier.end(B);
    w.provider.back += ELSEWHERE;
    w.provider.sent.length = 0;
    await w.retrier.press(AGAIN);
    expect(w.provider.sent).toEqual([700]);
  });
});

describe('a part whose claimant died in its read, and whose next reads fail', () => {
  const shapes = cross(...[true, false].flatMap((readBack) => (['firstAttempt', 'sweep'] as const).map((door) => ({ readBack, door }))));

  it.each(shapes)('$door: a press sends it once, over money nobody explains (read back: $readBack, $kept)', async ({ kept, readBack, door }) => {
    const w = world({ readBack, kept });
    w.provider.back = ELSEWHERE;
    await neverReadNorSent(w, door);
    expect(await w.row(B)).toMatchObject({ exhausted: true, refusal: null });
    await w.retrier.press(B);
    await w.retrier.press(B);
    expect(w.provider.sent).toEqual([700]);
  });

  it.each(cross({}))('first asked by a press, nothing stored, no refunded total: a later press sends it once ($kept)', async ({ kept }) => {
    const w = world({ readBack: false, kept });
    await neverReadNorSent(w, 'press');
    await w.retrier.press(B);
    await w.retrier.press(B);
    expect(w.provider.sent).toEqual([700]);
  });

  it.each(cross({}))('first asked by a press, nothing stored, a total with money nobody explains: held ($kept)', async ({ kept }) => {
    const w = world({ kept });
    w.provider.back = ELSEWHERE;
    await neverReadNorSent(w, 'press');
    await w.retrier.press(B);
    expect(w.provider.sent).toEqual([]);
    expect(await w.row(B)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN' });
  });
});

describe('a send refused before it left, with no refunded total to read', () => {
  const before = cross(...(['CREDENTIALS', 'UNSUPPORTED'] as const).flatMap((answer) => (['press', 'sweep'] as const).map((door) => ({ answer, door }))));

  it.each(before)('$answer, $door: still sent, once ($kept)', async ({ kept, answer, door }) => {
    const w = world({ readBack: false, kept });
    w.provider.script = [answer];
    await ask(w, door, B);
    expect(w.provider.sent).toEqual([]);
    w.clock.at += MIN;
    await w.retrier.press(B);
    await w.sweepFor(60);
    await w.retrier.press(B);
    expect(w.provider.sent).toEqual([700]);
  });

  it.each(before)('$answer, $door, after an ask that got no answer: not sent again ($kept)', async ({ kept, answer, door }) => {
    const w = world({ readBack: false, kept });
    w.provider.script = ['LOST'];
    await ask(w, door, B);
    w.provider.script = [answer];
    await w.retrier.press(B);
    await w.sweepFor(60);
    await w.retrier.press(B);
    expect(sentOfB(w)).toEqual([700]);
  });

  it.each(cross({}))('at every attempt of the series, and the connection back: a press sends it, once ($kept)', async ({ kept }) => {
    const w = world({ readBack: false, kept });
    w.provider.script = ['CREDENTIALS', 'CREDENTIALS', 'CREDENTIALS', 'CREDENTIALS'];
    await ask(w, 'sweep', B);
    await w.sweepFor(60);
    expect(await w.row(B)).toMatchObject({ exhausted: true, refusal: null });
    await w.retrier.press(B);
    await w.retrier.press(B);
    expect(w.provider.sent).toEqual([700]);
  });

  it.each(cross({}))('any other error may have come after it left: held for a person ($kept)', async ({ kept }) => {
    const w = world({ readBack: false, kept });
    w.provider.script = ['NOT_CONNECTED'];
    await ask(w, 'sweep', B);
    await w.retrier.press(B);
    await w.sweepFor(60);
    expect(w.provider.sent).toEqual([]);
    expect(await w.row(B)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN' });
  });
});
