import { claimHeld, REFUND_CLAIM_TTL_MS, type RefundRetryState } from './refund-retry';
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
const toldOf = (row: RefundSeriesRow): RefundSeriesRow => ({ ...row, nextAt: null, claimedAt: null });

/** The amount a whole charge shows refunded (best effort: null when the read fails). */
export async function consultedCents(ctx: SeriesContext, key: Pick<RefundSeriesKey, 'merchant' | 'provider' | 'providerChargeId'>): Promise<number | null> {
  const seen = await consult(ctx, { ...key, amountCents: null }, deadline(ctx));
  return seen.kind === 'BACK' ? seen.refundedCents : null;
}

/**
 * A caller took the row and is telling the host now, or died at it. A part's row says so by a claim, for it never
 * carries a `nextAt` (see {@link dueToTell}). A whole charge's says so by a `nextAt` further from its settling than
 * the one it was settled with, so the sweep comes back to it.
 */
function telling(row: RefundSeriesRow, now: Date): boolean {
  if (isPart(row)) return claimHeld(row, now);
  const until = Date.parse(row.nextAt ?? '');
  return until > now.getTime() && until > Date.parse(row.settledAt!) + REFUND_CLAIM_TTL_MS;
}

/** The row's fields while its caller tells the host; dated after the settling, whose process may have a clock ahead of this one's. */
const takenBy = (row: RefundSeriesRow, now: Date): RefundSeriesRow =>
  isPart(row)
    ? { ...row, claimedAt: now.toISOString() }
    : { ...row, nextAt: claimExpiry(new Date(Math.max(now.getTime(), Date.parse(row.settledAt!) + 1))) };

/** The row's fields once the host failed: a press tells it at once, and of a whole charge so does the next sweep. */
const givenBack = (row: RefundSeriesRow, now: Date): RefundSeriesRow =>
  isPart(row) ? { ...row, claimedAt: null } : { ...row, nextAt: now.toISOString() };

/**
 * Tell the host of money already back, as adopted, while it still owes it. The row is taken first, so of two callers
 * one tells: false for the one that lost it. A host that throws has the row given back; one whose process dies here
 * is told once the row's time is over.
 */
async function takeAndTell(ctx: SeriesContext, row: RefundSeriesRow): Promise<boolean> {
  const held = await ctx.store.saveIf(takenBy(row, ctx.clock()), row.version);
  if (!held) return false;
  try {
    if (await ctx.host.stillOwed(held)) {
      await ctx.host.refunded(held, { snapshot: null, adopted: true, refundedCents: held.amountCents ?? (await consultedCents(ctx, held)) });
    }
  } catch (error) {
    // A store that fails too leaves the row taken until its time is over; the host's error is the one to hear.
    await ctx.store.saveIf(givenBack(held, ctx.clock()), held.version).catch(() => null);
    throw error;
  }
  await ctx.store.saveIf(toldOf(held), held.version);
  return true;
}

/**
 * A press on a closed row: of one closed as money back, the host that still owes it is told, whoever closed it
 * and whatever the host said then. One settled by hand is the person's own act.
 */
export async function pressClosed(ctx: SeriesContext, row: RefundSeriesRow): Promise<void> {
  if (!moneyBack(row) || telling(row, ctx.clock()) || !(await ctx.host.stillOwed(row))) return;
  await takeAndTell(ctx, row);
}

/** The sweep's turn on an {@link untold} row: false when it is not due, or another caller has it. */
export async function runUntold(ctx: SeriesContext, row: RefundSeriesRow): Promise<boolean> {
  return ctx.clock().getTime() >= Date.parse(row.nextAt!) && takeAndTell(ctx, row);
}

/**
 * The host says the refund of `row` is owed, and its money is back: due now, for the sweep to tell the host. Only
 * a whole charge's: a release before this one reads the row as a running series, and could send a part again blind.
 * One being told keeps its time and only changes version: its teller cannot close it, so the sweep asks the host again.
 */
export async function dueToTell(ctx: SeriesContext, row: RefundSeriesRow | null, nextAt: RefundRetryState['nextAt']): Promise<boolean> {
  if (row === null || row.settledAt === null || !moneyBack(row) || isPart(row)) return false;
  const at = telling(row, ctx.clock()) ? row.nextAt : nextAt;
  return (await ctx.store.saveIf({ ...row, nextAt: at }, row.version)) !== null;
}
