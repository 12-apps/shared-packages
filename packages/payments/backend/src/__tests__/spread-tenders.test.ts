import { describe, expect, it } from 'vitest';

// Through the package root on purpose: a host imports it from there.
import { spreadTenders, type SpreadBill, type SpreadBillLegs, type SpreadTender } from '../index';

/** Bills `b0`, `b1`, … of these amounts. */
const billsOf = (...amounts: number[]): SpreadBill[] => amounts.map((amountCents, index) => ({ id: `b${index}`, amountCents }));

const pay = (tender: string, amountCents: number): SpreadTender => ({ tender, amountCents });

/** The spread of an input that must be accepted. */
function spread(bills: SpreadBill[], tenders: SpreadTender[]): SpreadBillLegs[] {
  const result = spreadTenders(bills, tenders);
  if (!result.ok) throw new Error(`refused: ${result.refusal}`);
  return result.bills;
}

const sum = (amounts: number[]): number => amounts.reduce((total, cents) => total + cents, 0);

const billMargins = (spreadBills: SpreadBillLegs[]): number[] =>
  spreadBills.map(({ legs }) => sum(legs.map(({ amountCents }) => amountCents)));

const tenderMargins = (spreadBills: SpreadBillLegs[], tenders: SpreadTender[]): number[] =>
  tenders.map((_, index) =>
    sum(spreadBills.flatMap(({ legs }) => legs.filter((leg) => leg.tenderIndex === index).map((leg) => leg.amountCents))),
  );

describe('spreadTenders: what each bill is paid with', () => {
  it('pays five bills with one cash tender, one leg per bill', () => {
    const amounts = [1200, 3550, 990, 4210, 50];
    expect(spread(billsOf(...amounts), [pay('CASH', 10_000)])).toEqual(
      amounts.map((amountCents, index) => ({ id: `b${index}`, legs: [{ tender: 'CASH', tenderIndex: 0, amountCents }] })),
    );
  });

  it('splits a bill where one tender ends and the next begins', () => {
    const tenders = [pay('PIX', 1500), pay('CREDIT', 2500), pay('CASH', 2000)];
    expect(spread(billsOf(1000, 2000, 3000), tenders)).toEqual([
      { id: 'b0', legs: [{ tender: 'PIX', tenderIndex: 0, amountCents: 1000 }] },
      {
        id: 'b1',
        legs: [
          { tender: 'PIX', tenderIndex: 0, amountCents: 500 },
          { tender: 'CREDIT', tenderIndex: 1, amountCents: 1500 },
        ],
      },
      {
        id: 'b2',
        legs: [
          { tender: 'CREDIT', tenderIndex: 1, amountCents: 1000 },
          { tender: 'CASH', tenderIndex: 2, amountCents: 2000 },
        ],
      },
    ]);
  });

  it('makes no empty leg where a tender ends exactly with a bill', () => {
    expect(spread(billsOf(1000, 2000), [pay('PIX', 1000), pay('CASH', 2000)])).toEqual([
      { id: 'b0', legs: [{ tender: 'PIX', tenderIndex: 0, amountCents: 1000 }] },
      { id: 'b1', legs: [{ tender: 'CASH', tenderIndex: 1, amountCents: 2000 }] },
    ]);
  });

  it('loses and creates no cent over odd amounts', () => {
    const bills = billsOf(3333, 3333, 3334, 1);
    const tenders = [pay('PIX', 3334), pay('CREDIT', 3334), pay('CASH', 3333)];
    const answer = spread(bills, tenders);
    expect(billMargins(answer)).toEqual([3333, 3333, 3334, 1]);
    expect(tenderMargins(answer, tenders)).toEqual([3334, 3334, 3333]);
  });

  it('answers the same input the same way and leaves it untouched', () => {
    const bills = Object.freeze(billsOf(700, 0, 1301).map((bill) => Object.freeze(bill)));
    const tenders = Object.freeze([pay('CASH', 1000), pay('PIX', 1001)].map((tender) => Object.freeze(tender)));
    expect(spreadTenders(bills, tenders)).toEqual(spreadTenders(bills, tenders));
    expect(spreadTenders(bills, tenders).ok).toBe(true);
  });

  it('returns a zero bill with no legs and the others unchanged', () => {
    const tenders = [pay('PIX', 1500), pay('CASH', 500)];
    const [first, zero, last] = spread(billsOf(1000, 0, 1000), tenders);
    expect(zero).toEqual({ id: 'b1', legs: [] });
    expect([first?.legs, last?.legs]).toEqual(spread(billsOf(1000, 1000), tenders).map(({ legs }) => legs));
  });

  it('tells two tenders of the same method apart by their index', () => {
    expect(spread(billsOf(3000), [pay('CREDIT', 1000), pay('CREDIT', 2000)])).toEqual([
      {
        id: 'b0',
        legs: [
          { tender: 'CREDIT', tenderIndex: 0, amountCents: 1000 },
          { tender: 'CREDIT', tenderIndex: 1, amountCents: 2000 },
        ],
      },
    ]);
  });

  it('pays one bill with one tender as one leg of the whole bill', () => {
    expect(spread(billsOf(4590), [pay('DEBIT', 4590)])).toEqual([
      { id: 'b0', legs: [{ tender: 'DEBIT', tenderIndex: 0, amountCents: 4590 }] },
    ]);
  });

  it('accepts no tenders when every bill is zero', () => {
    expect(spreadTenders(billsOf(0, 0), [])).toEqual({ ok: true, bills: [{ id: 'b0', legs: [] }, { id: 'b1', legs: [] }] });
  });

  it('spreads a total at the largest exact number of cents', () => {
    const tenders = [pay('PIX', 1), pay('CASH', Number.MAX_SAFE_INTEGER - 1)];
    const answer = spread(billsOf(Number.MAX_SAFE_INTEGER - 2, 2), tenders);
    expect(billMargins(answer)).toEqual([Number.MAX_SAFE_INTEGER - 2, 2]);
    expect(tenderMargins(answer, tenders)).toEqual([1, Number.MAX_SAFE_INTEGER - 1]);
  });
});

/** A small linear congruential generator: the same seed builds the same table on every run. */
function* fractionsFrom(seed: number): Generator<number, never> {
  const after = (state: number): number => (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
  for (let state = after(seed); ; state = after(state)) yield state / 2 ** 32;
}

/** `total` cents cut into parts of at least one cent, at up to `cuts` places. */
function cutInto(total: number, cuts: number, next: (below: number) => number): number[] {
  const places = new Set(Array.from({ length: cuts }, () => 1 + next(total - 1)));
  const edges = [0, ...[...places].sort((a, b) => a - b), total];
  return edges.slice(1).map((edge, index) => edge - (edges[index] ?? 0));
}

const fractions = fractionsFrom(8072);
const next = (below: number): number => Math.floor(fractions.next().value * below);
const METHODS = ['CASH', 'PIX', 'DEBIT', 'CREDIT'];
const GENERATED = Array.from({ length: 300 }, (_, row) => {
  // Small totals on every other row, so that borders often fall on the same cent.
  const total = 2 + next(row % 2 === 0 ? 20 : 500_000);
  const amounts = cutInto(total, next(12), next).flatMap((cents) => (next(6) === 0 ? [0, cents] : [cents]));
  const tenders = cutInto(total, next(6), next).map((cents) => pay(METHODS[next(METHODS.length)] ?? 'CASH', cents));
  return { row, bills: billsOf(...amounts), tenders };
});

describe('spreadTenders: over a generated table', () => {
  it.each(GENERATED)('row $row adds up on both sides, in order, in at most N + M - 1 legs', ({ bills, tenders }) => {
    const answer = spread(bills, tenders);
    const legs = answer.flatMap((bill) => bill.legs);
    expect(answer.map(({ id }) => id)).toEqual(bills.map(({ id }) => id));
    expect(billMargins(answer)).toEqual(bills.map(({ amountCents }) => amountCents));
    expect(tenderMargins(answer, tenders)).toEqual(tenders.map(({ amountCents }) => amountCents));
    expect(legs.every(({ amountCents }) => Number.isSafeInteger(amountCents) && amountCents > 0)).toBe(true);
    expect(legs.map(({ tender }) => tender)).toEqual(legs.map(({ tenderIndex }) => tenders[tenderIndex]?.tender));
    expect(legs.map(({ tenderIndex }) => tenderIndex)).toEqual(legs.map(({ tenderIndex }) => tenderIndex).sort((a, b) => a - b));
    expect(legs.length).toBeLessThanOrEqual(bills.length + tenders.length - 1);
  });
});

describe('spreadTenders: with two faults, the first check in the documented order answers', () => {
  it.each([
    ['no bills, before a bad tender', [], [pay('CASH', -1)], 'NO_BILLS'],
    ['the same bill twice, before a bad bill', [{ id: 'a', amountCents: 100 }, { id: 'a', amountCents: -1 }], [pay('CASH', 100)], 'DUPLICATE_BILL'],
    ['a bad bill, before a bad tender', billsOf(-1), [pay('CASH', -1)], 'INVALID_BILL_AMOUNT'],
    ['a bad tender, before a tender of zero', billsOf(100), [pay('CASH', 0), pay('PIX', -1)], 'INVALID_TENDER_AMOUNT'],
    ['a tender of zero, before a short payment', billsOf(100), [pay('CASH', 0)], 'ZERO_TENDER'],
    ['a tender of zero, before a payment above', billsOf(100), [pay('CASH', 200), pay('PIX', 0)], 'ZERO_TENDER'],
  ])('%s', (_, bills, tenders, refusal) => {
    expect(spreadTenders(bills, tenders)).toEqual({ ok: false, refusal });
  });
});

describe('spreadTenders: what it refuses, with nothing spread', () => {
  const INVALID = [-1, 10.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN, Number.POSITIVE_INFINITY];

  it.each([
    ['no bills', [], [pay('CASH', 100)], 'NO_BILLS'],
    ['no bills and no tenders', [], [], 'NO_BILLS'],
    ['the same bill twice', [{ id: 'a', amountCents: 100 }, { id: 'a', amountCents: 200 }], [pay('CASH', 300)], 'DUPLICATE_BILL'],
    ['a tender of zero', billsOf(100), [pay('CASH', 100), pay('PIX', 0)], 'ZERO_TENDER'],
    ['tenders one cent below', billsOf(100, 200), [pay('CASH', 299)], 'TENDERS_BELOW_TOTAL'],
    ['no tenders for a bill above zero', billsOf(0, 1), [], 'TENDERS_BELOW_TOTAL'],
    ['tenders one cent above', billsOf(100, 200), [pay('CASH', 301)], 'TENDERS_ABOVE_TOTAL'],
    ['a tender when every bill is zero', billsOf(0), [pay('CASH', 1)], 'TENDERS_ABOVE_TOTAL'],
  ])('%s', (_, bills, tenders, refusal) => {
    expect(spreadTenders(bills, tenders)).toEqual({ ok: false, refusal });
  });

  it.each(INVALID)('a bill of %d', (amountCents) => {
    expect(spreadTenders(billsOf(100, amountCents), [pay('CASH', 100)])).toEqual({ ok: false, refusal: 'INVALID_BILL_AMOUNT' });
  });

  it.each(INVALID)('a tender of %d', (amountCents) => {
    expect(spreadTenders(billsOf(100), [pay('CASH', 100), pay('PIX', amountCents)])).toEqual({
      ok: false,
      refusal: 'INVALID_TENDER_AMOUNT',
    });
  });

  it('amounts that are each exact but whose sum is not', () => {
    const most = Number.MAX_SAFE_INTEGER;
    // 2^53 and 2^53 + 1 are the same number: unchecked, these two totals would compare equal.
    expect(spreadTenders(billsOf(most, 1), [pay('CASH', most), pay('PIX', 2)])).toEqual({ ok: false, refusal: 'INVALID_BILL_AMOUNT' });
    expect(spreadTenders(billsOf(most), [pay('CASH', most), pay('PIX', 1)])).toEqual({ ok: false, refusal: 'INVALID_TENDER_AMOUNT' });
  });
});
