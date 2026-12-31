import { describe, expect, it } from 'vitest';
import { fencedOff, type PartTurn } from '../core/refund-series-part';
import type { RefundSeriesKey, RefundSeriesRow } from '../core/refund-series-store';
import { keyOf, PART, SEC, world, type StoreKind } from './refund-first-world';

/**
 * FUT-8466: telling the host of a paid part writes that part's row, and moves no money. A sibling between its first
 * check and its send goes on; one whose sibling settled, started over or ran out meanwhile still gives way.
 */
const OTHER = keyOf('problem-report:2', 2_000);
type World = ReturnType<typeof world>;

async function partPaid(kind: StoreKind): Promise<World> {
  const fresh = world(kind);
  await fresh.live.firstAttempt(PART);
  fresh.later(SEC);
  return fresh;
}
/** OTHER asked with no answer until its series ran out: only a person asks it again. */
async function otherRanOut(at: World): Promise<void> {
  at.script(OTHER, 'DOWN', 'DOWN', 'DOWN', 'DOWN');
  await at.live.firstAttempt(OTHER);
  await at.sweepFor(30);
  if (!(await at.stored(OTHER))?.exhausted) throw new Error(`it did not run out: ${JSON.stringify(await at.stored(OTHER))}`);
}

describe.each(['memory', 'prisma'] as const)('a paid part is pressed beside its sibling (%s store)', (kind) => {
  it('the sibling between its first check and its send is refunded', async () => {
    const sim = await partPaid(kind);
    const other = sim.start((retrier) => retrier.firstAttempt(OTHER));
    await other.step(3);
    await sim.live.press(PART);
    await other.finish();
    expect((await sim.stored(OTHER))?.settledHow).toBe('REFUNDED');
  });

  it.each([
    ['asked for the first time', async () => undefined, (key: RefundSeriesKey) => (retrier: World['live']) => retrier.firstAttempt(key)],
    ['pressed after it ran out', otherRanOut, (key: RefundSeriesKey) => (retrier: World['live']) => retrier.press(key)],
  ] as const)('the sibling %s: refunded once, wherever the press comes', async (_name, reach, act) => {
    for (let stop = 0; ; stop += 1) {
      const both = await partPaid(kind);
      await reach(both);
      const landed = both.landed.length;
      const other = both.start(act(OTHER));
      const more = await other.step(stop);
      await both.live.press(PART);
      await other.finish();
      expect([stop, (await both.stored(OTHER))?.settledHow, both.landed.slice(landed)]).toEqual([stop, 'REFUNDED', [2_000]]);
      if (!more) break;
    }
  });
});

const AT = '2026-12-23T15:00:00.000Z';
const LATER = '2026-12-23T15:00:01.000Z';
const row = (more: Partial<RefundSeriesRow>): RefundSeriesRow => ({
  ...PART,
  amountCents: 1_000,
  cause: 'test',
  id: 'row-1',
  version: 3,
  series: 1,
  attempt: 1,
  nextAt: null,
  claimedAt: null,
  exhausted: false,
  refusal: null,
  reported: false,
  settledAt: AT,
  settledHow: 'REFUNDED',
  refundedBeforeCents: null,
  refundedBeforeAt: null,
  lastSentCents: 1_000,
  ...more,
});
const open = { settledAt: null, settledHow: null } as const;
/** What the sibling is told of a part it saw as `known` at its first check and finds as `now` before its send. */
const holds = (known: RefundSeriesRow | null, now: Partial<RefundSeriesRow>): boolean => {
  const turn: PartTurn = { before: null, stored: null, siblings: known ? [known] : [] };
  return fencedOff(turn, [row({ version: 5, ...now })]).length === 1;
};

describe('a part written since its sibling looked first', () => {
  it.each<[string, RefundSeriesRow | null, Partial<RefundSeriesRow>]>([
    ['was not there', null, {}],
    ['was open, and settled', row(open), {}],
    ['was open, and ran out', row(open), { ...open, exhausted: true }],
    ['was settled, started over and settled again', row({}), { settledAt: LATER }],
    ['was settled, and another claim of it settled in the same instant', row({}), { boundTo: 'a later cancel' }],
    ['was settled, started over and ran out', row({}), { ...open, exhausted: true, boundTo: 'a later cancel' }],
    ['was settled by hand, and reopened', row({ settledHow: 'BY_HAND' }), { ...open, exhausted: true }],
    ['was settled by hand, reopened and settled by hand in the same instant', row({ settledHow: 'BY_HAND' }), { settledHow: 'BY_HAND' }],
    ['was ended by an undo, and settled in the same instant', row({ settledHow: 'ENDED' }), {}],
    ['was ended by an undo, and written with a late answer', row({ settledHow: 'ENDED' }), { settledHow: 'ENDED' }],
  ])('%s: the sibling gives way', (_name, known, now) => {
    expect(holds(known, now)).toBe(true);
  });

  it.each<[string, Partial<RefundSeriesRow>]>([
    ['is being told', { claimedAt: LATER }],
    ['was told', {}],
  ])('its money was back already, and its host %s: the sibling goes on', (_name, now) => {
    expect(holds(row({}), now)).toBe(false);
  });
});
