import { allocateExcess, judgeCapture, RECOMPOSED_METHOD } from './capture-judgement';
import type { CaptureRecomposeOptions, CaptureRecomposeRef, CaptureRecomposeResult, RecomposeCapture, RecomposeSettlement } from './capture-recompose';
import { isOwnFallback, overCaptureRunKey, type OverCaptureLedger, type RecordedOverCapture } from './capture-recompose-ledger';
import { heldBy, messageOf, record, rewriteToLive, sendWholeRefund, SILENT, sum, type Run, type SentRefund } from './capture-recompose-steps';

/**
 * A sale recomposed AGAIN after a later write-off (FUT-5552), for a host that
 * binds an {@link OverCaptureLedger} (and runs one sale's recomposes one at a
 * time: the ledger's precondition).
 *
 * What is owed back is derived from the ledger, not from the run's own frozen
 * total: `min(net, funding) − live − open records`, where `funding` is the
 * highest frozen total any run of the sale started from (what the Pix was
 * raised at). So a retry records nothing twice, a run after a line was added
 * back records only the rest, and open records + refunds = captured − live.
 *
 *  - Nothing owed back: a capture that reads fully refunded has its open
 *    records closed as covered (this also finishes a run that died between a
 *    refund and its close); one still holding money keeps them open, warned.
 *  - `OVER`: the rest is recorded under this run's key and alerted.
 *  - `REFUND_ALL`: each capture goes back whole. REFUNDED closes the earlier
 *    records; a series still retrying it records the whole capture in their
 *    place; a refund that did not happen records only what no earlier record
 *    holds; ACCEPTED and a claim another asker holds close nothing.
 */

interface Book {
  capture: RecomposeCapture;
  records: RecordedOverCapture[];
}

const openOf = (records: readonly RecordedOverCapture[]): RecordedOverCapture[] => records.filter((r) => !r.closed);

export async function recomposeWithLedger(
  options: CaptureRecomposeOptions,
  ledger: OverCaptureLedger,
  ref: CaptureRecomposeRef,
  settlement: RecomposeSettlement,
  liveTotalCents: number,
): Promise<CaptureRecomposeResult> {
  const { stores } = options;
  const log = options.log ?? SILENT;
  const run: Run = { options, log, ref, liveTotalCents };
  const books: Book[] = [];
  for (const capture of settlement.captures) books.push({ capture, records: await ledger.list(ref, capture.providerChargeId) });
  const openCents = sum(books, (book) => sum(openOf(book.records), (r) => r.excessCents));
  const fundingCents = Math.max(ref.frozenTotalCents, ...books.flatMap((book) => book.records.map((r) => r.frozenTotalCents)));
  const verdict = judgeCapture({
    method: settlement.method,
    capturedCents: sum(settlement.captures, (c) => c.capturedCents),
    refundedCents: sum(settlement.captures, (c) => Math.min(c.refundedCents, c.capturedCents)),
    liveTotalCents,
    frozenTotalCents: fundingCents,
  });
  const result: CaptureRecomposeResult = { skipped: null, verdict, liveTotalCents, rewritten: false, recorded: [], refunds: [], covered: [] };
  if (verdict.kind === 'NONE') {
    if (settlement.method === RECOMPOSED_METHOD) await settleNothingOwed(ledger, run, result, books);
    return result;
  }
  const rewrite = await rewriteToLive(stores, ref, settlement.totalCents, liveTotalCents);
  if (rewrite === 'MOVED') {
    log.warn(`capture recompose ${ref.reference}: the total moved (${settlement.totalCents}, frozen ${ref.frozenTotalCents}, live ${liveTotalCents}): left alone, nothing recorded`);
    return { ...result, skipped: 'TOTAL_MOVED' };
  }
  result.rewritten = rewrite === 'REWRITTEN';
  if (verdict.kind === 'OVER') await recordRest(run, result, books, verdict.excessCents - openCents, fundingCents - openCents);
  else for (const book of books) await refundBook(ledger, run, result, book);
  return result;
}

/**
 * Nothing owed back now. A capture that reads fully refunded covers its open
 * records: they are closed (this finishes a run that died between a refund and
 * its close). A capture still holding money keeps them OPEN even when the conta
 * merely rose back to what was paid: a closed record keeps its key, and a later
 * run from the same totals would find it taken (review r2, B4). Left for a
 * person, with a warning.
 */
async function settleNothingOwed(ledger: OverCaptureLedger, run: Run, result: CaptureRecomposeResult, books: Book[]): Promise<void> {
  for (const book of books) {
    const open = openOf(book.records);
    if (open.length === 0) continue;
    if (heldBy(book.capture) === 0) {
      await closeOpen(ledger, run, result, book.capture, open, Math.min(book.capture.refundedCents, book.capture.capturedCents));
    } else {
      run.log.warn(
        `capture recompose ${run.ref.reference}: nothing is owed back at live ${run.liveTotalCents}, yet ${book.capture.providerChargeId} still holds money and ${sum(open, (r) => r.excessCents)} stays recorded: left for a person`,
      );
    }
  }
}

/** The part of what is owed back no open record holds, allocated over the captures past what each already holds. */
async function recordRest(run: Run, result: CaptureRecomposeResult, books: Book[], restCents: number, unrecordedFundingCents: number): Promise<void> {
  const { ref, liveTotalCents } = run;
  if (restCents < 0) {
    run.log.warn(`capture recompose ${ref.reference}: the open records hold ${-restCents} more than is owed back at live ${liveTotalCents}: left for a person`);
  }
  if (restCents <= 0) return;
  const shares = books.map((book) => ({
    ...book.capture,
    excessRecordedCents: (book.capture.excessRecordedCents ?? 0) + sum(openOf(book.records), (r) => r.excessCents),
  }));
  for (const share of allocateExcess(shares, restCents, unrecordedFundingCents)) {
    const key = overCaptureRunKey(ref.reference, share.capture.providerChargeId, ref.frozenTotalCents, liveTotalCents);
    await record(run, result, share.capture, share.excessCents, null, key);
  }
}

/** One capture of a sale with nothing left to pay for: back whole, and its earlier records closed once it is. */
async function refundBook(ledger: OverCaptureLedger, run: Run, result: CaptureRecomposeResult, book: Book): Promise<void> {
  const { capture } = book;
  const { ref } = run;
  const held = heldBy(capture);
  const own = book.records.find((r) => isOwnFallback(ref, capture.providerChargeId, r));
  const earlier = openOf(book.records).filter((r) => r !== own);
  if (held === 0) {
    await closeOpen(ledger, run, result, capture, earlier, Math.min(capture.refundedCents, capture.capturedCents));
    return;
  }
  if (own) {
    result.refunds.push({ providerChargeId: capture.providerChargeId, outcome: { kind: 'ALREADY_RECORDED' } });
    // This run's record of the WHOLE capture (a retrying series') stands in for the earlier ones: a close that failed is finished here.
    if (!own.closed && own.excessCents >= held) await closeOpen(ledger, run, result, capture, earlier, held);
    return;
  }
  await settleRefund(ledger, run, result, capture, earlier, await sendWholeRefund(run, result, capture));
}

/**
 * What a whole refund's answer leaves on record: REFUNDED closes the earlier
 * records; a series still retrying records the whole capture and closes them
 * (that record follows the series); a refund that did not happen records the
 * part no earlier record holds; ACCEPTED and ALREADY_ASKED leave them open.
 */
async function settleRefund(
  ledger: OverCaptureLedger,
  run: Run,
  result: CaptureRecomposeResult,
  capture: RecomposeCapture,
  earlier: readonly RecordedOverCapture[],
  sent: SentRefund,
): Promise<void> {
  const { ref } = run;
  const held = heldBy(capture);
  const key = overCaptureRunKey(ref.reference, capture.providerChargeId, ref.frozenTotalCents, run.liveTotalCents);
  const restCents = held - sum(earlier, (r) => r.excessCents);
  if (sent.kind === 'UNAVAILABLE') {
    if (restCents > 0) await record(run, result, capture, restCents, { refusal: 'UNAVAILABLE', retrying: false, error: messageOf(sent.error) }, key);
    return;
  }
  const { outcome } = sent;
  if (outcome.kind === 'REFUNDED') {
    await closeOpen(ledger, run, result, capture, earlier, outcome.refundedCents ?? held);
  } else if (outcome.kind === 'PENDING' && outcome.retrying) {
    await record(run, result, capture, held, { refusal: outcome.refusal, retrying: true, error: null }, key);
    await closeOpen(ledger, run, result, capture, earlier, held);
  } else if (outcome.kind === 'PENDING' && restCents > 0) {
    await record(run, result, capture, restCents, { refusal: outcome.refusal, retrying: false, error: null }, key);
  }
}

/** Close a capture's open records as covered by what of it is back, or going back. */
async function closeOpen(
  ledger: OverCaptureLedger,
  run: Run,
  result: CaptureRecomposeResult,
  capture: RecomposeCapture,
  records: readonly RecordedOverCapture[],
  refundedCents: number,
): Promise<void> {
  for (const r of records) {
    if (r.closed) continue;
    const closed = await ledger.close({ ref: run.ref, record: r, coveredBy: { providerChargeId: capture.providerChargeId, refundedCents } });
    if (closed) result.covered.push(r.key);
  }
}
