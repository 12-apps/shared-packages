import { describe, expect, it, vi } from 'vitest';

import { chargeStillFree, refundRowsOfCharge } from '../index';
import type { RefundSeriesRow } from '../core/refund-series-store';
import type { ChargeSnapshot } from '../core/types';
import { createMemoryRefundRetryStore } from '../memory';
import { createPrismaRefundRetryStore } from '../prisma/refund-retry-store';
import { MIN, part, refundTable, T0 } from './refund-part-world';

/** FUT-9338: one answer to how much of a charge can still go back, from the stored snapshot and the charge's refund rows. */

const CAPTURE = 7_100;
const iso = (minutes: number) => new Date(T0 + minutes * MIN).toISOString();
const money = (amountCents: number) => ({ amountCents, currency: 'BRL' as const });

const row = (subject: string, amountCents: number | null, over: Partial<RefundSeriesRow> = {}): RefundSeriesRow => ({
  ...part(subject, amountCents),
  cause: null,
  amountCents,
  id: subject,
  version: 1,
  series: 1,
  attempt: 1,
  nextAt: null,
  claimedAt: null,
  exhausted: false,
  refusal: null,
  reported: false,
  settledAt: null,
  settledHow: null,
  refundedBeforeCents: null,
  refundedBeforeAt: null,
  lastSentCents: null,
  ...over,
});

const charge = (over: Partial<ChargeSnapshot> = {}): ChargeSnapshot => ({
  provider: 'pagbank',
  providerChargeId: 'CHAR_1',
  status: 'PAID',
  amount: money(CAPTURE),
  method: 'CARD',
  ...over,
});
/** The snapshot of a provider that reports its refunded total: `cents` of it. */
const told = (cents: number, over: Partial<ChargeSnapshot> = {}) =>
  charge({ status: cents > 0 ? 'PARTIALLY_REFUNDED' : 'PAID', refundedAmount: money(cents), ...over });
const named = (id: string, cents: number, state: 'PENDING' | 'RETURNED' = 'RETURNED') => ({ id, cents, state, told: true });

const figures = (returnedCents: number, onTheWayCents: number, reasons: string[] = []) => ({
  capturedCents: CAPTURE,
  returnedCents,
  onTheWayCents,
  freeCents: CAPTURE - returnedCents - onTheWayCents,
  unknown: reasons.length > 0,
  reasons,
});
const UNANSWERED = 'SENT_UNANSWERED';
const UNEXPLAINED = 'RETURNED_UNEXPLAINED';

const settled = (settledHow: RefundSeriesRow['settledHow'], over: Partial<RefundSeriesRow> = {}) => ({ settledAt: iso(5), settledHow, ...over });
const asked = { refusal: 'UNKNOWN' as const, lastSentCents: 1_000 };
const read = { refundedBeforeCents: 0, refundedBeforeAt: iso(1) };

type Where = 'BACK' | 'WAY' | 'NONE';
/** Every state a row can be in: where its money is, and whether a send of it is still unanswered. */
const STATES: { name: string; over: Partial<RefundSeriesRow>; where: Where; blind?: boolean; always?: boolean; hand?: boolean }[] = [
  { name: 'reserved, nothing sent', over: { attempt: 0, nextAt: iso(0) }, where: 'WAY' },
  { name: 'claimed, before its send', over: { claimedAt: iso(0), nextAt: iso(2) }, where: 'WAY' },
  { name: 'given back to a sibling', over: { attempt: 0, nextAt: iso(3) }, where: 'WAY' },
  { name: 'told "not yet", another attempt due', over: { refusal: 'NOT_YET', of: 3, nextAt: iso(3) }, where: 'WAY' },
  { name: 'on the wire', over: { ...asked, claimedAt: iso(0), nextAt: iso(2) }, where: 'WAY', blind: true },
  { name: 'sent with no answer, another attempt due', over: { ...asked, of: 4, nextAt: iso(3) }, where: 'WAY', blind: true },
  { name: 'sent with no answer, out of attempts', over: { ...asked, exhausted: true }, where: 'WAY', blind: true },
  { name: 'refused', over: { refusal: 'REFUSED', exhausted: true, lastSentCents: 1_000 }, where: 'NONE' },
  { name: '"not yet" to the last attempt', over: { refusal: 'NOT_YET', exhausted: true, lastSentCents: 1_000 }, where: 'NONE' },
  { name: 'pending for a person, never sent', over: { exhausted: true, lastSentCents: 0 }, where: 'NONE' },
  { name: 'refused, then pressed: claimed again', over: { refusal: 'REFUSED', exhausted: true, claimedAt: iso(0) }, where: 'WAY' },
  { name: 'an older ask still open, held for a person', over: { exhausted: true, lastSentCents: -1 }, where: 'WAY', blind: true },
  { name: 'refunded', over: settled('REFUNDED', { lastSentCents: 1_000 }), where: 'BACK' },
  { name: 'adopted', over: settled('ADOPTED'), where: 'BACK' },
  { name: 'paid, its host still to be told (nextAt)', over: settled('REFUNDED', { nextAt: iso(6) }), where: 'BACK' },
  { name: 'paid, its host being told (claimedAt)', over: settled('REFUNDED', { claimedAt: iso(6), nextAt: iso(8) }), where: 'BACK' },
  { name: 'settled by hand', over: settled('BY_HAND', { refusal: 'REFUSED' }), where: 'BACK', hand: true },
  { name: 'ended by an undo, never sent', over: settled('ENDED'), where: 'NONE' },
  { name: 'ended by an undo, refused before', over: settled('ENDED', { refusal: 'REFUSED' }), where: 'NONE' },
  { name: 'ended by an undo while a send had no answer', over: settled('ENDED', asked), where: 'WAY', always: true },
];
const SIZES = [
  { size: 'part', amount: 1_000, counts: 1_000 },
  { size: 'whole', amount: null, counts: CAPTURE },
] as const;
const CASES = STATES.flatMap((state) => SIZES.map((size) => ({ ...state, ...size })));

const placed = (where: Where, cents: number): [number, number] => (where === 'BACK' ? [cents, 0] : where === 'WAY' ? [0, cents] : [0, 0]);

describe('chargeStillFree: one row', () => {
  it.each(CASES)('$size, $name: the provider reports no total', ({ amount, counts, over, where, blind, always }) => {
    const [back, way] = placed(where, counts);
    expect(chargeStillFree(charge(), [row('a', amount, over)])).toEqual(figures(back, way, blind || always ? [UNANSWERED] : []));
  });

  it.each(CASES)('$size, $name: a total read before the row moved', ({ amount, counts, over, where, always }) => {
    const [back, way] = placed(where, counts);
    expect(chargeStillFree(told(0), [row('a', amount, { ...over, ...read })])).toEqual(figures(back, way, always ? [UNANSWERED] : []));
  });

  it.each(CASES.filter(({ where, blind, always }) => where === 'BACK' || blind || always))(
    '$size, $name: a total read after its money landed counts it once, as returned',
    ({ amount, counts, over, always }) => {
      const status = amount === null ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
      expect(chargeStillFree(told(counts, { status }), [row('a', amount, { ...over, ...read })])).toEqual(figures(counts, 0, always ? [UNANSWERED] : []));
    },
  );

  it.each(CASES.filter(({ where }) => where === 'NONE'))('$size, $name: the money landed all the same, so it counts, and is unexplained', ({ amount, over }) => {
    expect(chargeStillFree(told(1_000), [row('a', amount, over)])).toEqual(figures(1_000, 0, [UNEXPLAINED]));
  });

  it('a part with no answer and no baseline is unknown even beside a total: that total may be our own record', () => {
    expect(chargeStillFree(told(0), [row('a', 1_000, { ...asked, exhausted: true })])).toEqual(figures(0, 1_000, [UNANSWERED]));
  });

  it('a part settled by hand whose send had no answer may have left twice: both count', () => {
    const both = row('a', 1_000, settled('BY_HAND', { ...asked, ...read }));
    expect(chargeStillFree(charge(), [both])).toEqual(figures(1_000, 1_000, [UNANSWERED]));
    expect(chargeStillFree(told(1_000), [both])).toEqual(figures(1_000, 1_000, [UNANSWERED]));
  });
});

describe('chargeStillFree: none and several rows', () => {
  const back = row('a', 1_000, settled('REFUNDED', read));
  const waits = row('b', 700, { attempt: 0, nextAt: iso(9) });
  const hand = row('c', 300, settled('BY_HAND'));
  const no = row('d', 5_000, { refusal: 'REFUSED', exhausted: true });

  it('no row: all of it, whether the provider says nothing went back or cannot say', () => {
    expect(chargeStillFree(charge(), [])).toEqual(figures(0, 0));
    expect(chargeStillFree(told(0), [])).toEqual(figures(0, 0));
  });

  it('card 7100, 3200 handed back by hand outside this package: freeCents still reads 7100, so the host takes the lower', () => {
    expect(chargeStillFree(charge(), []).freeCents).toBe(7_100);
  });

  it.each([
    ['no total', charge()],
    ['a total older than every row', told(0)],
    ['a total with the refunded part', told(1_000)],
    ['a total with the hand return, made in the panel', told(1_300)],
  ])('parts add up, a refused one does not: %s', (_name, snapshot) => {
    expect(chargeStillFree(snapshot, [back, waits, hand, no])).toEqual(figures(1_300, 700));
  });

  it('a whole refund on its way takes what the parts leave', () => {
    expect(chargeStillFree(charge(), [back, row('order', null, { attempt: 0, nextAt: iso(9) })])).toEqual(figures(1_000, 6_100));
  });

  it('a part larger than what is left takes only what is left', () => {
    expect(chargeStillFree(charge(), [back, row('b', 7_000, { attempt: 0, nextAt: iso(9) })])).toEqual(figures(1_000, 6_100));
    expect(chargeStillFree(charge(), [back, row('b', 7_000, settled('BY_HAND'))])).toEqual(figures(CAPTURE, 0));
  });

  it('rows of another charge count nothing', () => {
    const others = [{ ...back, providerChargeId: 'CHAR_2' }, { ...waits, provider: 'other' }];
    expect(chargeStillFree(charge(), others)).toEqual(figures(0, 0));
  });

  it.each(['PENDING', 'AUTHORIZED', 'DECLINED', 'CANCELED', 'EXPIRED'] as const)('a %s charge captured nothing', (status) => {
    expect(chargeStillFree(charge({ status }), [waits])).toEqual({ ...figures(0, 0), capturedCents: 0, freeCents: 0 });
  });

  it('a charge the provider says is refunded has nothing left, with or without a figure', () => {
    expect(chargeStillFree(charge({ status: 'REFUNDED' }), [])).toEqual(figures(CAPTURE, 0, [UNEXPLAINED]));
    expect(chargeStillFree(charge({ status: 'REFUNDED' }), [row('order', null, settled('REFUNDED'))])).toEqual(figures(CAPTURE, 0));
  });
});

describe('chargeStillFree: the snapshot\'s own parts', () => {
  const back = row('a', 1_000, settled('REFUNDED'));

  it('a returned part and the row that asked for it count once', () => {
    const snapshot = told(1_000, { refundParts: [named('r1', 1_000)] });
    expect(chargeStillFree(snapshot, [back])).toEqual(figures(1_000, 0));
  });

  it('a part still on its way and the row that asked for it count once', () => {
    const snapshot = charge({ refundParts: [named('r1', 1_000, 'PENDING')] });
    expect(chargeStillFree(snapshot, [row('a', 1_000, { ...asked, exhausted: true })])).toEqual(figures(0, 1_000, [UNANSWERED]));
    expect(chargeStillFree(snapshot, [back])).toEqual(figures(1_000, 0));
  });

  it('a part no row asked for is beside the rows, and unexplained', () => {
    const snapshot = told(1_400, { refundParts: [named('r1', 1_000), named('x', 400)] });
    expect(chargeStillFree(snapshot, [back])).toEqual(figures(1_400, 0, [UNEXPLAINED]));
  });

  it('a part no row asked for, still on its way, is on its way', () => {
    const snapshot = charge({ refundedAmount: money(400), refundParts: [named('x', 400, 'PENDING')] });
    expect(chargeStillFree(snapshot, [back])).toEqual(figures(1_000, 400, [UNEXPLAINED]));
  });

  it('a total that holds only a part still on its way has nothing back yet', () => {
    const snapshot = told(400, { refundParts: [named('x', 400, 'PENDING')] });
    expect(chargeStillFree(snapshot, [])).toEqual(figures(0, 400, [UNEXPLAINED]));
  });

  it('a returned part is back even while its row waits for an answer and no total is told', () => {
    const snapshot = charge({ refundParts: [named('r1', 1_000)] });
    expect(chargeStillFree(snapshot, [row('a', 1_000, { ...asked, exhausted: true })])).toEqual(figures(1_000, 0, [UNANSWERED]));
  });

  it('a refused row beside an unknown part of the same amount does not explain it', () => {
    const snapshot = told(1_000, { refundParts: [named('x', 1_000)] });
    expect(chargeStillFree(snapshot, [row('a', 1_000, { refusal: 'REFUSED', exhausted: true })])).toEqual(figures(1_000, 0, [UNEXPLAINED]));
  });

  it('a part whose last send asked only the rest explains the rest that was already gone', () => {
    const snapshot = told(1_000, { refundParts: [named('r1', 600)] });
    expect(chargeStillFree(snapshot, [{ ...back, lastSentCents: 600 }])).toEqual(figures(1_000, 0));
  });

  it('a part that may be another one counts as its own', () => {
    const snapshot = told(1_000, { refundParts: [named('r1', 1_000), { id: null, cents: 1_000, state: 'RETURNED', told: false, uncertain: true }] });
    expect(chargeStillFree(snapshot, [back])).toEqual(figures(2_000, 0, [UNEXPLAINED]));
  });
});

describe('chargeStillFree: a total the rows do not explain', () => {
  it('a total no row explains, read maybe before the row landed: both count', () => {
    expect(chargeStillFree(told(400), [row('a', 1_000, settled('REFUNDED'))])).toEqual(figures(1_400, 0, [UNEXPLAINED]));
  });

  it('a paid charge\'s total is money on its way', () => {
    expect(chargeStillFree(charge({ refundedAmount: money(400) }), [])).toEqual(figures(0, 400, [UNEXPLAINED]));
  });

  it('a baseline shows what the older snapshot does not: money gone before the part, by another hand', () => {
    const back = row('a', 1_000, settled('REFUNDED', { refundedBeforeCents: 1_000, refundedBeforeAt: iso(1) }));
    expect(chargeStillFree(told(1_000), [back])).toEqual(figures(2_000, 0, [UNEXPLAINED]));
  });

  it('a baseline that is a sibling already back is explained', () => {
    const first = row('a', 1_000, settled('REFUNDED', read));
    const second = row('b', 700, { attempt: 2, nextAt: iso(20), refundedBeforeCents: 1_000, refundedBeforeAt: iso(9), ...asked, lastSentCents: 700 });
    expect(chargeStillFree(told(0), [first, second])).toEqual(figures(1_000, 700));
  });

  it('a sibling first asked after the baseline cannot explain it', () => {
    const first = row('a', 700, settled('REFUNDED', { refundedBeforeCents: 1_000, refundedBeforeAt: iso(1) }));
    const later = row('b', 1_000, { ...settled('REFUNDED'), settledAt: iso(12), refundedBeforeCents: 700, refundedBeforeAt: iso(9) });
    expect(chargeStillFree(told(0), [first, later])).toEqual(figures(2_700, 0, [UNEXPLAINED]));
  });

  it('of an unexplained baseline, a sibling settled before it is taken out', () => {
    const first = row('a', 1_000, settled('REFUNDED', read));
    const second = row('b', 700, { ...settled('REFUNDED'), settledAt: iso(12), refundedBeforeCents: 1_400, refundedBeforeAt: iso(9) });
    expect(chargeStillFree(told(0), [first, second])).toEqual(figures(2_100, 0, [UNEXPLAINED]));
  });

  it('of an unexplained baseline, a sibling settled after it is not taken out', () => {
    const first = row('a', 1_000, { ...settled('REFUNDED', read), settledAt: iso(12) });
    const second = row('b', 700, { attempt: 0, nextAt: iso(20), refundedBeforeCents: 400, refundedBeforeAt: iso(9) });
    expect(chargeStillFree(told(0), [first, second])).toEqual(figures(1_400, 700, [UNEXPLAINED]));
  });

  it('a refused sibling does not explain a baseline of its amount', () => {
    const refused = row('a', 1_000, { ...read, refusal: 'REFUSED', exhausted: true });
    const second = row('b', 700, settled('REFUNDED', { refundedBeforeCents: 1_000, refundedBeforeAt: iso(3) }));
    expect(chargeStillFree(told(0), [refused, second])).toEqual(figures(1_700, 0, [UNEXPLAINED]));
  });

  it('a whole sibling explains any baseline', () => {
    const whole = row('a', null, settled('REFUNDED', read));
    const second = row('b', 700, { ...settled('ADOPTED'), settledAt: iso(12), refundedBeforeCents: CAPTURE, refundedBeforeAt: iso(9) });
    expect(chargeStillFree(told(0), [whole, second])).toEqual(figures(CAPTURE, 0));
  });
});

describe('refundRowsOfCharge', () => {
  const key = { merchant: part('a', 1).merchant, reference: 'ref-1', providerChargeId: 'CHAR_1' };
  const stores = {
    memory: () => {
      const store = createMemoryRefundRetryStore();
      return { store, reads: vi.spyOn(store, 'findByReference') };
    },
    prisma: () => {
      const table = refundTable();
      return { store: createPrismaRefundRetryStore(table), reads: vi.spyOn(table, 'findMany') };
    },
  };

  it.each(['memory', 'prisma'] as const)('%s: every row of the one charge, settled or not, in one statement', async (kind) => {
    const { store, reads } = stores[kind]();
    await store.insert(row('a', 1_000, { nextAt: iso(0) }));
    await store.insert(row('b', 700, settled('REFUNDED', { nextAt: iso(6) })));
    await store.insert({ ...row('c', 300), providerChargeId: 'CHAR_2' });
    reads.mockClear();
    const rows = await refundRowsOfCharge(store, key);
    expect(rows.map(({ subject }) => subject).sort()).toEqual(['a', 'b']);
    expect(reads).toHaveBeenCalledTimes(1);
    expect(chargeStillFree(charge(), rows)).toEqual(figures(700, 1_000));
  });
});
