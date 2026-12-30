import { CaptureError, type RecordCaptureInput, type TerminalCaptureRecord } from './model';
import { flagOneByOne, insertOneByOne } from './one-by-one';
import type { NewTerminalCapture, RefundFlag, StoredCapture, StoredCaptures, TerminalCaptureStore, TerminalDirectory } from './ports';
import { deviceMismatch, newRowOf, notFlaggedAs, recordedAs, type Recorded } from './recorded';
import { wellFormed } from './well-formed';

/**
 * Several captures of ONE request: ONE statement records them all and answers
 * every row, new or already there; one update flags them, and at most one read
 * says why some were not.
 *
 * Each capture is decided by the same rules, and gets the same answer, as if
 * the captures were asked one at a time in the order given (`./recorded`). A
 * capture that is refused stops no other: its refusal is its own answer. Any
 * other error (the database's) is thrown, as from a single act, and then none
 * of the captures is on record.
 *
 * What costs more: a capture that another request committed while this one
 * waited on it is read once more, and a legacy `JOURNAL` row the report fills,
 * or a terminal that is not the tenant's, is asked about by itself.
 */

/** One capture's answer: what the single act answers, or the refusal it would throw. */
export type CaptureOutcome<T> = ({ ok: true } & T) | { ok: false; error: CaptureError };

/**
 * Several captures' answers, in the order sent, and the statements sent to the
 * captures table for them: 0 when none was, 1 as a rule, more when a capture
 * was read again, a legacy row took its report, or the store or its client
 * writes one row at a time. The host's look-up of the terminals is not counted.
 */
export interface AnswersOfMany<T> {
  answers: T[];
  statements: number;
}

/** What one of several captures is recorded from: the tenant is the call's. */
export type RecordOneOfMany = Omit<RecordCaptureInput, 'clientId'>;

async function outcomeOf<T>(act: () => T | Promise<T>): Promise<CaptureOutcome<T>> {
  try {
    return { ok: true, ...(await act()) };
  } catch (error) {
    if (!(error instanceof CaptureError)) throw error;
    return { ok: false, error };
  }
}

/** The first report of each code: a later one under the same code is a repeat of it. */
function firstOfEach(inputs: readonly RecordCaptureInput[]): Map<string, RecordCaptureInput> {
  const first = new Map<string, RecordCaptureInput>();
  for (const input of inputs) {
    const code = wellFormed(input.transactionCode);
    if (!first.has(code)) first.set(code, input);
  }
  return first;
}

async function readByCode(store: Pick<TerminalCaptureStore, 'findMany'>, clientId: string, codes: readonly string[]): Promise<Map<string, TerminalCaptureRecord>> {
  if (codes.length === 0) return new Map();
  return new Map((await store.findMany(clientId, codes)).map((row) => [wellFormed(row.transactionCode), row]));
}

/** What recording several asks of the store. */
type RecordingStore = Pick<TerminalCaptureStore, 'find' | 'findMany' | 'writeIfUnchanged'> & {
  insertOrReadMany(rows: readonly NewTerminalCapture[]): Promise<StoredCaptures>;
};

/** `store`, and the statements it was asked for so far: one per single act, and what the act over several says it sent. */
function counted(store: TerminalCaptureStore): { store: RecordingStore; sent: () => number } {
  let statements = 0;
  return {
    sent: () => statements,
    store: {
      async insertOrReadMany(rows) {
        const stored = store.insertOrReadMany ? await store.insertOrReadMany(rows) : await insertOneByOne(store, rows);
        statements += stored.statements;
        return stored;
      },
      find(clientId, transactionCode) {
        statements += 1;
        return store.find(clientId, transactionCode);
      },
      findMany(clientId, transactionCodes) {
        statements += 1;
        return store.findMany(clientId, transactionCodes);
      },
      writeIfUnchanged(seen, patch) {
        statements += 1;
        return store.writeIfUnchanged(seen, patch);
      },
    },
  };
}

/** Every row's capture by its code: written or found by the one statement, or read after it when another request's landed meanwhile. */
async function storedByCode(store: RecordingStore, clientId: string, rows: readonly NewTerminalCapture[]): Promise<Map<string, StoredCapture>> {
  if (rows.length === 0) return new Map();
  const { captures } = await store.insertOrReadMany(rows);
  const byCode = new Map(captures.map((one) => [wellFormed(one.capture.transactionCode), one]));
  const landed = rows.map((row) => row.transactionCode).filter((code) => !byCode.has(wellFormed(code)));
  for (const [code, capture] of await readByCode(store, clientId, landed)) byCode.set(code, { capture, created: false });
  return byCode;
}

/** The terminals named that are not this tenant's: one question for all, and one each only when the answer is no. */
async function foreignDevices<TTx>(
  directory: TerminalDirectory<TTx>,
  clientId: string,
  captures: readonly RecordOneOfMany[],
  tx?: TTx,
): Promise<ReadonlySet<string>> {
  const named = [...new Set(captures.flatMap(({ deviceId }) => (deviceId ? [deviceId] : [])))];
  if (named.length === 0 || (await directory.devicesBelong(clientId, named, tx))) return new Set();
  if (named.length === 1) return new Set(named);
  const foreign = new Set<string>();
  // Only a request naming another tenant's terminal gets here, and it names a few.
  for (const deviceId of named) if (!(await directory.devicesBelong(clientId, [deviceId], tx))) foreign.add(deviceId);
  return foreign;
}

export interface RecordManyPorts<TTx> {
  store: TerminalCaptureStore;
  directory: TerminalDirectory<TTx>;
  clock: () => Date;
}

/** The single record of each capture, in one statement for all. Answers in the order given. */
export async function recordMany<TTx>(
  { store: table, directory, clock }: RecordManyPorts<TTx>,
  clientId: string,
  captures: readonly RecordOneOfMany[],
  tx?: TTx,
): Promise<AnswersOfMany<CaptureOutcome<Recorded>>> {
  const { store, sent } = counted(table);
  const foreign = await foreignDevices(directory, clientId, captures, tx);
  const isForeign = ({ deviceId }: RecordOneOfMany): boolean => Boolean(deviceId) && foreign.has(deviceId ?? '');
  const inputs = captures.map((capture): RecordCaptureInput => ({ ...capture, clientId }));
  const first = firstOfEach(inputs.filter((input) => !isForeign(input)));
  const stored = await storedByCode(store, clientId, [...first.values()].map(newRowOf));
  const answers: CaptureOutcome<Recorded>[] = [];
  for (const input of inputs) {
    const code = wellFormed(input.transactionCode);
    const found = stored.get(code);
    const after = { row: found?.capture ?? null, inserted: found?.created === true && first.get(code) === input };
    answers.push(
      await outcomeOf<Recorded>(() => {
        if (isForeign(input)) throw deviceMismatch(input.transactionCode);
        return recordedAs(store, input, after, clock);
      }),
    );
  }
  return { answers, statements: sent() };
}

/** The single flag of each code, in the statements of one. Answers in the order given. */
export async function flagMany(
  store: TerminalCaptureStore,
  clientId: string,
  codes: readonly string[],
  flag: RefundFlag,
  unboundOnly: boolean,
): Promise<CaptureOutcome<{ flagged: boolean }>[]> {
  if (codes.length === 0) return [];
  const kept = codes.map(wellFormed);
  const asked = codes.filter((_, at) => kept.indexOf(kept[at] ?? '') === at);
  const written = store.flagManyIfNotLive
    ? await store.flagManyIfNotLive(clientId, asked, flag, unboundOnly)
    : await flagOneByOne(store, clientId, asked, flag, unboundOnly);
  const flagged = new Set(written.map(wellFormed));
  const wrote = kept.map((code, at) => flagged.has(code) && kept.indexOf(code) === at);
  const rows = await readByCode(store, clientId, [...new Set(codes.filter((_, at) => !wrote[at]))]);
  return Promise.all(
    codes.map((code, at) => outcomeOf<{ flagged: boolean }>(() => (wrote[at] ? { flagged: true } : notFlaggedAs(rows.get(wellFormed(code)) ?? null, code, unboundOnly)))),
  );
}
