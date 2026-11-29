import type { CaptureRecomposeRef } from './capture-recompose';

/**
 * The keys and the ledger of the recompose's own over-capture records
 * (FUT-1262, FUT-5552), beside `./capture-recompose`, which keeps the flow.
 * A sale recomposed once keys a record per sale and charge; a host that binds
 * an {@link OverCaptureLedger} recomposes a sale again after a later write-off
 * and keys each record per run, from the frozen total that run started from.
 */

/** The record key of one capture's over-capture on one sale, for a sale recomposed once. */
export function overCaptureKey(reference: string, providerChargeId: string): string {
  return `capture-recompose:${reference}:${providerChargeId}`;
}

/** The record key of one capture's over-capture in ONE run, the run from `frozenTotalCents` (FUT-5552). */
export function overCaptureRunKey(reference: string, providerChargeId: string, frozenTotalCents: number): string {
  return `${overCaptureKey(reference, providerChargeId)}@${frozenTotalCents}`;
}

/** One over-capture record the recompose wrote for a sale and charge, as the host reads it back. */
export interface RecordedOverCapture {
  /** The key it was written under: {@link overCaptureRunKey}, or {@link overCaptureKey} for a record of a release before it. */
  key: string;
  /** The frozen total of the run that wrote it, in cents. */
  frozenTotalCents: number;
  /** What it records as owed back, in cents. */
  excessCents: number;
  /** Whether it was closed as covered by a later whole refund. A closed record holds nothing. */
  closed: boolean;
}

/** The host's ledger of the recompose's own records (FUT-5552). */
export interface OverCaptureLedger {
  /** Every record the recompose wrote for this sale's capture, closed ones included. */
  list(ref: CaptureRecomposeRef, providerChargeId: string): Promise<RecordedOverCapture[]>;
  /**
   * Close an earlier run's record as covered by the whole refund of its
   * capture, so a person refunds nothing twice. Answers whether this call
   * closed it (false: closed already).
   */
  close(input: { ref: CaptureRecomposeRef; record: RecordedOverCapture; coveredBy: { providerChargeId: string; refundedCents: number } }): Promise<boolean>;
}

/** Whether a listed record is THIS run's: its own key, or a plain-key record written by the run from the same frozen total. */
export function isThisRun(ref: CaptureRecomposeRef, providerChargeId: string, record: RecordedOverCapture): boolean {
  if (record.key === overCaptureRunKey(ref.reference, providerChargeId, ref.frozenTotalCents)) return true;
  return record.key === overCaptureKey(ref.reference, providerChargeId) && record.frozenTotalCents === ref.frozenTotalCents;
}
