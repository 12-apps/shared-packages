import { REFUSALS } from './decisions';
import { awaitsItsReport, fillLegacyTrace, judgedAsRepeat } from './legacy-journal';
import { CaptureError, traceColumns, type RecordCaptureInput, type TerminalCaptureRecord } from './model';
import type { NewTerminalCapture, TerminalCaptureStore } from './ports';

/**
 * What one capture's record and one capture's flag are, whether it is asked
 * alone (`ledger.record`, `ledger.flag`) or with others (`./several`). One
 * function per rule: the two paths differ only in how many rows a statement
 * carries.
 */

/** A capture as its first report writes it. */
export function newRowOf(input: RecordCaptureInput): NewTerminalCapture {
  return {
    clientId: input.clientId,
    transactionCode: input.transactionCode,
    kind: input.kind,
    amountCents: input.amountCents,
    source: input.source,
    deviceId: input.deviceId ?? null,
    ...traceColumns(input),
    capturedAt: input.capturedAt,
  };
}

/** The terminal a report names is not this tenant's. */
export const deviceMismatch = (code: string): CaptureError => new CaptureError('DEVICE_MISMATCH', code, REFUSALS.DEVICE_MISMATCH);

/** A capture on record, and whether this report wrote it. */
export interface Recorded {
  capture: TerminalCaptureRecord;
  created: boolean;
}

/** What a report is once its insert ran: the new row, the one already there, a legacy row it fills, or a refusal. */
export async function recordedAs(
  store: Pick<TerminalCaptureStore, 'find' | 'writeIfUnchanged'>,
  input: RecordCaptureInput,
  after: { row: TerminalCaptureRecord | null; inserted: boolean },
  clock: () => Date,
): Promise<Recorded> {
  const { row, inserted } = after;
  if (!row) throw new CaptureError('NOT_FOUND', input.transactionCode, 'The capture vanished after its insert.');
  if (inserted) return { capture: row, created: true };
  if (awaitsItsReport(row)) return { capture: await fillLegacyTrace(store, input, clock()), created: false };
  return { capture: judgedAsRepeat(row, input), created: false };
}

/** What a flag that wrote nothing found: a live flag already, or a capture it may not flag. */
export function notFlaggedAs(row: TerminalCaptureRecord | null, code: string, unboundOnly: boolean): { flagged: false } {
  if (!row) throw new CaptureError('NOT_FOUND', code, REFUSALS.NOT_FOUND);
  if (unboundOnly && row.state !== 'UNBOUND') throw new CaptureError('NOT_UNBOUND', code, REFUSALS.NOT_UNBOUND);
  return { flagged: false };
}
