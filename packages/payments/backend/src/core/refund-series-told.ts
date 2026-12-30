import type { RefundRetryState } from './refund-retry';
import { claimExpiry, consult, deadline, type SeriesContext } from './refund-series-attempt';
import { isPart, moneyBack } from './refund-series-part';
import type { RefundSeriesKey, RefundSeriesRow } from './refund-series-store';

/**
 * Money that is back and whose host may not know it (FUT-8466). A host records attempt 1 itself, after the
 * answer, so its write can fail, or its process die, behind a closed row. A whole charge's row is therefore
 * closed with a `nextAt`: when it comes, the host that still owes the refund is told. No step here asks the
 * provider for money: at most the charge is read, for the amount.
 */

/** Closed as money back, and not yet seen recorded by the host. */
export const untold = (row: RefundSeriesRow): boolean => row.settledAt !== null && moneyBack(row) && row.nextAt !== null;

/** The row's fields once the host was told, or owes nothing. */
const toldOf = (row: RefundSeriesRow): RefundSeriesRow => ({ ...row, nextAt: null });

/** The amount a whole charge shows refunded (best effort: null when the read fails). */
export async function consultedCents(ctx: SeriesContext, key: Pick<RefundSeriesKey, 'merchant' | 'provider' | 'providerChargeId'>): Promise<number | null> {
  const seen = await consult(ctx, { ...key, amountCents: null }, deadline(ctx));
  return seen.kind === 'BACK' ? seen.refundedCents : null;
}

/** Tell the host of money already back, as adopted, while it still owes it; false when it does not. */
async function tell(ctx: SeriesContext, row: RefundSeriesRow): Promise<boolean> {
  if (!(await ctx.host.stillOwed(row))) return false;
  await ctx.host.refunded(row, { snapshot: null, adopted: true, refundedCents: row.amountCents ?? (await consultedCents(ctx, row)) });
  return true;
}

/**
 * A press on a closed row: of one closed as money back, the host that still owes it is told, whoever closed it
 * and whatever the host said then. One settled by hand is the person's own act.
 */
export async function pressClosed(ctx: SeriesContext, row: RefundSeriesRow): Promise<void> {
  if (!moneyBack(row) || !(await tell(ctx, row))) return;
  if (untold(row)) await ctx.store.saveIf(toldOf(row), row.version);
}

/**
 * The sweep's turn on an {@link untold} row: false when it is not due, or another caller has it. It is pushed
 * back first, so of two sweeps one tells, and a host whose write fails is told again when that time comes.
 */
export async function runUntold(ctx: SeriesContext, row: RefundSeriesRow): Promise<boolean> {
  const now = ctx.clock();
  if (now.getTime() < Date.parse(row.nextAt!)) return false;
  const held = await ctx.store.saveIf({ ...row, nextAt: claimExpiry(now) }, row.version);
  if (!held) return false;
  await tell(ctx, held);
  await ctx.store.saveIf(toldOf(held), held.version);
  return true;
}

/**
 * The host says the refund of `row` is owed, and its money is back: due now, for the sweep to tell the host. Only
 * a whole charge's: a release before this one reads the row as a running series, and could send a part again blind.
 */
export async function dueToTell(ctx: SeriesContext, row: RefundSeriesRow | null, nextAt: RefundRetryState['nextAt']): Promise<boolean> {
  if (row === null || row.settledAt === null || !moneyBack(row) || isPart(row)) return false;
  return (await ctx.store.saveIf({ ...row, nextAt }, row.version)) !== null;
}
