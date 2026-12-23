import { PaymentsError } from './errors';
import { isRequestTimeout } from './failover';
import { afterRefusal, firstClaim, isNothingToRefund, refundRefusalOf, type RefundRefusal } from './refund-retry';
import type { FirstAttemptOptions, FirstAttemptResult, RefundRetrierGateway } from './refund-series';
import { consult, deadline, endpointFailure, refundInput, report, settle, settled, type SeriesContext } from './refund-series-attempt';
import type { RefundSeriesKey, RefundSeriesRow } from './refund-series-store';
import { baselineMs, lastAnswer } from './refund-series-part';
import { findLive, lookAt, open, startOf, startSeries, waitForSiblings } from './refund-series-steps';
import type { RefundInput } from './refund-input';
import type { RefundSnapshot } from './types';

/**
 * Attempt 1, sent from the host's request (FUT-4740). A whole charge is sent at once and leaves a row
 * only when it is refused. A PART runs the series' own attempt (FUT-5306): its row, claim and baseline
 * are stored BEFORE the send, so an answer that never comes can be read back later.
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

/** Attempt 1, from the host's request: the ONE place it is sent. */
export async function firstAttempt(ctx: SeriesContext, key: RefundSeriesKey, input: FirstInput = {}, options: FirstAttemptOptions = {}): Promise<FirstAttemptResult> {
  if (isPartKey(key)) return firstPart(ctx, key, input, options);
  try {
    const target = { providerChargeId: key.providerChargeId, amountCents: null };
    const snapshot = await ctx.gateway.refund(key.merchant, key.provider, refundInput(target, deadline(ctx), input.reason));
    return { kind: 'REFUNDED', snapshot };
  } catch (error) {
    if (isNothingToRefund(error)) return { kind: 'ADOPTED', refundedCents: await consultedCents(ctx, key) };
    // Decided before anything was sent (not connected, no refund capability): the host's taxonomy.
    if (!endpointFailure(error)) throw error;
    return firstRefusal(ctx, key, error);
  }
}

/** What the series' attempt did, kept for the host's answer: the host records its first attempt itself. */
interface FirstOutcome {
  snapshot: RefundSnapshot | null;
  /** Decided before anything was sent: thrown to the host, as for a whole charge. */
  undispatched: { error: unknown } | null;
  refunded: { snapshot: RefundSnapshot | null; refundedCents: number | null } | null;
  refused: { row: RefundSeriesRow; refusal: RefundRefusal; error: unknown } | null;
}

/**
 * The retrier's context for one first attempt: its host half only writes `out` down. The tracker hears
 * nothing of a call never made, nor of a FAILED answer, which `failedAnswer` reports.
 */
function recording(ctx: SeriesContext, out: FirstOutcome, input: FirstInput): SeriesContext {
  const gateway: RefundRetrierGateway = {
    refund: async (merchant, provider, sent) => {
      try {
        out.snapshot = await ctx.gateway.refund(merchant, provider, { ...sent, ...input });
        return out.snapshot;
      } catch (error) {
        if (!endpointFailure(error) && !isNothingToRefund(error)) out.undispatched = { error };
        throw error;
      }
    },
    refreshCharge: async (...args) => {
      try {
        return await ctx.gateway.refreshCharge(...args);
      } catch (error) {
        if (endpointFailure(error)) throw error;
        // The provider cannot be read at all: the send says why, or goes with nothing to read it back by.
        return { status: 'PAID' };
      }
    },
  };
  return {
    ...ctx,
    gateway,
    // No attempt follows: the save that keeps the answer ends the series, and the row still tells a press what that
    // answer was. An attempt decided before the send is ended by `refusedPart`, which knows its error.
    closing: (row, refusal) => (row.exhausted && !out.undispatched ? settled(ctx, 'ENDED', refusal === 'REFUSED' ? NEVER_ASKED : {}) : {}),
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
async function firstPart(ctx: SeriesContext, key: RefundSeriesKey, input: FirstInput, { nothingStored }: FirstAttemptOptions): Promise<FirstAttemptResult> {
  // Before any read: this attempt may be overtaken while the store answers it.
  const began = ctx.clock();
  // The host has just read that no row is stored: the insert is the look. A row stored since makes it lose, and the
  // part is looked at as ever; a sibling stored since is met by the reads around a part's send, which know none.
  if (nothingStored) {
    const first = await askPart(ctx, key, input, NOTHING_STORED, null);
    if (first) return first;
  }
  const seen = await lookAt(ctx, key);
  const known = alreadyKnown(key, seen, began);
  if (known) return known;
  const start = await startOf(ctx, key, seen);
  const refusal = lastAnswer(seen.stored, null);
  if (start.blockers.length > 0) return waited(ctx, await waitForSiblings(ctx, key, start, refusal));
  const asked = await askPart(ctx, key, input, start, refusal);
  return asked ?? { kind: 'UNKNOWN', error: new Error('a refund of this part is already running'), row: await findLive(ctx, key) };
}

const NOTHING_STORED = { stored: null, current: null, siblings: [], blockers: [] };

/** Claim the part from `start` and run its attempt 1; null when another writer won the claim, with nothing sent. */
async function askPart(ctx: SeriesContext, key: RefundSeriesKey, input: FirstInput, start: Parameters<typeof startSeries>[2], refusal: RefundRefusal | null): Promise<FirstAttemptResult | null> {
  const out: FirstOutcome = { snapshot: null, undispatched: null, refunded: null, refused: null };
  if (!(await startSeries(recording(ctx, out, input), key, start, refusal))) return null;
  if (out.refunded) return refundedPart(out.refunded);
  if (out.refused) return refusedPart(ctx, out, out.refused);
  return waited(ctx, await findLive(ctx, key));
}

const refundedPart = ({ snapshot, refundedCents }: NonNullable<FirstOutcome['refunded']>): FirstAttemptResult =>
  snapshot ? { kind: 'REFUNDED', snapshot } : { kind: 'ADOPTED', refundedCents };

/** Nothing was sent, a sibling goes first: the stored row is due by itself, and the trail says so. */
async function waited(ctx: SeriesContext, row: RefundSeriesRow | null): Promise<FirstAttemptResult> {
  const error = new Error('the refund waits for another refund of the same charge');
  if (row) await ctx.host.attempted(row, 'UNKNOWN', error);
  return { kind: 'UNKNOWN', error, row };
}

/** A part's attempt 1 that did not refund, in the host's terms. */
async function refusedPart(ctx: SeriesContext, out: FirstOutcome, refused: NonNullable<FirstOutcome['refused']>): Promise<FirstAttemptResult> {
  const { row, refusal, error } = refused;
  // Thrown to the host, with no series left behind. A typed error is a decision taken before the send, so nothing says
  // the part was asked; any other may have been thrown over the provider's answer: the row stays UNKNOWN (FUT-8058).
  if (out.undispatched) {
    await settle(ctx, row, 'ENDED', out.undispatched.error instanceof PaymentsError ? { ...NEVER_ASKED, refusal: null } : {});
    throw out.undispatched.error;
  }
  // FAILED is the host's to read (`failedAnswer` writes its trail).
  if (out.snapshot) return { kind: 'REFUNDED', snapshot: out.snapshot };
  if (refusal === 'REFUSED') return { kind: 'REFUSED', error };
  // No attempt follows, and the save of the answer ended the series: the host sees none.
  if (row.settledAt !== null) return { kind: 'UNKNOWN', error, row: null };
  await ctx.host.attempted(row, refusal, error);
  return { kind: refusal, error, row };
}

/** A series ended with nothing back and nothing in doubt: a press starts it over. */
const NEVER_ASKED = { exhausted: false, refundedBeforeCents: null, refundedBeforeAt: null } as const;

/** The amount a whole charge shows refunded, for an adoption attempt 1 met (best effort: null when the read fails). */
async function consultedCents(ctx: SeriesContext, key: RefundSeriesKey): Promise<number | null> {
  const seen = await consult(ctx, { ...key, amountCents: null }, deadline(ctx));
  return seen.kind === 'BACK' ? seen.refundedCents : null;
}
