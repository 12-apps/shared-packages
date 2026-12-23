import type { ChargeSnapshot, RefundSnapshot } from '../core/types';
import { positiveCents, type StoneCharge } from './stone-orders';

/**
 * Which refund a Pagar.me charge is telling us about (FUT-8477).
 *
 * The charge names no refund list, only `canceled_amount`, and no document says
 * whether that is the total so far or the last refund alone. The operation it
 * carries (`last_transaction`) has an id and an amount of its own, which is how
 * Pagar.me's own e-commerce module tells one refund from another. So the
 * operation is the part when it can be one, and `canceled_amount` is only ever
 * a figure the total cannot be below.
 */

interface StoneRefundOperation {
  id: string;
  cents: number;
  /** The money is back, as opposed to asked for. */
  settled: boolean;
}

const SETTLED_OPERATIONS = new Set(['refunded', 'partial_refunded', 'voided', 'partial_voided']);

/**
 * The refund operation on the charge, or null when what it carries is not one:
 * the payment itself, or an amount above what the charge says was returned.
 */
export function refundOperation(charge: StoneCharge | undefined): StoneRefundOperation | null {
  const operation = charge?.last_transaction;
  if (operation?.operation_type !== 'cancel' || !operation.id) return null;
  const cents = positiveCents(operation.amount);
  // No `canceled_amount` is nothing returned: no operation fits under it.
  if (cents === null || cents > (positiveCents(charge?.canceled_amount) ?? 0)) return null;
  return { id: operation.id, cents, settled: SETTLED_OPERATIONS.has(operation.status ?? '') };
}

const FAILED_OPERATIONS = new Set(['failed', 'not_authorized', 'with_error']);

/**
 * What a status read shows gone. Never a `refundedAmount`: that one is an exact
 * total, and a refund would be read back as landed or not on a guess.
 */
export function goneOnRead(charge: StoneCharge | undefined): Pick<ChargeSnapshot, 'returnedAtLeast'> {
  const cents = positiveCents(charge?.canceled_amount);
  if (cents === null) return {};
  const operation = FAILED_OPERATIONS.has(charge?.last_transaction?.status ?? '') ? null : refundOperation(charge);
  return { returnedAtLeast: { cents, ...(operation ? { refund: { id: operation.id, cents: operation.cents } } : {}) } };
}

/** What the charge says about how much of it a part covers. */
export function partCoverage(
  charge: StoneCharge | undefined,
): Pick<RefundSnapshot, 'coverage' | 'capturedCents' | 'returnedAtLeastCents'> {
  const captured = positiveCents(charge?.paid_amount);
  const canceled = positiveCents(charge?.canceled_amount);
  return {
    coverage: 'PART',
    ...(captured === null ? {} : { capturedCents: captured }),
    ...(canceled === null ? {} : { returnedAtLeastCents: canceled }),
  };
}

/** What a part's notice says over the charge's own figures: its operation's id and amount, when it has one. */
export function partNotice(charge: StoneCharge | undefined): Partial<RefundSnapshot> {
  const operation = refundOperation(charge);
  const currency = (charge?.currency ?? 'BRL').toUpperCase();
  return {
    ...(operation ? { providerRefundId: operation.id, amount: { amountCents: operation.cents, currency } } : {}),
    ...partCoverage(charge),
  };
}

/** What Pagar.me answered to our own request for a PART: which refund it is, and whether it is back. */
export function partAnswer(charge: StoneCharge): Partial<RefundSnapshot> {
  const operation = refundOperation(charge);
  return {
    ...(operation ? { providerRefundId: operation.id } : {}),
    ...(operation?.settled ? { status: 'REFUNDED' as const } : {}),
    ...partCoverage(charge),
  };
}

/** `charge.refunded`: nothing of the charge stands, whatever figure came with it. */
export function wholeCoverage(charge: StoneCharge | undefined): Pick<RefundSnapshot, 'coverage' | 'capturedCents'> {
  const captured = positiveCents(charge?.paid_amount);
  return { coverage: 'WHOLE', ...(captured === null ? {} : { capturedCents: captured }) };
}
