import type {
  CaptureRecomposeLogger,
  CaptureRecomposeOptions,
  CaptureRecomposeRef,
  CaptureRecomposeResult,
  CaptureRecomposeStores,
  OverCaptureFacts,
  RecomposeCapture,
} from './capture-recompose';
import { refundCaptureOnRequest, type CaptureRefundOutcome } from './refund-on-request';

/**
 * The steps both recompose flows share (FUT-1262, FUT-5552): the predicated
 * rewrite, one record with its alert, and one whole-capture refund under the
 * host's claim. The flows themselves are `./capture-recompose` (a sale
 * recomposed once) and `./capture-recompose-again` (with a ledger).
 */

export const SILENT: CaptureRecomposeLogger = { warn: () => undefined, error: () => undefined };
const DEFAULT_REFUND_CAUSE = 'capture-recompose';

/** One run: its options, its logger, the sale and the live total it composed. */
export interface Run {
  options: CaptureRecomposeOptions;
  log: CaptureRecomposeLogger;
  ref: CaptureRecomposeRef;
  liveTotalCents: number;
}

/** The predicated rewrite: done already, done now, or moved by somebody else (left alone). */
export async function rewriteToLive(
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

export function heldBy(capture: RecomposeCapture): number {
  return Math.max(0, capture.capturedCents - capture.refundedCents);
}

/** Record one capture's over-capture under `key`; alert only when this call wrote it. */
export async function record(
  run: Run,
  result: CaptureRecomposeResult,
  capture: RecomposeCapture,
  excessCents: number,
  refund: OverCaptureFacts['refund'],
  key: string,
): Promise<void> {
  const { ref } = run;
  const facts: OverCaptureFacts = {
    key,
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
  if (!(await run.options.stores.recordOverCapture(facts))) return;
  result.recorded.push(facts);
  try {
    await run.options.stores.alert(facts);
  } catch (error) {
    run.log.error(`capture recompose ${ref.reference}: the over-capture alert for ${capture.providerChargeId} failed: ${messageOf(error)}`);
  }
}

/** What one whole refund came to: an answer the host has recorded, or a call that could not be sent. */
export type SentRefund = { kind: 'ANSWERED'; outcome: CaptureRefundOutcome } | { kind: 'UNAVAILABLE'; error: unknown };

/** Send one capture back whole under its one claim, add the step to the result, and hand the answer to the host's trail. */
export async function sendWholeRefund(run: Run, result: CaptureRecomposeResult, capture: RecomposeCapture): Promise<SentRefund> {
  const { stores } = run.options;
  const { ref } = run;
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
    return { kind: 'UNAVAILABLE', error };
  }
  result.refunds.push({ providerChargeId: capture.providerChargeId, outcome });
  await stores.refundAnswered(ref, capture, outcome);
  return { kind: 'ANSWERED', outcome };
}

export function sum<T>(items: readonly T[], of: (item: T) => number): number {
  return items.reduce((total, item) => total + of(item), 0);
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
