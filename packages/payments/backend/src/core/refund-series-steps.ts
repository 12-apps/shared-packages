import { attemptsOf, claimHeld, firstClaim, nextClaim, refundDueNow, refusalBefore, refusalLeft, type RefundRetryState } from './refund-retry';
import type { OpenDueOptions, RefundSeriesView } from './refund-series';
import { adopt, attempt, attemptOverNamedAsk, claimExpiry, consult, deadline, report, settle, withState, type SeriesContext } from './refund-series-attempt';
import { askedBefore, baselineFor, baselineOf, blockersOf, deferredUntil, isPart, KEPT_ASK, lastAnswer, namedAskOpen, NEVER_SENT, provenBack, sentUnanswered, siblingsOf } from './refund-series-part';
import type { RefundSeriesKey, RefundSeriesRow } from './refund-series-store';

/**
 * The store refund retrier's steps (FUT-4740), one function each over the
 * retrier's context; `refund-series.ts` holds the contract and binds them.
 */

/**
 * Attempts per sweep tick. Each is bounded by ONE deadline (90 s) shared by its
 * consult and its cancel, so two fit inside the sweep's 5-minute lease with
 * room to spare (FUT-4740 review B1); the next tick takes the rest.
 */
const SWEEP_BATCH = 2;

/** The fields of a fresh series on `key`. */
function rowFields(key: RefundSeriesKey) {
  return {
    merchant: key.merchant,
    provider: key.provider,
    providerChargeId: key.providerChargeId,
    reference: key.reference,
    subject: key.subject,
    boundTo: key.boundTo,
    amountCents: key.amountCents ?? null,
    cause: key.cause ?? null,
    settledAt: null,
    settledHow: null,
  };
}

const isPartKey = (key: Pick<RefundSeriesKey, 'amountCents'>): boolean => (key.amountCents ?? null) !== null;

/** A row about to be stored for the first time: of a part, no send was made through it yet. */
const newRow = (key: RefundSeriesKey, state: RefundRetryState) => ({
  ...rowFields(key),
  ...state,
  of: state.of,
  ...(isPartKey(key) ? { lastSentCents: NEVER_SENT } : {}),
});

/** The stored row, when it was stored for this claim. */
const ownRow = (stored: RefundSeriesRow | null, key: RefundSeriesKey): RefundSeriesRow | null => (stored?.boundTo === key.boundTo ? stored : null);

const live = (row: RefundSeriesRow | null, key: RefundSeriesKey): row is RefundSeriesRow =>
  row !== null && row.settledAt === null && row.boundTo === key.boundTo;

/** `key` asks the whole charge over a named ask that may have been paid (FUT-8764). */
const wholeOverNamed = (stored: RefundSeriesRow | null, key: RefundSeriesKey): boolean => !isPartKey(key) && namedAskOpen(stored);

/** What a series of the whole charge keeps of that ask: its amount, its doubt, and no attempt by itself. */
const namedAskKept = (stored: RefundSeriesRow) => ({ amountCents: stored.amountCents, refusal: 'UNKNOWN' as const, exhausted: true, nextAt: null });

/** Open (or re-open, for a new cancel) the series of `key` in `state`; null when the row found is not to be `taken`. */
export async function open(ctx: SeriesContext, key: RefundSeriesKey, state: RefundRetryState, taken: (found: RefundSeriesRow) => boolean = () => true): Promise<RefundSeriesRow | null> {
  // Insert first: a charge's first series is one write (the host's query budget); only a re-cancel finds a row.
  const inserted = await ctx.store.insert(newRow(key, state));
  if (inserted) return inserted;
  const stored = await ctx.store.find(key.provider, key.providerChargeId, key.subject);
  if (!stored || !taken(stored)) return null;
  // An older ask of this whole charge whose answer was lost: nothing was read since, so its doubt outlives this answer (FUT-8058).
  const refusal = (isPartKey(key) ? null : refusalBefore(stored, null)) ?? state.refusal;
  const kept = wholeOverNamed(stored, key) ? namedAskKept(stored) : {};
  return ctx.store.saveIf({ ...stored, ...rowFields(key), ...state, refusal, of: state.of, ...baselineFor(stored, key), ...kept }, stored.version);
}

/** The series is out of attempts, for a person; a part no attempt of which got to its send keeps saying so, and a press may send it. */
async function giveUp(ctx: SeriesContext, claimed: RefundSeriesRow): Promise<void> {
  const refusal = claimed.refusal ?? (isPart(claimed) ? null : 'UNKNOWN');
  const saved = await ctx.store.saveIf(
    { ...claimed, refusal, exhausted: true, nextAt: null, claimedAt: null, reported: true },
    claimed.version,
  );
  if (saved && !claimed.reported) report(ctx, saved, refusal ?? 'UNKNOWN', null);
}

/** A dead claimant held the LAST attempt: consult only, adopt or give up. */
async function close(ctx: SeriesContext, claimed: RefundSeriesRow): Promise<void> {
  if (!(await ctx.host.stillOwed(claimed))) {
    await settle(ctx, claimed, 'ENDED');
    return;
  }
  const seen = await consult(ctx, claimed, deadline(ctx));
  if (seen.kind === 'BACK') return adopt(ctx, claimed, seen.refundedCents);
  // Siblings as they are after the read, never as they were before it (FUT-5306).
  const siblings = seen.kind === 'OWED' && isPart(claimed) ? await siblingsOf(ctx.store, claimed) : [];
  if (seen.kind === 'OWED' && provenBack(claimed, seen.readBack, siblings)) return adopt(ctx, claimed, claimed.amountCents, siblings);
  return giveUp(ctx, claimed);
}

async function runRow(ctx: SeriesContext, row: RefundSeriesRow): Promise<void> {
  const now = ctx.clock();
  const due = refundDueNow(row, now);
  if (due === null) return;
  // One doubt per charge (FUT-4951): a part held back by a sibling is deferred in one write, no attempt spent.
  const siblings = isPart(row) ? await siblingsOf(ctx.store, row) : [];
  const blockers = blockersOf(row, siblings, now);
  if (blockers.length > 0) return void (await ctx.store.saveIf({ ...row, nextAt: deferredUntil(blockers, now) }, row.version));
  const state = due === 'CLOSE' ? { ...row, claimedAt: now.toISOString() } : nextClaim(now, row);
  // The claim's expiry is its `nextAt`, so the sweep finds a dead claimant; a claim taken over one lost its answer.
  const claimed = await ctx.store.saveIf(withState(row, { ...state, refusal: refusalLeft(row), nextAt: claimExpiry(now) }), row.version);
  if (!claimed) return;
  return due === 'CLOSE' ? close(ctx, claimed) : attempt(ctx, claimed, { siblings, before: row, stored: row });
}

/** The sweep: run the attempts that are due. Answers how many were looked at. */
export async function runDue(ctx: SeriesContext, limit = SWEEP_BATCH): Promise<number> {
  const rows = await ctx.store.due(ctx.clock(), limit);
  for (const row of rows) await runRow(ctx, row);
  return rows.length;
}

export async function findLive(ctx: SeriesContext, key: RefundSeriesKey): Promise<RefundSeriesRow | null> {
  const row = await ctx.store.find(key.provider, key.providerChargeId, key.subject);
  return live(row, key) ? row : null;
}

export function seriesView(ctx: SeriesContext, row: RefundSeriesRow | null): RefundSeriesView | null {
  if (!row || row.settledAt !== null) return null;
  const inFlight = claimHeld(row, ctx.clock());
  return {
    series: row.series,
    attempt: row.attempt,
    of: attemptsOf(row),
    nextAt: inFlight ? null : row.nextAt,
    exhausted: row.exhausted,
    // A part's row is marked before its send: while the send runs, its answer is awaited, not lost.
    refusal: inFlight && isPart(row) && row.refusal === 'UNKNOWN' ? null : row.refusal,
    inFlight,
  };
}

/** Where a new series starts: the stored row, the live one, and a part's siblings with those that hold it back. */
interface SeriesStart {
  stored: RefundSeriesRow | null;
  current: RefundSeriesRow | null;
  siblings: RefundSeriesRow[];
  blockers: RefundSeriesRow[];
}

/** What is stored of `key`; `settled` when its money is back, `running` when a series of it is at work. */
export async function lookAt(ctx: SeriesContext, key: RefundSeriesKey) {
  const stored = await ctx.store.find(key.provider, key.providerChargeId, key.subject);
  const current = live(stored, key) ? stored : null;
  // Settled for THIS claim as money back (refunded, adopted, by hand): nothing is owed through it. A series
  // only ENDED (an undo that kept its claim) is restartable: the host asked, so the money is owed (review R2).
  const settled = stored !== null && !current && stored.boundTo === key.boundTo && stored.settledHow !== 'ENDED';
  return { stored, current, settled, running: running(current, ctx.clock()) };
}

/** A part's siblings, found by its key: a first ask has no row of its own yet (FUT-5306). */
export async function startOf(ctx: SeriesContext, key: RefundSeriesKey, { stored, current }: Pick<SeriesStart, 'stored' | 'current'>): Promise<SeriesStart> {
  const siblings = isPartKey(key) ? await siblingsOf(ctx.store, key) : [];
  return { stored, current, siblings, blockers: blockersOf(current, siblings, ctx.clock()) };
}

/**
 * A new series held back by a sibling: with nothing live stored it is kept as due, so the sweep sends
 * it (attempt 0, nothing asked yet); one that ran out stays pending, for the person to press again. So
 * does a part whose last ask, under any claim, is still open: its row keeps what it knew of that ask,
 * the sweep never sends it unread, and it holds no sibling back (FUT-5306). A live series stored since the
 * start was read is another caller's, of this claim or of a later one: it is left as it is.
 */
export async function waitForSiblings(ctx: SeriesContext, key: RefundSeriesKey, start: SeriesStart, refusal: RefundRetryState['refusal']): Promise<RefundSeriesRow | null> {
  if (start.current) return start.current;
  const waiting = { series: 1, attempt: 0, claimedAt: null, reported: false };
  const { stored } = start;
  const taken = (found: RefundSeriesRow): boolean => found.settledAt !== null || found.version === stored?.version;
  const asked = stored !== null && (sentUnanswered(stored) || askedBefore({ stored, before: ownRow(stored, key) }) !== null);
  const state = asked
    ? { ...waiting, nextAt: null, exhausted: true, refusal: stored.refusal }
    : { ...waiting, nextAt: deferredUntil(start.blockers, ctx.clock()), exhausted: false, refusal };
  return (await open(ctx, key, state, taken)) ?? findLive(ctx, key);
}

/**
 * Claim a NEW series' attempt 1 behind the stored row (or as its insert). A part that ran out with a
 * baseline, or sent with nothing to read it back by, keeps reading "ran out" until its read: a process
 * that dies before it leaves no false doubt, and no part the sweep would send blind again.
 */
function claimNewSeries(ctx: SeriesContext, key: RefundSeriesKey, { stored, current }: SeriesStart, refusal: RefundRetryState['refusal']) {
  const now = ctx.clock();
  const state: RefundRetryState = { ...firstClaim(now, current), refusal, reported: false, nextAt: claimExpiry(now) };
  if (!stored) return ctx.store.insert(newRow(key, state));
  const claimed = { ...stored, ...rowFields(key), ...state, of: undefined, ...baselineFor(stored, key) };
  if (wholeOverNamed(stored, key)) return ctx.store.saveIf({ ...claimed, ...namedAskKept(stored) }, stored.version);
  const unread = isPart(claimed) && (baselineOf(claimed) !== null || sentUnanswered(stored)) ? { exhausted: true, nextAt: null } : {};
  return ctx.store.saveIf({ ...claimed, ...unread }, stored.version);
}

/** Claim and run a new series' attempt 1; answers false when another writer won the claim. */
export async function startSeries(ctx: SeriesContext, key: RefundSeriesKey, start: SeriesStart, refusal: RefundRetryState['refusal']): Promise<boolean> {
  const claimed = await claimNewSeries(ctx, key, start, refusal);
  if (!claimed) return false;
  if (wholeOverNamed(start.stored, key)) {
    await attemptOverNamedAsk(ctx, claimed);
    return true;
  }
  const before = ownRow(start.stored, key);
  await attempt(ctx, claimed, { siblings: start.siblings, before, stored: start.stored });
  return true;
}

/** A series still running, or an attempt of it in flight. */
const running = (current: RefundSeriesRow | null, now: Date): boolean => current !== null && (!current.exhausted || claimHeld(current, now));

/**
 * What is known of a pressed refund before its read. Of a part: its own last answer, whatever claim it was asked
 * under, or, with nothing stored, "it may have been asked" (a release that kept no row of a first
 * attempt; FUT-5306 O2).
 */
function pressedRefusal(key: RefundSeriesKey, { stored, current }: Pick<SeriesStart, 'stored' | 'current'>): RefundRetryState['refusal'] {
  if (!isPartKey(key)) return refusalBefore(stored, current);
  return current ? current.refusal : lastAnswer(stored, 'UNKNOWN');
}

/** "Tentar estornar de novo": a new series, attempt 1 now with a consult; a no-op while one runs (C21, C22). */
export async function pressSeries(ctx: SeriesContext, key: RefundSeriesKey): Promise<RefundSeriesView | null> {
  const seen = await lookAt(ctx, key);
  if (seen.settled) return null;
  // A series still running (or an attempt in flight): the press answers it, never a second one.
  if (seen.running) return seriesView(ctx, seen.current);
  const start = await startOf(ctx, key, seen);
  const refusal = pressedRefusal(key, seen);
  // Another series of the charge may have moved money: the press waits for it (one doubt per charge).
  if (start.blockers.length > 0) return seriesView(ctx, await waitForSiblings(ctx, key, start, refusal));
  await startSeries(ctx, key, start, refusal);
  return seriesView(ctx, await findLive(ctx, key));
}

/** A person settled it: false while an attempt is in flight (C27). */
export async function settleSeriesByHand(ctx: SeriesContext, key: RefundSeriesKey): Promise<boolean> {
  const row = await findLive(ctx, key);
  if (!row) return true;
  if (claimHeld(row, ctx.clock())) return false;
  return (await settle(ctx, row, 'BY_HAND', { refusal: refusalLeft(row) })) !== null;
}

/** The pedido moved on (an undo): the series ends, whatever runs (C29). */
export async function endSeries(ctx: SeriesContext, key: RefundSeriesKey): Promise<void> {
  for (let tries = 0; tries < 3; tries += 1) {
    const row = await findLive(ctx, key);
    if (!row || (await settle(ctx, row, 'ENDED', { refusal: refusalLeft(row) }))) return;
  }
}

/**
 * Open a series whose attempt 1 is due NOW, for the sweep to send (FUT-4740
 * Q2: a refund held before the retry existed). Nothing is sent here, and a
 * charge that already has a row is left as it is: false. `olderAskUnanswered`: see `RefundRetrier.openDue`.
 */
export async function openDueSeries(ctx: SeriesContext, key: RefundSeriesKey, { olderAskUnanswered = false }: OpenDueOptions = {}): Promise<boolean> {
  const now = ctx.clock().toISOString();
  const state: RefundRetryState = { series: 1, attempt: 0, nextAt: now, exhausted: false, refusal: olderAskUnanswered ? 'UNKNOWN' : null, claimedAt: null, reported: false };
  // A part's row says that older ask is still open, so a read that proves nothing never sends it again (FUT-8058).
  const kept = isPartKey(key) && olderAskUnanswered ? { lastSentCents: KEPT_ASK } : {};
  return (await ctx.store.insert({ ...newRow(key, state), ...kept })) !== null;
}

/** A "by hand" that did not hold (the host's own write failed): the series reads pending again, nothing sent (S3). */
export async function reopenByHand(ctx: SeriesContext, key: RefundSeriesKey): Promise<void> {
  const row = await ctx.store.find(key.provider, key.providerChargeId, key.subject);
  if (!row || row.settledHow !== 'BY_HAND' || row.boundTo !== key.boundTo) return;
  await ctx.store.saveIf({ ...row, settledAt: null, settledHow: null, exhausted: true, nextAt: null, claimedAt: null }, row.version);
}
