import type { CaptureRecomposeRef, OverCaptureCause } from './capture-recompose';

/**
 * The keys and the ledger of the recompose's own over-capture records
 * (FUT-1262, FUT-5552), beside `./capture-recompose`, which keeps the flow.
 * A sale recomposed once keys a record per sale and charge; a host that binds
 * an {@link OverCaptureLedger} recomposes a sale again after a later write-off
 * and keys each record per RUN: the frozen total it started from and the live
 * total it found.
 */

/** The record key of one capture's over-capture on one sale, for a sale recomposed once. */
export function overCaptureKey(reference: string, providerChargeId: string): string {
  return `capture-recompose:${reference}:${providerChargeId}`;
}

/** The record key of one capture's over-capture in ONE run: from `frozenTotalCents` to `liveTotalCents` (FUT-5552). */
export function overCaptureRunKey(reference: string, providerChargeId: string, frozenTotalCents: number, liveTotalCents: number): string {
  return `${overCaptureKey(reference, providerChargeId)}@${frozenTotalCents}:${liveTotalCents}`;
}

/** One over-capture record the recompose wrote for a sale and charge, as the host reads it back. */
export interface RecordedOverCapture {
  /** The key it was written under: {@link overCaptureRunKey}, or {@link overCaptureKey} for a record of a release before it. */
  key: string;
  /** The frozen total of the run that wrote it, in cents. */
  frozenTotalCents: number;
  /** The live total that run found, in cents. */
  liveTotalCents: number;
  /** What it records as owed back, in cents. */
  excessCents: number;
  /** Why it was written: a part written off, or a whole refund that did not happen. */
  cause: OverCaptureCause;
  /** Whether it was closed as covered. A closed record holds nothing. */
  closed: boolean;
}

/** What closing a record says: the sale, the record, and the capture whose refund covers it. */
export interface OverCaptureLedgerClose {
  ref: CaptureRecomposeRef;
  record: RecordedOverCapture;
  /**
   * The capture that covers it, and what of it is back or going back: the
   * provider's own figure when it answered one. 0 when nothing went back and
   * the sale's live total simply rose to what was paid again.
   */
  coveredBy: { providerChargeId: string; refundedCents: number };
}

/**
 * The host's ledger of the recompose's own records (FUT-5552).
 *
 * **Precondition: the host runs one sale's recomposes ONE AT A TIME** (a lock
 * or a queue per sale). Each run reads the open records, derives what is still
 * owed back from them, and writes; two runs of one sale interleaved can each
 * count without the other's record and record more than was captured.
 *
 * A record is closed (never deleted: the trail stays) when what it holds is no
 * longer owed back:
 *  - a whole refund of its capture came back REFUNDED in this run;
 *  - a run finds nothing owed back AND the capture reads fully refunded in
 *    `readSettlement`. A host that reports an IN-FLIGHT refund as refunded
 *    there accepts that its records close before the money lands, and
 *    re-opens them if it fails. A conta that merely rose back to what was
 *    paid closes nothing: the records stay open, with a warning;
 *  - a series retries the whole refund: this run's record of the whole capture
 *    follows that series in their place.
 * An ACCEPTED refund (the provider completes it later), a claim another asker
 * holds, or a refund that did not happen closes nothing in its run.
 */
export interface OverCaptureLedger {
  /** Every record the recompose wrote for this sale's capture, closed ones included. */
  list(ref: CaptureRecomposeRef, providerChargeId: string): Promise<RecordedOverCapture[]>;
  /** Close a record as covered. Answers whether this call closed it (false: closed already). */
  close(input: OverCaptureLedgerClose): Promise<boolean>;
}

/** Whether a listed record is THIS run's own refund-not-made record: the fallback that stops a second refund. */
export function isOwnFallback(ref: CaptureRecomposeRef, providerChargeId: string, record: RecordedOverCapture): boolean {
  if (record.cause !== 'REFUND_NOT_MADE') return false;
  if (record.key === overCaptureRunKey(ref.reference, providerChargeId, ref.frozenTotalCents, 0)) return true;
  return record.key === overCaptureKey(ref.reference, providerChargeId) && record.frozenTotalCents === ref.frozenTotalCents;
}
