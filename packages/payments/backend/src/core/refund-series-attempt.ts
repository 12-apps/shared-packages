import { isRequestTimeout } from './failover';
import { isProviderEndpointFailure, reportProviderFailure } from './provider-failure';
import { afterRefusal, isNothingToRefund, REFUND_ATTEMPT_DEADLINE_MS, REFUND_CLAIM_TTL_MS, refundRefusalOf, type RefundRefusal, type RefundRetryState } from './refund-retry';
import type { RefundRetrierDeps } from './refund-series';
import { baselineOf, deferredPart, fencedOff, inDoubt, isPart, siblingsOf, weighPart, type PartTurn } from './refund-series-part';
import type { RefundSeriesRow, RefundSeriesSettlement } from './refund-series-store';
import type { RefundInput } from './refund-input';
import type { RefundSnapshot } from './types';

/**
 * ONE claimed attempt of a refund series (FUT-4740): still owed, a consult, then at most one
 * cancel. The sweep, a person's press and the host's first attempt of a part all run this one.
 */

export interface SeriesContext extends RefundRetrierDeps {
  clock: () => Date;
}

/** ONE attempt's deadline, created once and handed to every provider call of that attempt (B1). */
export const deadline = (ctx: SeriesContext) => AbortSignal.timeout(ctx.attemptMs ?? REFUND_ATTEMPT_DEADLINE_MS);

/**
 * A failure the provider may have answered, or not: its own error, a transport
 * failure, or our deadline firing on the request (an `AbortError` /
 * `TimeoutError`, review N2) — never a refusal decided before dispatch.
 */
export const endpointFailure = (error: unknown): boolean => isProviderEndpointFailure(error) || isRequestTimeout(error);

export const claimExpiry = (now: Date) => new Date(now.getTime() + REFUND_CLAIM_TTL_MS).toISOString();

// A series refunds a store's own sale, always reais; a dollar subscription is billing's (FUT-5898).
export function refundInput(row: Pick<RefundSeriesRow, 'providerChargeId' | 'amountCents'>, signal: AbortSignal, reason?: string, cents = row.amountCents): RefundInput {
  return {
    providerChargeId: row.providerChargeId,
    ...(cents !== null ? { amount: { amountCents: cents, currency: 'BRL' } } : {}),
    ...(reason ? { reason } : {}),
    retriedByCaller: true,
    signal,
  };
}

/** What the store keeps of a state: the state's fields over the row. */
export const withState = (row: RefundSeriesRow, state: RefundRetryState): RefundSeriesRow => ({ ...row, ...state, of: state.of });

/** The error tracker hears of a series that gave up, once per series (I10). */
export function report(ctx: SeriesContext, row: Pick<RefundSeriesRow, 'merchant' | 'provider' | 'reference'>, refusal: RefundRefusal, error: unknown): void {
  reportProviderFailure(ctx.onProviderFailure, {
    path: 'REFUND',
    // A refusal for good is a fault; a "not yet" or no verdict that ran out of attempts is news.
    severity: refusal === 'REFUSED' ? 'error' : 'warning',
    merchant: row.merchant,
    provider: row.provider,
    reference: row.reference,
    error: error ?? undefined,
    message: `refund ${refusal === 'REFUSED' ? 'refused' : 'not taken'} after its attempts`,
  });
}

/** Settle a series behind the version it was read at; answers the stored row or null. */
export function settle(ctx: SeriesContext, row: RefundSeriesRow, how: RefundSeriesSettlement, extra: Partial<RefundSeriesRow> = {}) {
  return ctx.store.saveIf({ ...row, ...extra, settledAt: ctx.clock().toISOString(), settledHow: how, claimedAt: null, nextAt: null }, row.version);
}

/** The money is back without a cancel of ours: recorded with what the consult saw, then the series settled (S6). */
export async function adopt(ctx: SeriesContext, row: RefundSeriesRow, refundedCents: number | null): Promise<void> {
  await ctx.host.refunded(row, { snapshot: null, adopted: true, refundedCents });
  await settle(ctx, row, 'ADOPTED');
}

/** What a consult says of the charge: its money back (with the amount it shows), still owed, or no answer. */
export type Consulted = { kind: 'BACK'; refundedCents: number | null } | { kind: 'OWED'; readBack: number | null } | { kind: 'UNKNOWN'; error: unknown };

/**
 * Read the charge under the attempt's deadline. A whole charge REFUNDED or
 * CANCELED went back; a part is proven back only by a charge refunded whole.
 * A consult that fails is NOT "send": it is "do not know" (review B2).
 */
export async function consult(ctx: SeriesContext, row: Pick<RefundSeriesRow, 'merchant' | 'provider' | 'providerChargeId' | 'amountCents'>, signal: AbortSignal): Promise<Consulted> {
  try {
    const charge = await ctx.gateway.refreshCharge(row.merchant, row.provider, row.providerChargeId, undefined, { signal });
    const back = charge.status === 'REFUNDED' || (row.amountCents === null && charge.status === 'CANCELED');
    if (back) return { kind: 'BACK', refundedCents: row.amountCents ?? charge.amount?.amountCents ?? null };
    // The provider's refunded total, when its adapter reads it back (FUT-4951); null: it cannot say.
    return { kind: 'OWED', readBack: charge.refundedAmount?.amountCents ?? null };
  } catch (error) {
    return { kind: 'UNKNOWN', error };
  }
}

/**
 * Write a refused attempt's state behind its claim; report a give-up once per series. `pending`
 * ends the series for a person: a part sent with no read-back that got no answer is never sent
 * again blind (B2); one with a baseline stays on the schedule, read back first (FUT-4951).
 */
async function refusedAttempt(ctx: SeriesContext, claimed: RefundSeriesRow, refusal: RefundRefusal, error: unknown, pending = false): Promise<void> {
  const after = afterRefusal(claimed, refusal, ctx.clock());
  const next = pending ? { ...after, nextAt: null, exhausted: true } : after;
  const reportNow = next.exhausted && !next.reported;
  const saved = await ctx.store.saveIf(withState(claimed, reportNow ? { ...next, reported: true } : next), claimed.version);
  if (!saved) return;
  await ctx.host.attempted(saved, refusal, error);
  if (reportNow) report(ctx, saved, refusal, error);
}

/** A part sent with no baseline: nothing can prove later whether it went back (B2). */
const blindPart = (row: RefundSeriesRow): boolean => isPart(row) && baselineOf(row) === null;

/** The cancel threw: adopted when nothing was left to refund, else a refusal (a blind part's no answer is final). */
function sendFailed(ctx: SeriesContext, claimed: RefundSeriesRow, error: unknown): Promise<void> {
  if (isNothingToRefund(error)) return adopt(ctx, claimed, claimed.amountCents);
  const refusal = isRequestTimeout(error) || !isProviderEndpointFailure(error) ? 'UNKNOWN' : refundRefusalOf(error);
  return refusedAttempt(ctx, claimed, refusal, error, refusal === 'UNKNOWN' && blindPart(claimed));
}

/** The provider answered FAILED: a part read back takes it as no answer (read back next time); otherwise final. */
function answeredFailed(ctx: SeriesContext, claimed: RefundSeriesRow): Promise<void> {
  if (!isPart(claimed) || blindPart(claimed)) return refusedAttempt(ctx, claimed, 'REFUSED', null);
  return refusedAttempt(ctx, claimed, 'UNKNOWN', new Error(`the provider answered the refund of ${claimed.providerChargeId} FAILED`));
}

/**
 * Send the claimed attempt's ONE cancel (`cents`: what a part still owes) and write its answer. A
 * part read back (a baseline is set) takes no answer and FAILED alike as "not known": the next
 * attempt reads back first, so asking again is safe (FUT-4951).
 */
async function sendOne(ctx: SeriesContext, claimed: RefundSeriesRow, signal: AbortSignal, cents = claimed.amountCents): Promise<void> {
  // The deadline already fired during the consult: nothing is sent past it (B1).
  if (signal.aborted) return refusedAttempt(ctx, claimed, 'UNKNOWN', signal.reason);
  let snapshot: RefundSnapshot;
  try {
    snapshot = await ctx.gateway.refund(claimed.merchant, claimed.provider, refundInput(claimed, signal, undefined, cents));
  } catch (error) {
    return sendFailed(ctx, claimed, error);
  }
  if (snapshot.status === 'FAILED') return answeredFailed(ctx, claimed);
  // A part: what went back THROUGH this series is the part, whether this send asked all of it or the rest.
  await ctx.host.refunded(claimed, { snapshot, adopted: false, ...(isPart(claimed) ? { refundedCents: claimed.amountCents } : {}) });
  // A part keeps what its settling send asked: what landed after a sibling's baseline (FUT-4951).
  await settle(ctx, claimed, 'REFUNDED', isPart(claimed) ? { lastSentCents: cents } : {});
}

/** The attempt read nothing it can act on: pending, for a person, nothing sent. */
const leaveForAPerson = (ctx: SeriesContext, claimed: RefundSeriesRow, why: string): Promise<void> =>
  refusedAttempt(ctx, claimed, 'UNKNOWN', new Error(why), true);

/** Give the attempt back: a sibling may have moved money since the first check, so what was read proves nothing (FUT-5306). */
async function defer(ctx: SeriesContext, claimed: RefundSeriesRow, blockers: readonly RefundSeriesRow[], turn: PartTurn, nothingLanded: boolean): Promise<void> {
  await ctx.store.saveIf(deferredPart(claimed, blockers, turn, nothingLanded, ctx.clock()), claimed.version);
}

/**
 * The provider does not report its refunded total: the part is sent ONCE (B2). The row says so before
 * the send, so neither a process that dies after it nor a person's press ever sends it blind again.
 */
async function sendBlind(ctx: SeriesContext, claimed: RefundSeriesRow, signal: AbortSignal, before: RefundSeriesRow | null): Promise<void> {
  if (!blindPart(claimed)) return leaveForAPerson(ctx, claimed, 'the provider did not read the refunded total back');
  if (before?.exhausted && before.refusal === 'UNKNOWN') return leaveForAPerson(ctx, claimed, 'the part may have been sent, and the provider reports no refunded total');
  const marked = await ctx.store.saveIf({ ...claimed, exhausted: true, refusal: 'UNKNOWN' }, claimed.version);
  if (marked) await sendOne(ctx, marked, signal);
}

/**
 * A part's attempt after its consult (FUT-4951, FUT-5306). What the provider read back is weighed
 * against siblings read AFTER it; then the baseline is written, the siblings are read once more, and
 * only a part no sibling crossed is sent. Of two parts crossing, each writes before it looks, so at
 * least one sees the other and gives its attempt back.
 */
async function sendPart(ctx: SeriesContext, claimed: RefundSeriesRow, signal: AbortSignal, seen: { readBack: number; readAt: string }, turn: PartTurn): Promise<void> {
  const siblings = await siblingsOf(ctx.store, claimed);
  const crossed = fencedOff(turn, siblings);
  if (crossed.length > 0) return defer(ctx, claimed, crossed, turn, false);
  const owed = weighPart(claimed, seen.readBack, siblings);
  if (typeof owed === 'string') return leaveForAPerson(ctx, claimed, owed);
  if (owed <= 0) return adopt(ctx, claimed, claimed.amountCents);
  // Nothing of it landed: this read is its baseline from now on, unless a sibling's money is still in doubt.
  const nothingLanded = owed === claimed.amountCents;
  const fresh = nothingLanded && !siblings.some(inDoubt) ? { refundedBeforeCents: seen.readBack, refundedBeforeAt: seen.readAt } : {};
  const based = await ctx.store.saveIf({ ...claimed, exhausted: false, nextAt: claimExpiry(new Date(claimed.claimedAt!)), ...fresh }, claimed.version);
  if (!based) return;
  const blockers = fencedOff(turn, await siblingsOf(ctx.store, based));
  if (blockers.length > 0) return defer(ctx, based, blockers, turn, nothingLanded);
  return sendOne(ctx, based, signal, owed);
}

/** The consult got no answer: the next attempt asks again, except where that could hide a send. */
async function unread(ctx: SeriesContext, claimed: RefundSeriesRow, error: unknown, turn: PartTurn): Promise<void> {
  if (baselineOf(claimed) !== null) {
    // Back on the schedule the part reads "in doubt": never beside a sibling that crossed it.
    const blockers = fencedOff(turn, await siblingsOf(ctx.store, claimed));
    if (blockers.length > 0) return defer(ctx, claimed, blockers, turn, false);
  }
  // A blind part past its first attempt may have been sent by a claimant that died: never resent unread (B2).
  return refusedAttempt(ctx, claimed, 'UNKNOWN', error, blindPart(claimed) && claimed.attempt > 1);
}

/** ONE claimed attempt: still owed? consult, then one cancel (I2, I3); a part's `turn` for its siblings. */
export async function attempt(ctx: SeriesContext, claimed: RefundSeriesRow, turn: PartTurn): Promise<void> {
  if (!(await ctx.host.stillOwed(claimed))) {
    await settle(ctx, claimed, 'ENDED');
    return;
  }
  // ONE deadline for the consult and the cancel together: the attempt is over before its claim expires (B1).
  const signal = deadline(ctx);
  // Taken before the read: what lands while the provider answers counts as landed since (FUT-5306).
  const readAt = ctx.clock().toISOString();
  const seen = await consult(ctx, claimed, signal);
  if (seen.kind === 'BACK') return adopt(ctx, claimed, seen.refundedCents);
  if (seen.kind === 'UNKNOWN') return unread(ctx, claimed, seen.error, turn);
  if (!isPart(claimed)) return sendOne(ctx, claimed, signal);
  if (seen.readBack === null) return sendBlind(ctx, claimed, signal, turn.before);
  return sendPart(ctx, claimed, signal, { readBack: seen.readBack, readAt }, turn);
}
