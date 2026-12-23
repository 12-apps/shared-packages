import { isRequestTimeout } from './failover';
import { CredentialsError, UnsupportedOperationError } from './errors';
import { isProviderEndpointFailure, reportProviderFailure } from './provider-failure';
import { afterRefusal, isNothingToRefund, REFUND_ATTEMPT_DEADLINE_MS, REFUND_CLAIM_TTL_MS, refundRefusalOf, type RefundRefusal, type RefundRetryState } from './refund-retry';
import type { RefundRetrierDeps } from './refund-series';
import { answeredLate, askedBefore, baselineOf, deferredPart, fencedOff, inDoubt, instantAfter, isPart, namedAskNeverLanded, NO_BASELINE, sentUnanswered, siblingsOf, weighPart, type PartTurn } from './refund-series-part';
import type { RefundSeriesRow, RefundSeriesSettlement } from './refund-series-store';
import type { RefundInput } from './refund-input';
import type { RefundSnapshot } from './types';

/**
 * ONE claimed attempt of a refund series (FUT-4740): still owed, a consult, then at most one
 * cancel. The sweep, a person's press and the host's first attempt of a part all run this one.
 */

export interface SeriesContext extends RefundRetrierDeps {
  clock: () => Date;
  /** What a refused attempt's own save also writes, once the provider answered: a first attempt ends there a series no attempt follows. */
  closing?: (refused: RefundSeriesRow, refusal: RefundRefusal) => Partial<RefundSeriesRow>;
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

/** What a settled series' row says, whatever the save that writes it. */
export const settled = (ctx: SeriesContext, how: RefundSeriesSettlement, extra: Partial<RefundSeriesRow> = {}): Partial<RefundSeriesRow> => ({
  settledAt: ctx.clock().toISOString(),
  ...extra,
  settledHow: how,
  claimedAt: null,
  nextAt: null,
});

/** Settle a series behind the version it was read at; answers the stored row or null. */
export function settle(ctx: SeriesContext, row: RefundSeriesRow, how: RefundSeriesSettlement, extra: Partial<RefundSeriesRow> = {}) {
  return ctx.store.saveIf({ ...row, ...settled(ctx, how, extra) }, row.version);
}

/** Settle a series whose money is back: no answer is missing any more, and no sibling's baseline is dated after it. */
const settleBack = (ctx: SeriesContext, row: RefundSeriesRow, how: 'REFUNDED' | 'ADOPTED', siblings: readonly RefundSeriesRow[], extra: Partial<RefundSeriesRow> = {}) =>
  settle(ctx, row, how, { ...extra, refusal: row.refusal === 'UNKNOWN' ? null : row.refusal, settledAt: instantAfter(ctx.clock(), siblings) });

/** The money is back without a cancel of ours: recorded with what the consult saw, then the series settled (S6). */
export async function adopt(ctx: SeriesContext, row: RefundSeriesRow, refundedCents: number | null, siblings: readonly RefundSeriesRow[] = []): Promise<void> {
  await ctx.host.refunded(row, { snapshot: null, adopted: true, refundedCents });
  await settleBack(ctx, row, 'ADOPTED', siblings);
}

/** What a consult says of the charge: its money back (with the amount it shows), still owed, or no answer. */
type Consulted = { kind: 'BACK'; refundedCents: number | null } | { kind: 'OWED'; readBack: number | null } | { kind: 'UNKNOWN'; error: unknown };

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

/** What a row says of the part's asks: the last answer, what the last send asked, and the baseline read before it. */
type Said = Partial<Pick<RefundSeriesRow, 'refusal' | 'lastSentCents' | 'refundedBeforeCents' | 'refundedBeforeAt'>>;

/** What `row` says before the mark of a send, to be put back when that send is never made. */
const saidBy = (row: RefundSeriesRow): Said => ({
  refusal: row.refusal,
  // Of a part only: a whole charge's row never writes these columns.
  ...(isPart(row) ? { lastSentCents: row.lastSentCents ?? null, refundedBeforeCents: baselineOf(row), refundedBeforeAt: row.refundedBeforeAt ?? null } : {}),
});

/**
 * Decided before anything was sent: the store is not connected, or the provider cannot do it. The gateway
 * and every adapter throw these two before the cancel's own request, never after it (FUT-5306).
 */
const neverSent = (error: unknown): boolean => error instanceof CredentialsError || error instanceof UnsupportedOperationError;

/**
 * Write a refused attempt's state behind its claim; report a give-up once per series. `pending`
 * ends the series for a person: a part sent with no read-back that got no answer is never sent
 * again blind (B2); one with a baseline stays on the schedule, read back first (FUT-4951). False when
 * another writer came first (an undo), and nothing was written.
 */
async function refusedAttempt(ctx: SeriesContext, claimed: RefundSeriesRow, refusal: RefundRefusal, error: unknown, pending = false, left: Said = {}): Promise<boolean> {
  const after = afterRefusal(claimed, refusal, ctx.clock());
  const next = pending ? { ...after, nextAt: null, exhausted: true } : after;
  const reportNow = next.exhausted && !next.reported;
  const refused = { ...withState(claimed, reportNow ? { ...next, reported: true } : next), ...left };
  const saved = await ctx.store.saveIf({ ...refused, ...ctx.closing?.(refused, refusal) }, claimed.version);
  if (!saved) return false;
  await ctx.host.attempted(saved, refusal, error);
  if (reportNow) report(ctx, saved, refusal, error);
  return true;
}

/**
 * The send of `marked` proved that nothing left, and another writer came before its answer: the part's row still
 * says it may have, so what was answered is written over it, where that mark is provably this send's (FUT-5306).
 */
async function tellLate(ctx: SeriesContext, marked: RefundSeriesRow, said: Said): Promise<void> {
  if (!isPart(marked)) return;
  const row = await ctx.store.find(marked.provider, marked.providerChargeId, marked.subject);
  const told = row && answeredLate(row, marked, said);
  if (told) await ctx.store.saveIf(told, told.version);
}

/** The provider said "no" or "not yet" to the send of `marked`: written even when an undo came first. */
async function answeredNo(ctx: SeriesContext, marked: RefundSeriesRow, refusal: Exclude<RefundRefusal, 'UNKNOWN'>, error: unknown, olderLost: boolean): Promise<void> {
  // The answer is about its own ask: an older one that nothing has proved stays UNKNOWN (FUT-8058).
  const left: Said = olderLost ? { refusal: 'UNKNOWN' } : {};
  if (!(await refusedAttempt(ctx, marked, refusal, error, false, left))) await tellLate(ctx, marked, { refusal });
}

/** An attempt that sent nothing: spent as a no-answer is, and the row says of the part's asks what it `said` before. */
async function unsent(ctx: SeriesContext, marked: RefundSeriesRow, error: unknown, said: Said): Promise<void> {
  if (!(await refusedAttempt(ctx, marked, 'UNKNOWN', error, false, said))) await tellLate(ctx, marked, said);
}

/** A part sent with no baseline: nothing can prove later whether it went back (B2). */
const blindPart = (row: RefundSeriesRow): boolean => isPart(row) && baselineOf(row) === null;

/** The one cancel of a claimed attempt: what it asks, what the row said before the mark of this send, and the siblings read before it. */
interface Sending {
  cents: number | null;
  said: Said;
  siblings: readonly RefundSeriesRow[];
  /**
   * A whole charge's older ask got no answer, and the provider reports no refunded total that would say what
   * became of it. Never of a part: one is sent only once its older ask is proved out (FUT-8058).
   */
  olderLost: boolean;
}

/** The cancel threw: adopted when nothing was left to refund, else a refusal (a blind part's no answer is final). */
async function sendFailed(ctx: SeriesContext, claimed: RefundSeriesRow, error: unknown, { said, olderLost }: Sending): Promise<void> {
  if (isNothingToRefund(error)) return adopt(ctx, claimed, claimed.amountCents);
  if (neverSent(error)) return unsent(ctx, claimed, error, said);
  const refusal = isRequestTimeout(error) || !isProviderEndpointFailure(error) ? 'UNKNOWN' : refundRefusalOf(error);
  if (refusal !== 'UNKNOWN') return answeredNo(ctx, claimed, refusal, error, olderLost);
  await refusedAttempt(ctx, claimed, refusal, error, blindPart(claimed));
}

/** The provider answered FAILED: a part read back takes it as no answer (read back next time); otherwise final. */
async function answeredFailed(ctx: SeriesContext, claimed: RefundSeriesRow, olderLost: boolean): Promise<void> {
  if (!isPart(claimed) || blindPart(claimed)) return answeredNo(ctx, claimed, 'REFUSED', null, olderLost);
  await refusedAttempt(ctx, claimed, 'UNKNOWN', new Error(`the provider answered the refund of ${claimed.providerChargeId} FAILED`));
}

/**
 * Send the claimed attempt's ONE cancel and write its answer. A
 * part read back (a baseline is set) takes no answer and FAILED alike as "not known": the next
 * attempt reads back first, so asking again is safe (FUT-4951).
 */
async function sendOne(ctx: SeriesContext, claimed: RefundSeriesRow, signal: AbortSignal, sending: Sending): Promise<void> {
  const { cents, said, siblings } = sending;
  // The deadline already fired during the consult: nothing is sent past it (B1).
  if (signal.aborted) return unsent(ctx, claimed, signal.reason, said);
  let snapshot: RefundSnapshot;
  try {
    snapshot = await ctx.gateway.refund(claimed.merchant, claimed.provider, refundInput(claimed, signal, undefined, cents));
  } catch (error) {
    return sendFailed(ctx, claimed, error, sending);
  }
  if (snapshot.status === 'FAILED') return answeredFailed(ctx, claimed, sending.olderLost);
  // A part: what went back THROUGH this series is the part, whether this send asked all of it or the rest.
  await ctx.host.refunded(claimed, { snapshot, adopted: false, ...(isPart(claimed) ? { refundedCents: claimed.amountCents } : {}) });
  // A part keeps what its settling send asked: what landed after a sibling's baseline (FUT-4951).
  await settleBack(ctx, claimed, 'REFUNDED', siblings, isPart(claimed) ? { lastSentCents: cents } : {});
}

/** The attempt read nothing it can act on: pending, for a person, nothing sent. */
async function leaveForAPerson(ctx: SeriesContext, claimed: RefundSeriesRow, why: string, left: Said = {}): Promise<void> {
  await refusedAttempt(ctx, claimed, 'UNKNOWN', new Error(why), true, left);
}

/** Give the attempt back: a sibling may have moved money since the first check, so what was read proves nothing (FUT-5306). False when an undo came first. */
async function defer(ctx: SeriesContext, claimed: RefundSeriesRow, blockers: readonly RefundSeriesRow[], turn: PartTurn, nothingLanded: boolean): Promise<boolean> {
  return (await ctx.store.saveIf(deferredPart(claimed, blockers, turn, nothingLanded, ctx.clock()), claimed.version)) !== null;
}

/**
 * The provider does not report its refunded total: the part is sent ONCE (B2). The row says so before
 * the send, so neither a process that dies after it nor a person's press ever sends it blind again.
 */
async function sendBlind(ctx: SeriesContext, claimed: RefundSeriesRow, signal: AbortSignal, { stored, siblings }: PartTurn): Promise<void> {
  if (!blindPart(claimed)) return leaveForAPerson(ctx, claimed, 'the provider did not read the refunded total back');
  if (sentUnanswered(stored)) return leaveForAPerson(ctx, claimed, 'the part may have been sent, and the provider reports no refunded total');
  const marked = await ctx.store.saveIf({ ...claimed, exhausted: true, refusal: 'UNKNOWN', lastSentCents: claimed.amountCents }, claimed.version);
  if (marked) await sendOne(ctx, marked, signal, { cents: claimed.amountCents, said: saidBy(claimed), siblings, olderLost: false });
}

/**
 * A part's attempt after its consult (FUT-4951, FUT-5306). What the provider read back is weighed
 * against siblings read AFTER it; then the baseline is written, with the mark that a send may have
 * started (its answer replaces it, an attempt given back takes it off), the siblings are read once more, and
 * only a part no sibling crossed is sent. Of two parts crossing, each writes before it looks, so at
 * least one sees the other and gives its attempt back.
 */
async function sendPart(ctx: SeriesContext, claimed: RefundSeriesRow, signal: AbortSignal, seen: { readBack: number; readAt: string }, turn: PartTurn): Promise<void> {
  const siblings = await siblingsOf(ctx.store, claimed);
  const crossed = fencedOff(turn, siblings);
  if (crossed.length > 0) return void (await defer(ctx, claimed, crossed, turn, false));
  const owed = weighPart(claimed, seen.readBack, siblings, turn);
  // An ask of another claim that may have left: its baseline proves nothing for this one from now on.
  if (typeof owed === 'string') return leaveForAPerson(ctx, claimed, owed, askedBefore(turn) ? NO_BASELINE : {});
  if (owed <= 0) return adopt(ctx, claimed, claimed.amountCents, siblings);
  // Nothing of it landed: this read is its baseline from now on, unless a sibling's money is still in doubt.
  const nothingLanded = owed === claimed.amountCents;
  const fresh = nothingLanded && !siblings.some(inDoubt) ? { refundedBeforeCents: seen.readBack, refundedBeforeAt: seen.readAt } : {};
  const based = await ctx.store.saveIf({ ...claimed, refusal: 'UNKNOWN', lastSentCents: owed, exhausted: false, nextAt: claimExpiry(new Date(claimed.claimedAt!)), ...fresh }, claimed.version);
  if (!based) return;
  const latest = await siblingsOf(ctx.store, based);
  const blockers = fencedOff(turn, latest);
  if (blockers.length > 0) {
    if (!(await defer(ctx, { ...based, ...saidBy(claimed) }, blockers, turn, nothingLanded))) await tellLate(ctx, based, saidBy(claimed));
    return;
  }
  return sendOne(ctx, based, signal, { cents: owed, said: saidBy(claimed), siblings: latest, olderLost: false });
}

/** The consult got no answer: the next attempt asks again, except where that could hide a send. */
async function unread(ctx: SeriesContext, claimed: RefundSeriesRow, error: unknown, turn: PartTurn): Promise<void> {
  if (baselineOf(claimed) !== null) {
    // Back on the schedule the part reads "in doubt": never beside a sibling that crossed it.
    const blockers = fencedOff(turn, await siblingsOf(ctx.store, claimed));
    if (blockers.length > 0) return void (await defer(ctx, claimed, blockers, turn, false));
  }
  // A blind part may have been sent before, by a claimant that died or with no answer: never resent unread (B2).
  // This attempt sent nothing, so the row keeps what it said: a part never sent still goes when pressed.
  // One the opener left due over an older ask is read again: only a read can say what became of that ask (FUT-8058).
  const maybeSent = turn.before?.claimedAt != null || (turn.stored?.exhausted === true && sentUnanswered(turn.stored));
  await refusedAttempt(ctx, claimed, 'UNKNOWN', error, blindPart(claimed) && maybeSent, saidBy(claimed));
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
  const readAt = instantAfter(ctx.clock(), turn.siblings);
  const seen = await consult(ctx, claimed, signal);
  if (seen.kind === 'BACK') return adopt(ctx, claimed, seen.refundedCents);
  if (seen.kind === 'UNKNOWN') return unread(ctx, claimed, seen.error, turn);
  if (!isPart(claimed)) return sendOne(ctx, claimed, signal, { cents: null, said: saidBy(claimed), siblings: [], olderLost: claimed.refusal === 'UNKNOWN' && seen.readBack === null });
  if (seen.readBack === null) return sendBlind(ctx, claimed, signal, turn);
  return sendPart(ctx, claimed, signal, { readBack: seen.readBack, readAt }, turn);
}

/**
 * The WHOLE charge pressed over a named ask that got no answer, whose amount and baseline `claimed` still carries
 * (FUT-8764). It is sent only when the refunded total proves that ask never landed; else nothing is sent, the row
 * keeps what it knew, and a person finishes it.
 */
export async function attemptOverNamedAsk(ctx: SeriesContext, claimed: RefundSeriesRow): Promise<void> {
  const whole = { ...claimed, amountCents: null };
  if (!(await ctx.host.stillOwed(whole))) {
    await settle(ctx, claimed, 'ENDED');
    return;
  }
  const signal = deadline(ctx);
  const seen = await consult(ctx, whole, signal);
  if (seen.kind === 'BACK') return adopt(ctx, whole, seen.refundedCents);
  if (seen.kind === 'UNKNOWN') return void (await refusedAttempt(ctx, claimed, 'UNKNOWN', seen.error, true));
  if (!namedAskNeverLanded(claimed, seen.readBack)) return leaveForAPerson(ctx, claimed, 'an earlier refund of a named amount got no answer, and may have been paid');
  const nextAt = claimExpiry(new Date(claimed.claimedAt!));
  const asked = await ctx.store.saveIf({ ...whole, ...NO_BASELINE, lastSentCents: null, refusal: null, exhausted: false, nextAt }, claimed.version);
  if (asked) await sendOne(ctx, asked, signal, { cents: null, said: saidBy(asked), siblings: [], olderLost: false });
}
