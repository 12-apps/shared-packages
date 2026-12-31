import type { NewTerminalCapture, RefundFlag, StoredCaptures, TerminalCaptureStore } from './ports';
import { wellFormed } from './well-formed';

/**
 * The writes over several captures on a store, or a client, that has no
 * statement for many: the single ones, one after the other, in the order of
 * the codes, as the one statement writes them.
 */

const inOrder = (a: string, b: string): number => (a < b ? -1 : 1);

/** Each row inserted unless present, then all of them read. */
export async function insertOneByOne(
  store: Pick<TerminalCaptureStore, 'insertIfAbsent' | 'findMany'>,
  rows: readonly NewTerminalCapture[],
): Promise<StoredCaptures> {
  const [first] = rows;
  if (first === undefined) return { captures: [], statements: 0 };
  const created = new Set<string>();
  const ordered = [...rows].sort((a, b) => inOrder(a.transactionCode, b.transactionCode));
  for (const row of ordered) if (await store.insertIfAbsent(row)) created.add(wellFormed(row.transactionCode));
  const found = await store.findMany(first.clientId, rows.map((row) => row.transactionCode));
  return {
    captures: found.map((capture) => ({ capture, created: created.has(wellFormed(capture.transactionCode)) })),
    statements: rows.length + 1,
  };
}

/** Each code flagged unless its flag is live. The codes that were. */
export async function flagOneByOne(
  store: Pick<TerminalCaptureStore, 'flagIfNotLive'>,
  clientId: string,
  codes: readonly string[],
  flag: RefundFlag,
  unboundOnly: boolean,
): Promise<string[]> {
  const flagged: string[] = [];
  for (const code of [...codes].sort(inOrder)) if (await store.flagIfNotLive(clientId, code, flag, unboundOnly)) flagged.push(code);
  return flagged;
}
