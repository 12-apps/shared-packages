import { isRequestTimeout } from './failover';
import { afterRefusal, claimHeld, firstClaim, isNothingToRefund, refundRefusalOf, type RefundRefusal } from './refund-retry';
import type { FirstAttemptResult, RefundRetrierGateway } from './refund-series';
import { deadline, endpointFailure, report, sendOne, settle, type SeriesContext } from './refund-series-attempt';
import type { RefundSeriesKey, RefundSeriesRow } from './refund-series-store';
import { baselineMs, isPart, lastAnswer, NO_BASELINE, partStillOpen } from './refund-series-part';
import { claimNewSeries, findLive, lookAt, open, startOf, startSeries, waitForSiblings } from './refund-series-steps';
import { consultedCents } from './refund-series-told';
import type { RefundInput } from './refund-input';
import type { RefundSnapshot } from './types';

/**
 * Attempt 1, sent from the host's request (FUT-4740). Its row and claim are stored BEFORE the send, so an
 * answer that never comes, or that nobody could record, is read back later. A PART runs the series' own
 * attempt, with its baseline (FUT-5306); a whole charge nobody asked before is sent with no read (FUT-8466).
 */

/** A refusal of attempt 1: none for good opens a series; "not yet" and no answer do (I4). */
async function firstRefusal(ctx: SeriesContext, key: RefundSeriesKey, error: unknown): Promise<FirstAttemptResult> {
  const refusal = isRequestTimeout(error) ? 'UNKNOWN' : refundRefusalOf(error);
  if (refusal === 'REFUSED') {
    report(ctx, key, refusal, error);
    return { kind: 'REFUSED', error };
  }
  // No answer on a PART: nothing can tell later whether it went back, so no series opens (B2).
  if (refusal === 'UNKNOWN' && (key.amountCents ?? null) !== null) {
    report(ctx, key, refusal, error);
    return { kind: 'UNKNOWN', error, row: null };
  }
  const now = ctx.clock();
  const row = await open(ctx, key, afterRefusal({ ...firstClaim(now, null), reported: false }, refusal, now));
  if (row) await ctx.host.attempted(row, refusal, error);
  return { kind: refusal, error, row };
}

/**
 * Attempt 1 the provider ANSWERED with a FAILED refund (FUT-612): nothing went
 * back, and the answer does not say whether a later one would take. Read as no
 * answer, so the series opens on the no-answer schedule — every later attempt
 * consults the charge first, and a refund that landed after all is adopted —
 * and the trail is written, as for any refusal of attempt 1. A part's row is
 * already stored: only its trail is left to write.
 */
export async function firstFailedAnswer(ctx: SeriesContext, key: RefundSeriesKey): Promise<FirstAttemptResult> {
  const error = new Error(`the provider answered the refund of ${key.providerChargeId} FAILED`);
  const row = isPartKey(key) ? await findLive(ctx, key) : null;
  if (!row) return firstRefusal(ctx, key, error);
  await ctx.host.attempted(row, 'UNKNOWN', error);
  return { kind: 'UNKNOWN', error, row };
}

const isPartKey = (key: RefundSeriesKey): boolean => (key.amountCents ?? null) !== null;

type FirstInput = Partial<Pick<RefundInput, 'reason'>>;

/** Attempt 1, from the host's request. */
export const firstAttempt = (ctx: SeriesContext, key: RefundSeriesKey, input: FirstInput = {}): Promise<FirstAttemptResult> =>
  isPartKey(key) ? firstPart(ctx, key, input) : firstWhole(ctx, key, input);

/** What the series' attempt did, kept for the host's answer: the host records its first attempt itself. */
interface FirstOutcome {
  snapshot: RefundSnapshot | null;
  /** What the provider's answer to the send was, when it was an error. */
  thrown: { error: unknown } | null;
  /** Decided before anything was sent: thrown to the host, as for a whole charge. */
  undispatched: { error: unknown } | null;
  refunded: { snapshot: RefundSnapshot | null; refundedCents: number | null } | null;
  refused: { row: RefundSeriesRow; refusal: RefundRefusal; error: unknown } | null;
}

/**
 * The retrier's context for one first attempt: its host half only writes `out` down. The tracker hears
 * nothing of a call never made, nor of a FAILED answer, which `failedAnswer` reports.
 */
function recording(ctx: SeriesContext, out: FirstOutcome, input: FirstInput, maybeAsked = false): SeriesContext {
  const gateway: RefundRetrierGateway = {
    refund: async (merchant, provider, sent) => {
      try {
        out.snapshot = await ctx.gateway.refund(merchant, provider, { ...sent, ...input });
        return out.snapshot;
      } catch (error) {
        out.thrown = { error };
        if (!endpointFailure(error) && !isNothingToRefund(error)) out.undispatched = { error };
        throw error;
      }
    },
    refreshCharge: async (...args) => {
      try {
        return await ctx.gateway.refreshCharge(...args);
      } catch (error) {
        // Asked before, with no answer: what cannot be read is never sent over (FUT-8801).
        if (endpointFailure(error) || maybeAsked) throw error;
        // The provider cannot be read at all: the send says why, or goes with nothing to read it back by.
        return { status: 'PAID' };
      }
    },
  };
  return {
    ...ctx,
    hostRecords: true,
    gateway,
    onProviderFailure: (failure) => (out.undispatched || out.snapshot ? undefined : ctx.onProviderFailure?.(failure)),
    host: {
      stillOwed: async () => true,
      refunded: async (_row, { snapshot, refundedCents }) => void (out.refunded = { snapshot, refundedCents: refundedCents ?? null }),
      attempted: async (row, refusal, error) => void (out.refused = { row, refusal, error }),
    },
  };
}

/** Out of attempts on the provider's own "no" or "not yet", with no attempt in flight: nothing of it left, and only a person asks it again. */
const gaveUpOnNo = (row: RefundSeriesRow): boolean => row.exhausted && row.claimedAt === null && (row.refusal === 'REFUSED' || row.refusal === 'NOT_YET');

/**
 * Asked since `began`: a newer claim's ask, never the one this attempt's cancel follows, whose "no" took a
 * provider's round trip before `began`. The same instant is a newer one too: to hold costs a press, to send over
 * it can refund twice. A row with no baseline (no refunded total to read) does not say when it was asked.
 */
const askedSince = (row: RefundSeriesRow, began: Date): boolean => baselineMs(row) >= began.getTime();

/** Another claim's series that may still move money, by itself or by an ask nobody answered, or that a newer claim opened. */
const openElsewhere = ({ stored, current }: Pick<Awaited<ReturnType<typeof lookAt>>, 'stored' | 'current'>, began: Date): boolean =>
  stored?.settledAt === null && !current && (!gaveUpOnNo(stored) || askedSince(stored, began));

/**
 * Another claim's refund of this part settled since `began`, the same instant too: its money went back, by the
 * provider or by hand, while this attempt stood still. One settled before is a finished refund, and the cancel that
 * follows it is sent; one ENDED by an undo gave nothing back.
 */
const paidElsewhere = (stored: RefundSeriesRow | null, began: Date): boolean =>
  !!stored?.settledAt && stored.settledHow !== 'ENDED' && Date.parse(stored.settledAt) >= began.getTime();

/** What the stored row answers by itself, with nothing sent and nothing written. */
function alreadyKnown(key: RefundSeriesKey, seen: Awaited<ReturnType<typeof lookAt>>, began: Date): FirstAttemptResult | null {
  if (seen.settled) return { kind: 'ADOPTED', refundedCents: key.amountCents ?? null };
  if (seen.running) return { kind: 'UNKNOWN', error: new Error('a refund of this part is already running'), row: seen.current };
  // Never sent over from here; a press still can (FUT-5306). It is a newer claim's series, or one its undo did not
  // end. An undo ends nothing once its host has freed the claim, as a host does on a "no": a series that gave up on
  // one stays open, and is no reason to hold the refund of the cancel that follows, unless it was asked since.
  if (openElsewhere(seen, began)) return { kind: 'UNKNOWN', error: new Error('another refund of this part has an open series'), row: null };
  // Nor sent again: a newer claim was paid. A row of this claim's own is not here: `settled` answered it above.
  if (paidElsewhere(seen.stored, began)) return { kind: 'UNKNOWN', error: new Error('another refund of this part was paid meanwhile'), row: null };
  return null;
}

/** A part's attempt 1: the series' own attempt, claimed behind a stored row and held back by its siblings. */
async function firstPart(ctx: SeriesContext, key: RefundSeriesKey, input: FirstInput): Promise<FirstAttemptResult> {
  // Before any read: this attempt may be overtaken while the store answers it.
  const began = ctx.clock();
  const seen = await lookAt(ctx, key);
  const known = alreadyKnown(key, seen, began);
  if (known) return known;
  const start = await startOf(ctx, key, seen);
  const refusal = lastAnswer(seen.stored, null);
  if (start.blockers.length > 0) return waited(ctx, await waitForSiblings(ctx, key, start, refusal));
  const out = nothingYet();
  const ran = await startSeries(recording(ctx, out, input), key, start, refusal);
  if (out.refunded) return refundedFirst(out.refunded);
  if (out.refused) return refusedFirst(ctx, out, out.refused, partStillOpen(seen.stored));
  const row = await findLive(ctx, key);
  return ran ? waited(ctx, row) : { kind: 'UNKNOWN', error: new Error('a refund of this part is already running'), row };
}

const nothingYet = (): FirstOutcome => ({ snapshot: null, thrown: null, undispatched: null, refunded: null, refused: null });

/**
 * A whole charge's attempt 1 (FUT-8466). The insert is the claim: a charge nobody asked before is sent behind it,
 * with no read added; one that has a row is looked at first.
 */
async function firstWhole(ctx: SeriesContext, key: RefundSeriesKey, input: FirstInput): Promise<FirstAttemptResult> {
  const claimed = await claimNewSeries(ctx, key, { stored: null, current: null }, null);
  if (!claimed) return wholeAgain(ctx, key, input);
  const out = nothingYet();
  const never = { cents: null, said: { refusal: null }, siblings: [] };
  return answeredWhole(ctx, key, out, () => sendOne(recording(ctx, out, input), claimed, deadline(ctx), never));
}

/** The charge has a row already, of this claim or of one before: a series at work is left to it, any other ask is read back first. */
async function wholeAgain(ctx: SeriesContext, key: RefundSeriesKey, input: FirstInput): Promise<FirstAttemptResult> {
  const seen = await lookAt(ctx, key);
  const { stored, current } = seen;
  if (seen.settled) return { kind: 'ADOPTED', refundedCents: await consultedCents(ctx, key) };
  const busy: FirstAttemptResult = { kind: 'UNKNOWN', error: new Error('a refund of this charge is already running'), row: current };
  if (seen.running || (stored !== null && claimHeld(stored, ctx.clock()))) return busy;
  const out = nothingYet();
  const maybeAsked = stored?.refusal === 'UNKNOWN';
  let ran = false;
  const result = await answeredWhole(ctx, key, out, async () => {
    ran = await startSeries(recording(ctx, out, input, maybeAsked), key, { ...seen, siblings: [], blockers: [] }, current?.refusal ?? null);
  });
  return ran ? result : { ...busy, row: await findLive(ctx, key) };
}

/** Our own store's error after the money went back: said to the host, and never allowed to change its answer. */
function reportStore(ctx: SeriesContext, { merchant, provider, providerChargeId, reference, subject }: RefundSeriesKey, error: unknown): void {
  const tell = async () => ctx.onStoreFailure?.({ merchant, provider, providerChargeId, reference, subject, error });
  tell().catch(() => undefined);
}

/** Run a whole charge's attempt, and say what it came to in the host's terms. */
async function answeredWhole(ctx: SeriesContext, key: RefundSeriesKey, out: FirstOutcome, run: () => Promise<unknown>): Promise<FirstAttemptResult> {
  try {
    await run();
  } catch (error) {
    // The money is back and only the row could not say so: the host records it, and the sweep reads the row's claim back.
    if (!out.refunded) throw error;
    reportStore(ctx, key, error);
  }
  if (out.refunded) return out.refunded.snapshot ? refundedFirst(out.refunded) : { kind: 'ADOPTED', refundedCents: await consultedCents(ctx, key) };
  return out.refused ? refusedFirst(ctx, out, out.refused) : undoneMeanwhile(out);
}

/** The pedido moved on while the provider answered: no series is left, and the host still hears what was answered. */
function undoneMeanwhile({ undispatched, snapshot, thrown }: FirstOutcome): FirstAttemptResult {
  if (undispatched) throw undispatched.error;
  if (snapshot) return { kind: 'REFUNDED', snapshot };
  const error = thrown?.error ?? new Error('the refund ended before it was asked');
  const refusal = isRequestTimeout(error) ? 'UNKNOWN' : refundRefusalOf(error);
  return refusal === 'REFUSED' ? { kind: refusal, error } : { kind: refusal, error, row: null };
}

const refundedFirst = ({ snapshot, refundedCents }: NonNullable<FirstOutcome['refunded']>): FirstAttemptResult =>
  snapshot ? { kind: 'REFUNDED', snapshot } : { kind: 'ADOPTED', refundedCents };

/** Nothing was sent, a sibling goes first: the stored row is due by itself, and the trail says so. */
async function waited(ctx: SeriesContext, row: RefundSeriesRow | null): Promise<FirstAttemptResult> {
  const error = new Error('the refund waits for another refund of the same charge');
  if (row) await ctx.host.attempted(row, 'UNKNOWN', error);
  return { kind: 'UNKNOWN', error, row };
}

/** An attempt 1 that did not refund, in the host's terms. `askedYet`: an ask of the part before this one has no answer. */
async function refusedFirst(ctx: SeriesContext, out: FirstOutcome, refused: NonNullable<FirstOutcome['refused']>, askedYet = false): Promise<FirstAttemptResult> {
  const { row, refusal, error } = refused;
  // Nothing was sent: no series is left behind, and the row says of the asks before what it did.
  if (out.undispatched) {
    await settle(ctx, row, 'ENDED', unsentFirst(row, askedYet));
    throw out.undispatched.error;
  }
  // No attempt follows: the host sees no series, and the row still tells a press what the part's last answer was.
  if (row.exhausted) await settle(ctx, row, 'ENDED', refusal === 'REFUSED' && row.refusal === refusal ? neverAsked(row) : {});
  // FAILED is the host's to read (`failedAnswer` writes its trail).
  if (out.snapshot) return { kind: 'REFUNDED', snapshot: out.snapshot };
  if (refusal === 'REFUSED') return { kind: 'REFUSED', error };
  if (row.exhausted) return { kind: 'UNKNOWN', error, row: null };
  await ctx.host.attempted(row, refusal, error);
  return { kind: refusal, error, row };
}

/** A series ended with nothing back and nothing in doubt: a press starts it over. */
const neverAsked = (row: RefundSeriesRow) => ({ exhausted: false, ...(isPart(row) ? NO_BASELINE : {}) });

/** An attempt 1 that never left: an ask open before it is kept, with the baseline to read it back by (FUT-9338). */
const unsentFirst = (row: RefundSeriesRow, askedYet: boolean) =>
  askedYet ? {} : { ...neverAsked(row), refusal: row.amountCents === null ? row.refusal : null };
