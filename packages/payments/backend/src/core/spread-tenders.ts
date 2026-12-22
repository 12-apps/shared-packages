/**
 * ONE PAYMENT OVER SEVERAL BILLS (FUT-8072): which part of each tender pays
 * each bill. Pure arithmetic, no I/O; the whole answer is decided before the
 * host writes anything.
 *
 * It is a waterfall, in the order given: the first tender pays the first bill,
 * and whatever either has left goes on to the next. Lay the bills end to end
 * and the tenders end to end over the same line of cents, and a leg is where a
 * tender overlaps a bill. So the same input always gives the same legs, a
 * bill's legs add up to the bill, a tender's legs add up to the tender, and
 * N bills with M tenders take at most N + M - 1 legs.
 *
 * Tenders arrive NET: change was already taken off by the caller. A total that
 * does not match is refused, never turned into change.
 */

/** One bill to pay: the host's id for it and what it still owes. */
export interface SpreadBill {
  id: string;
  /** Whole cents; zero for a bill with nothing left to pay. */
  amountCents: number;
}

/** One tender of the payment, net of change. The same `tender` may come twice (two cards). */
export interface SpreadTender<T extends string = string> {
  tender: T;
  /** Whole cents, at least one. */
  amountCents: number;
}

/** The part of one tender that pays one bill. */
export interface SpreadLeg<T extends string = string> extends SpreadTender<T> {
  /** The tender's place in the input: what tells two tenders of the same method apart. */
  tenderIndex: number;
}

/** A bill and the legs that pay it, in tender order; none for a bill of zero. */
export interface SpreadBillLegs<T extends string = string> {
  id: string;
  legs: SpreadLeg<T>[];
}

/**
 * Why nothing was spread — codes a host maps to its own copy, checked in this order.
 *
 * - `NO_BILLS`: the list of bills is empty.
 * - `DUPLICATE_BILL`: two bills carry the same id.
 * - `INVALID_BILL_AMOUNT`: a bill, or the bills' sum, is not whole, non-negative, safe cents.
 * - `INVALID_TENDER_AMOUNT`: the same, of a tender or the tenders' sum.
 * - `ZERO_TENDER`: a tender carries nothing.
 * - `TENDERS_BELOW_TOTAL`: the tenders leave part of the bills unpaid.
 * - `TENDERS_ABOVE_TOTAL`: the tenders pass the bills.
 */
export type SpreadTendersRefusal =
  | 'NO_BILLS'
  | 'DUPLICATE_BILL'
  | 'INVALID_BILL_AMOUNT'
  | 'INVALID_TENDER_AMOUNT'
  | 'ZERO_TENDER'
  | 'TENDERS_BELOW_TOTAL'
  | 'TENDERS_ABOVE_TOTAL';

/** Every bill in the order given, or the refusal and nothing else. */
export type SpreadTendersResult<T extends string = string> =
  | { ok: true; bills: SpreadBillLegs<T>[] }
  | { ok: false; refusal: SpreadTendersRefusal };

interface Amount {
  amountCents: number;
}

const isCents = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;

const sumOf = (amounts: readonly Amount[]): number => amounts.reduce((sum, { amountCents }) => sum + amountCents, 0);

/** Each amount whole cents, and their sum still exact: past the safe range two different totals can compare equal. */
const areCents = (amounts: readonly Amount[]): boolean =>
  amounts.every(({ amountCents }) => isCents(amountCents)) && isCents(sumOf(amounts));

function refusalOf(bills: readonly SpreadBill[], tenders: readonly SpreadTender[]): SpreadTendersRefusal | null {
  if (bills.length === 0) return 'NO_BILLS';
  if (new Set(bills.map(({ id }) => id)).size < bills.length) return 'DUPLICATE_BILL';
  if (!areCents(bills)) return 'INVALID_BILL_AMOUNT';
  if (!areCents(tenders)) return 'INVALID_TENDER_AMOUNT';
  if (tenders.some(({ amountCents }) => amountCents === 0)) return 'ZERO_TENDER';
  const missingCents = sumOf(bills) - sumOf(tenders);
  if (missingCents > 0) return 'TENDERS_BELOW_TOTAL';
  return missingCents < 0 ? 'TENDERS_ABOVE_TOTAL' : null;
}

/** Each amount as the stretch of cents it covers, laid end to end from zero. */
function laidEndToEnd<A extends Amount>(amounts: readonly A[]): { item: A; from: number; to: number }[] {
  let end = 0;
  return amounts.map((item) => {
    const from = end;
    end += item.amountCents;
    return { item, from, to: end };
  });
}

/** Spread one payment's tenders over the bills it pays. See the module header for the rule. */
export function spreadTenders<T extends string>(
  bills: readonly SpreadBill[],
  tenders: readonly SpreadTender<T>[],
): SpreadTendersResult<T> {
  const refusal = refusalOf(bills, tenders);
  if (refusal !== null) return { ok: false, refusal };
  const paying = laidEndToEnd(tenders);
  return {
    ok: true,
    bills: laidEndToEnd(bills).map((bill) => ({
      id: bill.item.id,
      legs: paying.flatMap(({ item, from, to }, tenderIndex) => {
        const amountCents = Math.min(bill.to, to) - Math.max(bill.from, from);
        return amountCents > 0 ? [{ tender: item.tender, tenderIndex, amountCents }] : [];
      }),
    })),
  };
}
