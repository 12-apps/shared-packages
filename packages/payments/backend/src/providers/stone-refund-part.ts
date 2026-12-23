import type { RefundSnapshot } from '../core/types';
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

export interface StoneRefundOperation {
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
  const cents = positiveCents(operation?.amount);
  const canceled = positiveCents(charge?.canceled_amount);
  if (operation?.operation_type !== 'cancel' || !operation.id || cents === null) return null;
  if (canceled === null || cents > canceled) return null;
  return { id: operation.id, cents, settled: SETTLED_OPERATIONS.has(operation.status ?? '') };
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

/** `charge.refunded`: nothing of the charge stands, whatever figure came with it. */
export function wholeCoverage(charge: StoneCharge | undefined): Pick<RefundSnapshot, 'coverage' | 'capturedCents'> {
  const captured = positiveCents(charge?.paid_amount);
  return { coverage: 'WHOLE', ...(captured === null ? {} : { capturedCents: captured }) };
}
