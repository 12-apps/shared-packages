import { allocateExcess, judgeCapture, type CaptureShare, type CaptureVerdict } from './capture-judgement';
import { refundCaptureOnRequest, type CaptureRefundClaim, type CaptureRefundOutcome } from './refund-on-request';
import type { RefundRefusal } from './refund-retry';
import type { RefundRetrier } from './refund-series';
import {
  isThisRun,
  overCaptureKey,
  overCaptureRunKey,
  type OverCaptureLedger,
  type RecordedOverCapture,
} from './capture-recompose-ledger';
import type { MerchantRef } from './types';

export { overCaptureKey, overCaptureRunKey, type OverCaptureLedger, type RecordedOverCapture } from './capture-recompose-ledger';

/**
 * A SALE RECOMPOSED AFTER ITS PIX LANDED (FUT-1262). A Pix is raised at a frozen
 * total; a line of the sale can still be written off before the money arrives.
 * The confirmation settles exactly as it always did, and AFTER its commit (a
 * durable job of the host's) this runs once per settled sale:
 *
 *  1. It reads the settlement and the live total through the host's stores, and
 *     judges them ({@link judgeCapture}).
 *  2. `OVER` or `REFUND_ALL`: it asks the host to rewrite the sale's total from
 *     the frozen amount to the live one, PREDICATED on the frozen amount, so a
 *     retry finds it rewritten and a total somebody else moved is left alone.
 *  3. `OVER`: the excess is recorded, once per capture holding part of it (only
 *     the captures that fund the frozen total: {@link allocateExcess}), and the
 *     operator alerted for each record this run wrote. Never refunded here.
 *  4. `REFUND_ALL`: every capture still holding money goes back WHOLE through
 *     {@link refundCaptureOnRequest}: the host's one claim per provider charge
 *     (the same claim a short capture's refund takes, so the two lanes never
 *     both send) and the store refund's retrier. A refund that does not happen —
 *     refused, left pending, or impossible (the call throws: no stored charge, a
 *     provider that cannot refund) — falls back to recording that capture whole,
 *     and alerting.
 *
 * EXACTLY ONCE under a retried or duplicated job: the rewrite is predicated, a
 * record is keyed ({@link overCaptureKey}) and the host writes it at most once
 * per key, the alert follows only a record this run wrote, and a capture whose
 * fallback was recorded is never sent for a refund again.
 *
 * AGAIN, after a later write-off (FUT-5552): a host that binds an
 * {@link OverCaptureLedger} may run the recompose once more for the same sale,
 * from the total the previous run wrote (`ref.frozenTotalCents`). Its records
 * are then keyed PER RUN ({@link overCaptureRunKey}), so a second run records
 * its own excess instead of colliding with the first; a first-run record
 * written under the plain key still matches the run whose frozen total it
 * carries. A whole refund after an earlier run's partial record closes that
 * record as covered by the refund, so nothing is owed back twice; a refund that
 * does not happen records only what no earlier record holds. Without a ledger
 * every run keys as before, and nothing changes for the host.
 *
 * Every store throw but the refund's propagates, so the host's job keeps the
 * error and retries; the payment itself is never touched: it is already PAID.
 * The package reads and writes no host table: everything goes through the stores.
 */

/** Which sale to recompose, as the host's job row carries it. */
export interface CaptureRecomposeRef {
  merchant: MerchantRef;
  /** The host's id of what was paid for (the order). */
  reference: string;
  /** The total the charge was raised at, known when the payment settled, in cents. */
  frozenTotalCents: number;
}

/** One capture of the sale. */
export interface RecomposeCapture extends CaptureShare {
  /** The provider the capture came through: its refund goes back the same way. */
  provider: string;
}

/** The settled sale, as the host reads it. */
export interface RecomposeSettlement {
  /** The method the sale was settled with (`PIX`, `CARD`, …). */
  method: string;
  /** Whether the sale is settled; an unsettled one is never recomposed. */
  paid: boolean;
  /** The sale's total now, in cents. */
  totalCents: number;
  /** Every capture for the sale, in the order they were captured. */
  captures: RecomposeCapture[];
}

/** Why an over-capture was recorded. */
export type OverCaptureCause =
  /** Part of the sale was written off: the excess stays with the store until a person refunds it. */
  | 'PARTIAL_WRITE_OFF'
  /** All of it was written off and the whole-capture refund did not happen. */
  | 'REFUND_NOT_MADE';

/** Why a whole-capture refund did not happen: the provider's refusal, or `UNAVAILABLE` when it could not be sent. */
export type OverCaptureRefusal = RefundRefusal | 'UNAVAILABLE';

/** The facts of an over-capture the host records (and alerts on) as an over-payment. */
export interface OverCaptureFacts {
  /** The record's idempotency key: the host writes at most one record per key. */
  key: string;
  merchant: MerchantRef;
  reference: string;
  provider: string;
  providerChargeId: string;
  /** What this capture still holds (captured less refunded), in cents. */
  capturedCents: number;
  /** What of it is above the live total, in cents: the amount owed back. */
  excessCents: number;
  /** The sale's recomposed total, in cents. */
  liveTotalCents: number;
  /** The total the charge was raised at, in cents. */
  frozenTotalCents: number;
  cause: OverCaptureCause;
  /** For `REFUND_NOT_MADE`: why, and whether a background series still retries it. */
  refund: { refusal: OverCaptureRefusal; retrying: boolean; error: string | null } | null;
}

/** What one whole-capture refund came to. */
export interface CaptureRefundStep {
  providerChargeId: string;
  outcome: CaptureRefundOutcome | { kind: 'UNAVAILABLE'; error: unknown } | { kind: 'ALREADY_RECORDED' };
}

/** The host's side: its tables, its composition, its claim, its alert. */
export interface CaptureRecomposeStores {
  /** The settled sale, or null when the host has none for this reference. */
  readSettlement(ref: CaptureRecomposeRef): Promise<RecomposeSettlement | null>;
  /** What the sale's live lines are worth now, through the host's own composition, in cents. */
  composeLiveTotal(ref: CaptureRecomposeRef, settlement: RecomposeSettlement): Promise<number>;
  /**
   * Rewrite the sale's total (and whatever the host composes with it: fees,
   * tax) from `fromTotalCents` to `toTotalCents`, ONLY while it is still
   * `fromTotalCents`. Answers whether this call rewrote it.
   */
  rewriteTotal(input: { ref: CaptureRecomposeRef; fromTotalCents: number; toTotalCents: number }): Promise<boolean>;
  /** Write the over-capture record unless one with `facts.key` exists. Answers whether this call wrote it. */
  recordOverCapture(facts: OverCaptureFacts): Promise<boolean>;
  /** Whether a record with this key exists already. */
  isOverCaptureRecorded(key: string): Promise<boolean>;
  /** Tell the operator about a record this run wrote. A throw is logged, never retried: the record stays. */
  alert(facts: OverCaptureFacts): Promise<void> | void;
  /** The host's one claim on this capture's refund, keyed by its provider charge. */
  refundClaim(ref: CaptureRecomposeRef, capture: RecomposeCapture): CaptureRefundClaim;
  /**
   * The recompose's own records, for a host that recomposes a sale more than
   * once (FUT-5552). Optional: without it, records are keyed per sale and
   * charge ({@link overCaptureKey}) and a sale is recomposed once.
   */
  ledger?: OverCaptureLedger;
  /** The store refund's retrier: attempt 1, and the series a "not yet" opens. */
  retrier: Pick<RefundRetrier, 'firstAttempt'> & Required<Pick<RefundRetrier, 'failedAnswer'>>;
  /** What a refund attempt came to, for the host's trail (an audit, a hint). Not called when the attempt threw. */
  refundAnswered(ref: CaptureRecomposeRef, capture: RecomposeCapture, outcome: CaptureRefundOutcome): Promise<void>;
}

export interface CaptureRecomposeLogger {
  warn(message: string): void;
  error(message: string): void;
}

export interface CaptureRecomposeOptions {
  stores: CaptureRecomposeStores;
  /** The host's cause, carried into the refund series' trail. */
  refundCause?: string;
  /** Carried to the provider with the refund, where it takes one. */
  refundReason?: string;
  /** The package binds no logger. */
  log?: CaptureRecomposeLogger;
}

/** What one run did. */
export interface CaptureRecomposeResult {
  /** Null when the sale was judged; otherwise why it was not, or why the rewrite stopped. */
  skipped: null | 'NO_SETTLEMENT' | 'NOT_PAID' | 'TOTAL_MOVED';
  verdict: CaptureVerdict;
  liveTotalCents: number | null;
  /** Whether THIS run rewrote the total. */
  rewritten: boolean;
  /** The records THIS run wrote. */
  recorded: OverCaptureFacts[];
  /** The whole-capture refunds this run looked at. */
  refunds: CaptureRefundStep[];
  /** The keys of earlier runs' records THIS run closed as covered by a whole refund (FUT-5552). */
  covered: string[];
}

export interface CaptureRecompose {
  recompose(ref: CaptureRecomposeRef): Promise<CaptureRecomposeResult>;
}

const SILENT: CaptureRecomposeLogger = { warn: () => undefined, error: () => undefined };
const DEFAULT_REFUND_CAUSE = 'capture-recompose';

interface Run {
  options: CaptureRecomposeOptions;
  log: CaptureRecomposeLogger;
  ref: CaptureRecomposeRef;
  liveTotalCents: number;
}

export function createCaptureRecompose(options: CaptureRecomposeOptions): CaptureRecompose {
  return { recompose: (ref) => recompose(options, ref) };
}

function skippedResult(skipped: CaptureRecomposeResult['skipped'], verdict: CaptureVerdict, liveTotalCents: number | null): CaptureRecomposeResult {
  return { skipped, verdict, liveTotalCents, rewritten: false, recorded: [], refunds: [], covered: [] };
}

/** This run's record key for a capture: per run with a ledger, per sale and charge without. */
function keyOf(stores: CaptureRecomposeStores, ref: CaptureRecomposeRef, providerChargeId: string): string {
  return stores.ledger ? overCaptureRunKey(ref.reference, providerChargeId, ref.frozenTotalCents) : overCaptureKey(ref.reference, providerChargeId);
}

/** A capture's records split into this run's and the earlier runs' still open; with no ledger, this run's by key alone. */
async function recordsOf(
  stores: CaptureRecomposeStores,
  ref: CaptureRecomposeRef,
  providerChargeId: string,
): Promise<{ thisRun: boolean; earlierOpen: RecordedOverCapture[] }> {
  if (!stores.ledger) return { thisRun: await stores.isOverCaptureRecorded(overCaptureKey(ref.reference, providerChargeId)), earlierOpen: [] };
  const records = await stores.ledger.list(ref, providerChargeId);
  return {
    thisRun: records.some((record) => isThisRun(ref, providerChargeId, record)),
    earlierOpen: records.filter((record) => !record.closed && !isThisRun(ref, providerChargeId, record)),
  };
}

async function recompose(options: CaptureRecomposeOptions, ref: CaptureRecomposeRef): Promise<CaptureRecomposeResult> {
  const { stores } = options;
  const settlement = await stores.readSettlement(ref);
  if (settlement === null) return skippedResult('NO_SETTLEMENT', { kind: 'NONE' }, null);
  if (!settlement.paid) return skippedResult('NOT_PAID', { kind: 'NONE' }, null);
  const liveTotalCents = await stores.composeLiveTotal(ref, settlement);
  const verdict = judgeCapture({
    method: settlement.method,
    capturedCents: sum(settlement.captures, (c) => c.capturedCents),
    refundedCents: sum(settlement.captures, (c) => Math.min(c.refundedCents, c.capturedCents)),
    liveTotalCents,
    frozenTotalCents: ref.frozenTotalCents,
  });
  if (verdict.kind === 'NONE') return skippedResult(null, verdict, liveTotalCents);
  const log = options.log ?? SILENT;
  const rewrite = await rewriteToLive(stores, ref, settlement.totalCents, liveTotalCents);
  if (rewrite === 'MOVED') {
    log.warn(
      `capture recompose ${ref.reference}: the total moved (${settlement.totalCents}, frozen ${ref.frozenTotalCents}, live ${liveTotalCents}): left alone, nothing recorded`,
    );
    return skippedResult('TOTAL_MOVED', verdict, liveTotalCents);
  }
  const run: Run = { options, log, ref, liveTotalCents };
  const result: CaptureRecomposeResult = { skipped: null, verdict, liveTotalCents, rewritten: rewrite === 'REWRITTEN', recorded: [], refunds: [], covered: [] };
  if (verdict.kind === 'OVER') {
    for (const share of allocateExcess(settlement.captures, verdict.excessCents, ref.frozenTotalCents)) {
      await record(run, result, share.capture, share.excessCents, null);
    }
  } else {
    for (const capture of settlement.captures) await refundWhole(run, result, capture);
  }
  return result;
}

/** The predicated rewrite: done already, done now, or moved by somebody else (left alone). */
async function rewriteToLive(
  stores: CaptureRecomposeStores,
  ref: CaptureRecomposeRef,
  totalCents: number,
  liveTotalCents: number,
): Promise<'ALREADY' | 'REWRITTEN' | 'MOVED'> {
  if (totalCents === liveTotalCents) return 'ALREADY';
  if (totalCents !== ref.frozenTotalCents) return 'MOVED';
  const won = await stores.rewriteTotal({ ref, fromTotalCents: ref.frozenTotalCents, toTotalCents: liveTotalCents });
  return won ? 'REWRITTEN' : 'MOVED';
}

function heldBy(capture: RecomposeCapture): number {
  return Math.max(0, capture.capturedCents - capture.refundedCents);
}

/** Record one capture's over-capture; alert only when this call wrote it. */
async function record(
  run: Run,
  result: CaptureRecomposeResult,
  capture: RecomposeCapture,
  excessCents: number,
  refund: OverCaptureFacts['refund'],
): Promise<void> {
  const { ref } = run;
  const { stores } = run.options;
  // A plain-key record of this very run (a release before per-run keys) is this run's record: never a second one.
  if (stores.ledger && refund === null && (await recordsOf(stores, ref, capture.providerChargeId)).thisRun) return;
  const facts: OverCaptureFacts = {
    key: keyOf(stores, ref, capture.providerChargeId),
    merchant: ref.merchant,
    reference: ref.reference,
    provider: capture.provider,
    providerChargeId: capture.providerChargeId,
    capturedCents: heldBy(capture),
    excessCents,
    liveTotalCents: run.liveTotalCents,
    frozenTotalCents: ref.frozenTotalCents,
    cause: refund === null ? 'PARTIAL_WRITE_OFF' : 'REFUND_NOT_MADE',
    refund,
  };
  if (!(await stores.recordOverCapture(facts))) return;
  result.recorded.push(facts);
  try {
    await run.options.stores.alert(facts);
  } catch (error) {
    run.log.error(`capture recompose ${ref.reference}: the over-capture alert for ${capture.providerChargeId} failed: ${messageOf(error)}`);
  }
}

/** Send one capture back whole, under its one claim; record it whole when that does not happen. */
async function refundWhole(run: Run, result: CaptureRecomposeResult, capture: RecomposeCapture): Promise<void> {
  const held = heldBy(capture);
  if (held === 0) return;
  const { stores } = run.options;
  const { ref } = run;
  // Only THIS run's fallback record stops the refund; an earlier run's partial record is covered by it (FUT-5552).
  const records = await recordsOf(stores, ref, capture.providerChargeId);
  if (records.thisRun) {
    result.refunds.push({ providerChargeId: capture.providerChargeId, outcome: { kind: 'ALREADY_RECORDED' } });
    return;
  }
  // What a refund that does not happen still has to record: what no earlier record holds already.
  const unrecorded = Math.max(0, held - sum(records.earlierOpen, (record) => record.excessCents));
  let outcome: CaptureRefundOutcome;
  try {
    outcome = await refundCaptureOnRequest(stores.retrier, stores.refundClaim(ref, capture), {
      merchant: ref.merchant,
      provider: capture.provider,
      providerChargeId: capture.providerChargeId,
      reference: ref.reference,
      boundTo: capture.providerChargeId,
      cause: run.options.refundCause ?? DEFAULT_REFUND_CAUSE,
      ...(run.options.refundReason ? { reason: run.options.refundReason } : {}),
    });
  } catch (error) {
    run.log.warn(`capture recompose ${ref.reference}: the refund of ${capture.providerChargeId} could not be sent: ${messageOf(error)}`);
    result.refunds.push({ providerChargeId: capture.providerChargeId, outcome: { kind: 'UNAVAILABLE', error } });
    await recordFallback(run, result, capture, unrecorded, { refusal: 'UNAVAILABLE', retrying: false, error: messageOf(error) });
    return;
  }
  result.refunds.push({ providerChargeId: capture.providerChargeId, outcome });
  await stores.refundAnswered(ref, capture, outcome);
  if (outcome.kind === 'PENDING') {
    await recordFallback(run, result, capture, unrecorded, { refusal: outcome.refusal, retrying: outcome.retrying, error: null });
  } else if (outcome.kind === 'REFUNDED' || outcome.kind === 'ACCEPTED') {
    await coverEarlier(run, result, capture, records.earlierOpen, held);
  }
}

/** A whole refund that did not happen: recorded, for what no earlier record holds. Nothing left unrecorded, nothing written. */
async function recordFallback(
  run: Run,
  result: CaptureRecomposeResult,
  capture: RecomposeCapture,
  unrecordedCents: number,
  refund: NonNullable<OverCaptureFacts['refund']>,
): Promise<void> {
  if (unrecordedCents > 0) await record(run, result, capture, unrecordedCents, refund);
}

/** The whole refund covers what earlier runs recorded as owed back on this capture: each such record is closed. */
async function coverEarlier(run: Run, result: CaptureRecomposeResult, capture: RecomposeCapture, earlier: RecordedOverCapture[], refundedCents: number): Promise<void> {
  const { ledger } = run.options.stores;
  if (!ledger) return;
  for (const record of earlier) {
    const closed = await ledger.close({ ref: run.ref, record, coveredBy: { providerChargeId: capture.providerChargeId, refundedCents } });
    if (closed) result.covered.push(record.key);
  }
}

function sum<T>(items: readonly T[], of: (item: T) => number): number {
  return items.reduce((total, item) => total + of(item), 0);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
