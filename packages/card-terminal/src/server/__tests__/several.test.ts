import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { openCapturesDb, type CapturesDb } from '../../tests/integration/captures-db';
import { createTerminalCaptureLedger, type TerminalCaptureLedger } from '../ledger';
import { createTerminalLegs } from '../legs';
import { CaptureError } from '../model';
import type { TerminalCaptureStore } from '../ports';
import { createPrismaTerminalCaptureStore } from '../prisma-store';
import { newRowOf, type Recorded } from '../recorded';
import type { CaptureOutcome, RecordOneOfMany } from '../several';
import { DAY, NOW, OTHER_TENANT, TENANT, capture, wire, world, type World } from './world';

/**
 * Several captures of one request: the rows and the answers are those of the
 * single acts asked in the same order, in fewer statements (`../several`).
 */

const LATER = new Date(NOW.getTime() + 60_000);

function report(transactionCode: string, overrides: Partial<RecordOneOfMany> = {}): RecordOneOfMany {
  return capture({ transactionCode, source: 'STATION', ...overrides });
}

const reports = (...codes: string[]): RecordOneOfMany[] => codes.map((code) => report(code));

/** What each answer says in one word: `created`, `known`, or the code it was refused with. */
const inWords = (answers: readonly CaptureOutcome<Recorded>[]): string[] =>
  answers.map((answer) => (answer.ok ? (answer.created ? 'created' : 'known') : answer.error.code));

/** An answer without its row's id, which each engine writes by itself; a refusal by its code and its text. */
function told(answer: object): object {
  if ('error' in answer && answer.error instanceof CaptureError) return { code: answer.error.code, message: answer.error.message };
  if (!('capture' in answer)) return answer;
  return { ...answer, capture: { ...(answer.capture as object), id: null } };
}

async function single(act: () => Promise<object>): Promise<object> {
  try {
    return { ok: true, ...(await act()) };
  } catch (error) {
    if (error instanceof CaptureError) return { ok: false, error };
    throw error;
  }
}

async function oneAtATime<T>(asked: readonly T[], act: (one: T) => Promise<object>): Promise<object[]> {
  const given: object[] = [];
  for (const one of asked) given.push(told(await single(() => act(one))));
  return given;
}

/** Captures as other requests left them: on record, of another amount, bound, owed back, owed back and cleared, another tenant's. */
async function mixed(w: World, ledger: TerminalCaptureLedger): Promise<void> {
  for (const code of ['KNOWN', 'AMOUNT', 'BOUND', 'OWED', 'CLEARED']) await ledger.record(capture({ transactionCode: code }));
  await ledger.record(capture({ transactionCode: 'NEW', clientId: OTHER_TENANT, amountCents: 99 }));
  await ledger.bind({}, TENANT, ['BOUND'], w.sale(), NOW);
  await ledger.flag({ clientId: TENANT, transactionCode: 'OWED' }, 'SALE_NOT_CREATED', NOW);
  await ledger.flag({ clientId: TENANT, transactionCode: 'CLEARED' }, 'UNBOUND_TIMEOUT', NOW);
  await ledger.bind({}, TENANT, ['CLEARED'], w.sale(), NOW);
}

const REPORTS: readonly RecordOneOfMany[] = [
  report('NEW', { hostNsu: null, installments: 3 }),
  report('KNOWN', { entryMode: 'PIN' }),
  report('AMOUNT', { amountCents: 4_000 }),
  report('BOUND'),
  report('OWED'),
  report('CLEARED', { kind: 'DEBIT' }),
  report('NEW', { hostNsu: '777' }),
  report('A-FIRST'),
  report('A-FIRST', { amountCents: 1 }),
];

/** What a database keeps of a text no UTF-8 can carry: a lone half of a surrogate pair. */
const HALF = '\ud800';
const KEPT = '\ufffd';

/** One boot for the file, with the budget `bind-fragment.test.ts` measured; every test starts from an empty table. */
const BOOT_BUDGET_MS = 30_000;

let opened: CapturesDb | undefined;

function postgres(): CapturesDb {
  if (!opened) throw new Error('the captures database is not open');
  return opened;
}

beforeAll(async () => {
  opened = await openCapturesDb();
}, BOOT_BUDGET_MS);

beforeEach(async () => {
  await postgres().reset();
});

afterAll(async () => {
  await opened?.close();
  opened = undefined;
});

/** A ledger over `store`, with the tenants, terminals and sales of `w`. */
const ledgerOver = (w: World, store: TerminalCaptureStore): TerminalCaptureLedger =>
  createTerminalCaptureLedger({ store: () => store, directory: w.directory, sales: w.sales, maxAmountCents: 100_000, unboundRefundAfterMs: DAY, now: () => NOW });

/** A ledger that says on which handle its store and its directory were asked, once built. */
function onHandles(): Pick<World, 'directory' | 'rows' | 'device'> & { ledger: TerminalCaptureLedger<object>; handles: unknown[]; asked: unknown[] } {
  const { captures, directory, sales, rows, device } = world();
  const handles: unknown[] = [];
  const questions: unknown[] = [];
  const built = createTerminalCaptureLedger<object>({
    store: (tx) => {
      handles.push(tx);
      return captures.store;
    },
    directory: {
      devicesBelong: (clientId, ids, tx) => {
        questions.push([clientId, ids, tx]);
        return directory.devicesBelong(clientId, ids);
      },
    },
    sales,
    maxAmountCents: 100_000,
    unboundRefundAfterMs: DAY,
  });
  // The ledger opens one of its own when it is built.
  handles.length = 0;
  return { ledger: built, handles, asked: questions, directory, rows, device };
}

/** The memory table with the single methods alone, as a store written before the acts over several. */
function olderStore(store: TerminalCaptureStore): TerminalCaptureStore {
  return { ...store, insertOrReadMany: undefined, flagManyIfNotLive: undefined };
}

function sorted(rows: readonly { clientId: string; transactionCode: string }[]): object[] {
  const at = (row: { clientId: string; transactionCode: string }): string => `${row.clientId} ${row.transactionCode}`;
  return rows.map((row) => ({ ...row, id: null })).sort((a, b) => (at(a) < at(b) ? -1 : 1));
}

interface Engine {
  w: World;
  ledger: TerminalCaptureLedger;
  /** Every row the engine holds, by code. */
  rows: () => Promise<unknown[]>;
}

const inMemory = (w: World): Engine => ({ w, ledger: w.ledger, rows: async () => sorted(w.rows()) });

function inPostgres(store: () => TerminalCaptureStore): Engine {
  const host = world();
  return { w: host, ledger: ledgerOver(host, store()), rows: () => postgres().rows() };
}

const ENGINES: [string, () => Engine][] = [
  ['the memory store', () => inMemory(world())],
  ['a store with the single methods alone', () => inMemory(world({ wrap: olderStore }))],
  ['the Prisma store', () => inPostgres(() => createPrismaTerminalCaptureStore(postgres().client, { holds: true }))],
  ['the Prisma store on a client that answers no written row', () => inPostgres(() => createPrismaTerminalCaptureStore(postgres().plainClient, { holds: true }))],
];

describe.each(ENGINES)('several captures of one request, on %s', (_name, engine) => {
  it('records each as the single act does, in the order sent', async () => {
    const alone = engine();
    await mixed(alone.w, alone.ledger);
    const answers = await oneAtATime(REPORTS, (one) => alone.ledger.record({ ...one, clientId: TENANT }));
    const rows = await alone.rows();
    await postgres().reset();

    const together = engine();
    await mixed(together.w, together.ledger);
    const { answers: outcomes } = await together.ledger.recordMany(TENANT, REPORTS);
    expect(outcomes.map(told)).toEqual(answers);
    expect(await together.rows()).toEqual(rows);
    expect(inWords(outcomes)).toEqual(['created', 'known', 'CONFLICT', 'known', 'known', 'CONFLICT', 'known', 'created', 'CONFLICT']);
  });

  it.each(['SALE_CANCELLED', 'RECEIVED_TWICE', 'UNBOUND_TIMEOUT'])('flags each for %s as the single act does, in the order sent', async (reason) => {
    const codes = ['KNOWN', 'BOUND', 'OWED', 'CLEARED', 'UNKNOWN', 'KNOWN', 'AMOUNT'];
    const single = engine();
    await mixed(single.w, single.ledger);
    const expected = await oneAtATime(codes, (transactionCode) => single.ledger.flag({ clientId: TENANT, transactionCode }, reason, LATER));
    const rows = await single.rows();
    await postgres().reset();

    const together = engine();
    await mixed(together.w, together.ledger);
    expect((await together.ledger.flagMany(TENANT, codes, reason, LATER)).map(told)).toEqual(expected);
    expect(await together.rows()).toEqual(rows);
  });

  it('a capture a sale holds is never flagged for the timeout, and the rest are', async () => {
    const { w, ledger } = engine();
    await mixed(w, ledger);
    const outcomes = await ledger.flagMany(TENANT, ['BOUND', 'KNOWN', 'OWED', 'UNKNOWN'], 'UNBOUND_TIMEOUT', LATER);
    expect(outcomes.map((outcome) => (outcome.ok ? outcome.flagged : outcome.error.code))).toEqual(['NOT_UNBOUND', true, false, 'NOT_FOUND']);
  });

  it('answers a code no database takes as it is under the code sent', async () => {
    const { ledger } = engine();
    const code = `C${HALF}`;
    const { answers } = await ledger.recordMany(TENANT, reports(code, 'GOOD', code));
    expect(inWords(answers)).toEqual(['created', 'created', 'known']);
    const flagged = await ledger.flagMany(TENANT, [code, code], 'SALE_CANCELLED');
    expect(flagged).toEqual([
      { ok: true, flagged: true },
      { ok: true, flagged: false },
    ]);
  });

  it('two requests at once with the same captures write each once', async () => {
    const { ledger, rows } = engine();
    const codes = ['C-1', 'C-2', 'C-3'];
    const twice = await Promise.all([
      ledger.recordMany(TENANT, reports('C-1', 'C-2', 'C-3')),
      ledger.recordMany(TENANT, reports('C-3', 'C-2', 'C-1')),
    ]);
    const both = twice.flatMap(({ answers }) => answers);
    expect(both.every((answer) => answer.ok)).toBe(true);
    expect(both.filter((answer) => answer.ok && answer.created)).toHaveLength(3);
    expect(await rows()).toHaveLength(3);

    const flagged = await Promise.all([ledger.flagMany(TENANT, codes, 'SALE_CANCELLED'), ledger.flagMany(TENANT, codes, 'SALE_CANCELLED')]);
    expect(flagged.flat().filter((answer) => answer.ok && answer.flagged)).toHaveLength(3);
  });

  it('asks nothing for no capture', async () => {
    const { ledger } = engine();
    const sent = await postgres().statementsOf(async () => {
      expect(await ledger.recordMany(TENANT, [])).toEqual({ answers: [], statements: 0 });
      expect(await ledger.flagMany(TENANT, [], 'SALE_CANCELLED')).toEqual([]);
    });
    expect(sent).toEqual([]);
  });
});

const ON_THE_DATABASE: [string, () => TerminalCaptureStore][] = [
  ['one statement', () => createPrismaTerminalCaptureStore(postgres().client, { holds: true })],
  ['one capture at a time', () => createPrismaTerminalCaptureStore(postgres().plainClient, { holds: true })],
];

describe.each(ON_THE_DATABASE)('the rows several captures leave on the database, in %s', (_name, store) => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('are column by column those of the single act, whatever the time zone of the session', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: LATER });
    const { inTimeZone, reset, rowsAndClocks } = postgres();
    const ledger = ledgerOver(world(), store());
    await inTimeZone('America/Sao_Paulo', async () => {
      await oneAtATime(reports('A', 'B'), (one) => ledger.record({ ...one, clientId: TENANT }));
      const alone = await rowsAndClocks();
      await reset();
      await ledger.recordMany(TENANT, reports('A', 'B'));
      expect(await rowsAndClocks()).toEqual(alone);
      expect(alone).toMatchObject([{ createdAt: LATER, updatedAt: LATER }, { createdAt: LATER }]);
    });
  });

  it('keep every capture of a request with a text no database takes as it is, its code included', async () => {
    const asked = [
      report('GOOD'),
      report('BRAND', { cardBrand: `a${HALF}b${HALF}` }),
      report(`C${HALF}`),
      report(`C${HALF}`, { amountCents: 1 }),
      report(`C${KEPT}`),
      report('PAIR', { cardBrand: '\ud83d\udcb3' }),
    ];
    const { reset, rows } = postgres();
    const ledger = ledgerOver(world(), store());
    const singles = await oneAtATime(asked, (one) => ledger.record({ ...one, clientId: TENANT }));
    const alone = await rows();
    await reset();
    const { answers } = await ledger.recordMany(TENANT, asked);
    expect(answers.map(told)).toEqual(singles);
    expect(await rows()).toEqual(alone);
    expect(inWords(answers)).toEqual(['created', 'created', 'created', 'CONFLICT', 'known', 'created']);
    expect(alone.map((row) => [row.transactionCode, row.cardBrand])).toEqual([
      ['BRAND', `a${KEPT}b${KEPT}`],
      [`C${KEPT}`, 'VISA'],
      ['GOOD', 'VISA'],
      ['PAIR', '\ud83d\udcb3'],
    ]);
  });

  it('are flagged under such a code, as by the single act', async () => {
    const { reset, rows } = postgres();
    const ledger = ledgerOver(world(), store());
    const codes = ['GOOD', `C${HALF}`, `C${KEPT}`, `C${HALF}`, `NONE${HALF}`];
    await ledger.recordMany(TENANT, reports('GOOD', `C${HALF}`));
    const singles = await oneAtATime(codes, (transactionCode) => ledger.flag({ clientId: TENANT, transactionCode }, 'SALE_CANCELLED', LATER));
    const alone = await rows();
    await reset();
    await ledger.recordMany(TENANT, reports('GOOD', `C${HALF}`));
    const outcomes = await ledger.flagMany(TENANT, codes, 'SALE_CANCELLED', LATER);
    expect(outcomes.map(told)).toEqual(singles);
    expect(await rows()).toEqual(alone);
    expect(outcomes.map((one) => (one.ok ? one.flagged : one.error.code))).toEqual([true, true, false, false, 'NOT_FOUND']);
  });

  it('are neither written nor locked when they were already there', async () => {
    const { rowsAndClocks, versions } = postgres();
    const ledger = ledgerOver(world(), store());
    await ledger.record(capture({ transactionCode: 'K-1' }));
    const before = [await rowsAndClocks(), await versions()];
    vi.useFakeTimers({ toFake: ['Date'], now: LATER });
    await ledger.recordMany(TENANT, reports('K-1'));
    expect([await rowsAndClocks(), await versions()]).toEqual(before);
  });

  it('are written in the order of their codes, whatever the order sent', async () => {
    await ledgerOver(world(), store()).recordMany(TENANT, reports('Z', 'M', 'A'));
    expect(await postgres().writtenOrder()).toEqual(['A', 'M', 'Z']);
  });
});

describe('the statements an act over several says it sent', () => {
  /** What the call says, beside what the table was really sent. */
  async function saidAndSent(ledger: TerminalCaptureLedger, captures: readonly RecordOneOfMany[]): Promise<[number, number]> {
    let said = -1;
    const sent = await postgres().statementsOf(async () => {
      ({ statements: said } = await ledger.recordMany(TENANT, captures));
    });
    return [said, sent.length];
  }

  it.each<[string, number, () => TerminalCaptureStore]>([
    ['one statement', 1, () => createPrismaTerminalCaptureStore(postgres().client, { holds: true })],
    ['a client that answers no written row', 4, () => createPrismaTerminalCaptureStore(postgres().plainClient, { holds: true })],
    ['a store with the single methods alone', 4, () => olderStore(createPrismaTerminalCaptureStore(postgres().client, { holds: true }))],
  ])('are those the table got for three captures, on %s', async (_name, expected, store) => {
    expect(await saidAndSent(ledgerOver(world(), store()), reports('A', 'B', 'C'))).toEqual([expected, expected]);
  });

  it('are none for no row, on a client that writes one at a time', async () => {
    const store = createPrismaTerminalCaptureStore(postgres().plainClient);
    expect(await store.insertOrReadMany?.([])).toEqual({ captures: [], statements: 0 });
  });

  it("count a legacy row's report", async () => {
    const legacy = createPrismaTerminalCaptureStore(postgres().client, { holds: true });
    const old = newRowOf(capture({ transactionCode: 'OLD', transactionId: null, authorizationCode: null, terminalSerial: null }));
    await legacy.insertIfAbsent({ ...old, source: 'JOURNAL' as never });
    // The list, then the row read, written and read again.
    expect(await saidAndSent(ledgerOver(world(), legacy), reports('OLD', 'NEW'))).toEqual([4, 4]);
  });
});

describe('what several captures cost', () => {
  const prismaLedger = (w: World = world()): TerminalCaptureLedger => ledgerOver(w, createPrismaTerminalCaptureStore(postgres().client, { holds: true }));

  it('one statement records six, new and already there, and answers every row', async () => {
    const { holdAll, statementsOf } = postgres();
    const ledger = prismaLedger();
    await ledger.record(capture({ transactionCode: 'K-1' }));
    await holdAll('comanda-1');

    const sent = await statementsOf(async () => {
      const {
        answers: [known, fresh],
        statements,
      } = await ledger.recordMany(TENANT, reports('K-1', 'N-1', 'N-2', 'N-3', 'N-4', 'N-5'));
      expect(statements).toBe(1);
      expect(known).toMatchObject({ ok: true, created: false, capture: { holdKey: 'comanda-1', source: 'DEVICE' } });
      expect(fresh).toMatchObject({
        ok: true,
        created: true,
        capture: { clientId: TENANT, transactionCode: 'N-1', state: 'UNBOUND', source: 'STATION', orderId: null, holdKey: null, capturedAt: NOW, refundFlaggedAt: null },
      });
    });
    expect(sent).toHaveLength(1);
  });

  it('names no hold on a table that maps none', async () => {
    const { client, withoutHoldColumn } = postgres();
    await withoutHoldColumn(async () => {
      const {
        answers: [answer],
      } = await ledgerOver(world(), createPrismaTerminalCaptureStore(client)).recordMany(TENANT, reports('N-1'));
      expect(answer).toMatchObject({ ok: true, created: true });
      expect(answer?.ok && 'holdKey' in answer.capture).toBe(false);
    });
  });

  it('one statement flags six, and one more says why some were not', async () => {
    const { statementsOf } = postgres();
    const ledger = prismaLedger();
    const codes = ['F-1', 'F-2', 'F-3', 'F-4', 'F-5', 'F-6'];
    await ledger.recordMany(TENANT, reports(...codes));
    expect(await statementsOf(() => ledger.flagMany(TENANT, codes, 'SALE_CANCELLED'))).toHaveLength(1);
    expect(await statementsOf(() => ledger.flagMany(TENANT, [...codes, 'NONE'], 'SALE_CANCELLED'))).toHaveLength(2);
  });

  it('inside a transaction the captures go with it, and a refusal leaves it usable', async () => {
    const { rows, transaction } = postgres();
    const ledger = prismaLedger();
    await transaction('ROLLBACK', () => ledger.recordMany(TENANT, reports('T-1', 'T-2'), {}));
    expect(await rows()).toEqual([]);

    await ledger.record(capture({ transactionCode: 'T-1' }));
    const { answers } = await transaction('COMMIT', () => ledger.recordMany(TENANT, [report('T-1', { amountCents: 1 }), report('T-2')], {}));
    expect(inWords(answers)).toEqual(['CONFLICT', 'created']);
    expect(await rows()).toHaveLength(2);
  });
});

describe('several captures beside another writer', () => {
  it('reads once more the one another request committed while the insert waited on it', async () => {
    const reads: (readonly string[])[] = [];
    const w = world({
      wrap: (store) => ({
        ...store,
        insertOrReadMany: async (rows) => {
          const { captures, statements } = (await store.insertOrReadMany?.(rows)) ?? { captures: [], statements: 0 };
          return { captures: captures.filter((one) => one.capture.transactionCode !== 'RACED'), statements };
        },
        async findMany(clientId, codes) {
          reads.push(codes);
          return store.findMany(clientId, codes);
        },
      }),
    });
    const { answers, statements } = await w.ledger.recordMany(TENANT, [report('RACED'), report('MINE')]);
    expect(reads).toEqual([['RACED']]);
    expect(statements).toBe(2);
    expect(inWords(answers)).toEqual(['known', 'created']);
  });

  it('a database error is thrown, never told as a refusal', async () => {
    const down = new Error('connection lost');
    const w = world({ wrap: (store) => ({ ...store, insertOrReadMany: () => Promise.reject(down), flagManyIfNotLive: () => Promise.reject(down) }) });
    await expect(w.ledger.recordMany(TENANT, [report('A')])).rejects.toBe(down);
    await expect(w.ledger.flagMany(TENANT, ['A'], 'SALE_CANCELLED')).rejects.toBe(down);
  });

  it('a database error while a legacy row takes its report is thrown too', async () => {
    const down = new Error('connection lost');
    const w = world({
      wrap: (store) => ({ ...store, insertIfAbsent: (row) => store.insertIfAbsent({ ...row, source: 'JOURNAL' as never }), writeIfUnchanged: () => Promise.reject(down) }),
    });
    await w.ledger.record(capture({ transactionCode: 'OLD', transactionId: null, authorizationCode: null, terminalSerial: null }));
    await expect(w.ledger.recordMany(TENANT, reports('OLD'))).rejects.toBe(down);
  });
});

describe('whose terminal took them', () => {
  it("refuses the captures of a terminal that is not the tenant's, writes none of them, and records the others", async () => {
    const { ledger, device, row, rows } = world();
    const own = device();
    const foreign = device(OTHER_TENANT);
    const { answers } = await ledger.recordMany(TENANT, [
      report('OWN', { deviceId: own }),
      report('THEIRS', { deviceId: foreign }),
      report('NAMELESS', { deviceId: null }),
    ]);
    expect(inWords(answers)).toEqual(['created', 'DEVICE_MISMATCH', 'created']);
    expect(rows()).toHaveLength(2);
    expect(row('OWN').deviceId).toBe(own);
    expect(row('NAMELESS').deviceId).toBeNull();
  });

  it('with no other capture, asks once about that terminal and never writes', async () => {
    const { captures, sales } = world();
    const written: unknown[] = [];
    const asked: unknown[] = [];
    const ledger = createTerminalCaptureLedger({
      store: () => ({ ...captures.store, insertOrReadMany: async (rows) => (written.push(rows), { captures: [], statements: 1 }) }),
      directory: { devicesBelong: async (_clientId, ids) => (asked.push(ids), false) },
      sales,
      maxAmountCents: 100_000,
      unboundRefundAfterMs: DAY,
    });
    const { answers, statements } = await ledger.recordMany(TENANT, [report('ALONE', { deviceId: 'theirs' })]);
    expect(inWords(answers)).toEqual(['DEVICE_MISMATCH']);
    expect(statements).toBe(0);
    expect(asked).toEqual([['theirs']]);
    expect(written).toEqual([]);
  });

  it('asks once for the terminals of all of them, on the transaction it was given', async () => {
    const { ledger, handles, asked, device } = onHandles();
    const own = device();
    const tx = { name: 'the transaction of the caller' };
    await ledger.recordMany(TENANT, [report('A', { deviceId: own }), report('B', { deviceId: own })], tx);
    await ledger.flagMany(TENANT, ['A'], 'SALE_CANCELLED', NOW, tx);
    expect(asked).toEqual([[TENANT, [own], tx]]);
    expect(handles).toEqual([tx, tx]);
  });

  it('asks about each terminal on that transaction too, once the answer for all is no', async () => {
    const { ledger, asked, device } = onHandles();
    const [own, foreign] = [device(), device(OTHER_TENANT)];
    const tx = { name: 'the transaction of the caller' };
    const { answers } = await ledger.recordMany(TENANT, [report('OWN', { deviceId: own }), report('THEIRS', { deviceId: foreign })], tx);
    expect(inWords(answers)).toEqual(['created', 'DEVICE_MISMATCH']);
    expect(asked).toEqual([
      [TENANT, [own, foreign], tx],
      [TENANT, [own], tx],
      [TENANT, [foreign], tx],
    ]);
  });
});

describe('the clock of several captures', () => {
  it.each([
    ['one statement', (store: TerminalCaptureStore) => store],
    ['one capture at a time', olderStore],
  ])("is the ledger's, for a flag and for a legacy row that contradicts its report, in %s", async (_name, wrap) => {
    const w = world({ wrap });
    const old = newRowOf(capture({ transactionCode: 'OLD', transactionId: null, authorizationCode: null, terminalSerial: null }));
    await w.captures.store.insertIfAbsent({ ...old, source: 'JOURNAL' as never });
    await w.ledger.recordMany(TENANT, [report('OLD', { amountCents: 3_000 }), report('NEW')]);
    await w.ledger.flagMany(TENANT, ['NEW'], 'SALE_CANCELLED');
    expect([w.row('OLD').refundFlaggedAt, w.row('NEW').refundFlaggedAt]).toEqual([NOW, NOW]);
  });
});

describe('a legacy row among several', () => {
  it("takes the terminal's report, and a repeat of the report is answered", async () => {
    const { ledger, row } = world({ wrap: (store) => ({ ...store, insertIfAbsent: (added) => store.insertIfAbsent({ ...added, source: 'JOURNAL' as never }) }) });
    await ledger.record(capture({ transactionCode: 'OLD', transactionId: null, authorizationCode: null, terminalSerial: null }));
    const sent = [report('OLD', { amountCents: 3_000 }), report('OLD', { amountCents: 3_000 }), report('OLD')];
    const { answers } = await ledger.recordMany(TENANT, sent);
    expect(inWords(answers)).toEqual(['known', 'known', 'CONFLICT']);
    expect(row('OLD')).toMatchObject({ refundReason: 'JOURNAL_CONFLICT', amountCents: 3_000, transactionId: 'TID-0001' });
  });
});

describe("a sale's cards, each with its own answer (`recordStationEach`)", () => {
  it("answers each card's row or the code it was refused with, and records the rest", async () => {
    const { ledger, directory, device } = world();
    const legs = createTerminalLegs({ ledger, directory, now: () => NOW });
    await ledger.record(capture({ transactionCode: 'B', amountCents: 1 }));
    const ahead = new Date(NOW.getTime() + DAY).toISOString();
    const { answers, statements } = await legs.recordStationEach(TENANT, [
      wire({ transactionCode: 'A', capturedAt: ahead }),
      wire({ transactionCode: 'B' }),
      wire({ transactionCode: 'C' }),
      wire({ transactionCode: 'D', deviceId: device(OTHER_TENANT) }),
    ]);
    expect(statements).toBe(1);
    expect(answers).toMatchObject([
      { ok: true, created: true, capture: { transactionCode: 'A', source: 'STATION', capturedAt: NOW } },
      { ok: false, reason: 'CONFLICT' },
      { ok: true, created: true, capture: { transactionCode: 'C' } },
      { ok: false, reason: 'DEVICE_UNKNOWN' },
    ]);
  });

  it('records on the transaction it was given', async () => {
    const { ledger, directory, handles, rows } = onHandles();
    const legs = createTerminalLegs<object>({ ledger, directory });
    const tx = { name: 'the transaction of the sale' };
    await legs.recordStationEach(TENANT, [wire({ transactionCode: 'A' }), wire({ transactionCode: 'B' })], tx);
    expect(handles).toEqual([tx]);
    expect(rows()).toHaveLength(2);
  });
});
