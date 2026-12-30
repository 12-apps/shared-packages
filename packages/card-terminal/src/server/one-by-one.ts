import type { NewTerminalCapture, RefundFlag, StoredCapture, TerminalCaptureStore } from './ports';

/**
 * The writes over several captures on a store, or a client, that has no
 * statement for many: the single ones, one after the other.
 */

/** Each row inserted unless present, then all of them read. */
export async function insertOneByOne(
  store: Pick<TerminalCaptureStore, 'insertIfAbsent' | 'findMany'>,
  rows: readonly NewTerminalCapture[],
): Promise<StoredCapture[]> {
  const [first] = rows;
  if (first === undefined) return [];
  const created = new Set<string>();
  for (const row of rows) if (await store.insertIfAbsent(row)) created.add(row.transactionCode);
  const found = await store.findMany(first.clientId, rows.map((row) => row.transactionCode));
  return found.map((capture) => ({ capture, created: created.has(capture.transactionCode) }));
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
  for (const code of codes) if (await store.flagIfNotLive(clientId, code, flag, unboundOnly)) flagged.push(code);
  return flagged;
}
