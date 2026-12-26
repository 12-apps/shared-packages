/**
 * A store changes its CNPJ while it numbers, on two real connections (FUT-5084).
 *
 * The unit lane runs the store on PGlite, which has one connection: there, a
 * change and a note can never overlap, so the lock that keeps them apart is
 * never needed and never tested. This file is run by `node --test` over the
 * built package and a real PostgreSQL:
 *
 *   FISCAL_CONCURRENCY_DATABASE_URL=postgresql://…@127.0.0.1:5432/mcp_concurrency \
 *     node --test packages/fiscal/tests/integration/issuer-change-postgres.test.ts
 *
 * Each case holds one transaction open just before its commit, starts the
 * other, and lets go only once the second waits for a lock or has finished: a
 * store with no lock therefore fails on what it wrote, not on a timeout.
 *
 * The last cases overlap the release of a contingency block with the void of
 * its unused numbers: a number the holder used must never be voided.
 */
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { after, before, beforeEach, test } from 'node:test';
import { createFiscalDocuments, createPrismaFiscalStore } from '../../dist/documents/index.js';

const requirePrisma = createRequire(new URL('../../../prisma/package.json', import.meta.url));
const { Pool } = createRequire(requirePrisma.resolve('@prisma/adapter-pg'))('pg');

const SCHEMA = 'fiscal_concurrency';
const OWNER = 'synthetic-store';
const POINT = 'synthetic-point';
const OLD = '11222333000181';
const NEW = '11444777000161';
const AT = '2026-11-20T15:30:00.000Z';

const PROFILE = {
  ownerId: OWNER, cnpj: OLD, stateRegistration: '110042490114', municipalRegistration: null, cnae: null,
  legalName: 'Loja Sintetica Ltda', tradeName: null, taxRegime: 'SIMPLES', regime: 'SIMPLES', regimeEffectiveFrom: '2026-01-01',
  restaurantRegime: true, address: {}, environment: 'homologacao', documentPolicy: 'ISSUED_HERE', signingIdentity: 'STORE_CERTIFICATE',
  certificateCiphertext: null, certificatePasswordCiphertext: null, certificateExpiresAt: null, cscId: null, cscCiphertext: null,
  consentRecordedAt: null, updatedAt: AT,
};
const point = (id, onlineSeries, contingencySeries) => ({ id, ownerId: OWNER, model: 'NFCE', onlineSeries, contingencySeries, createdAt: AT });
const request = (issuerCnpj, seriesKind) => ({
  ownerId: OWNER, issuerCnpj, issuingPointId: POINT, environment: 'homologacao', model: 'NFCE', series: seriesKind === 'ONLINE' ? 1 : 2, seriesKind,
});

// Fail closed: this file drops a schema, so it runs only on the named local fixture database.
function fixtureUrl() {
  const url = new URL(process.env.FISCAL_CONCURRENCY_DATABASE_URL);
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));
  assert.equal(url.pathname, '/mcp_concurrency');
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
  return url.toString();
}

const connectionString = fixtureUrl();
const control = new Pool({ connectionString, options: `-c search_path=${SCHEMA}` });
const pools = [control];
const holds = [];

function sqlOver(target) {
  return {
    $queryRawUnsafe: async (query, ...values) => (await target.query(query, values)).rows,
    $executeRawUnsafe: async (query, ...values) => (await target.query(query, values)).rowCount ?? 0,
  };
}

/** The package's store on a connection of its own; `beforeCommit` runs with the transaction still open. */
function storeOn(name, beforeCommit = async () => {}) {
  const pool = new Pool({ connectionString, application_name: name, options: `-c search_path=${SCHEMA}`, max: 1 });
  pools.push(pool);
  return createPrismaFiscalStore({
    prisma: {
      ...sqlOver(pool),
      async $transaction(run) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const result = await run(sqlOver(client));
          await beforeCommit();
          await client.query('COMMIT');
          return result;
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        } finally {
          client.release();
        }
      },
    },
  });
}

function latch() {
  const reached = Promise.withResolvers();
  const released = Promise.withResolvers();
  const held = {
    reached: reached.promise,
    arrive: () => reached.resolve(),
    release: () => released.resolve(),
    pause: async () => {
      reached.resolve();
      await released.promise;
    },
  };
  holds.push(held);
  return held;
}

const settle = (promise) => promise.then((value) => ({ value }), (error) => ({ error }));

/** Until the call stops at `held`, or ends without reaching it. */
async function stopped(held, done) {
  void done.then(held.arrive);
  await held.reached;
}

/** Whether the connection `name` waits for a lock: asked again until it does, or until its call, `done`, has ended. */
async function waitsForLock(name, done) {
  let ended = false;
  void done.then(() => { ended = true; });
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const { rowCount } = await control.query(
      `SELECT 1 FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
        WHERE a.application_name = $1 AND NOT l.granted`,
      [name],
    );
    if (rowCount > 0) return true;
    if (ended) return false;
  }
  throw new Error(`${name} neither waited for a lock nor finished`);
}

/** `first` stops just before its commit, `second` starts, and `first` commits once `second` waits or is done. */
async function overlap(first, second) {
  const held = latch();
  const firstDone = settle(first(storeOn('fiscal-first', held.pause)));
  await stopped(held, firstDone);
  const secondDone = settle(second(storeOn('fiscal-second')));
  const waited = await waitsForLock('fiscal-second', secondDone);
  held.release();
  return { first: await firstDone, second: await secondDone, waited };
}

const change = (store) => store.saveProfile({ ...PROFILE, cnpj: NEW }, { cnpj: OLD });

const documentOn = (seriesKind, number, status, contingency = null) => ({
  ...request(OLD, seriesKind), id: 'synthetic-note', subjectId: 'order-1', number, keyCode: '12345678', status,
  sale: { payments: [] }, totals: {}, buyerTaxId: null, accessKey: null, protocol: null, statusCode: null, statusReason: null,
  lastErrorClass: null, outcomeUnknown: false, issuedAt: AT, authorizedAt: null, contingency, cancelledAt: null,
  cancelReason: null, cancelProtocol: null, replacedById: null, numberVoid: null, xmlKey: contingency && 'synthetic-xml', eventXmlKey: null, attempts: 0,
  failures: 0, nextAttemptAt: null, attention: false, deadlineWarnedAt: null, createdAt: AT, updatedAt: AT,
});

const WRITES = {
  note: (store) => store.createDocument(request(OLD, 'ONLINE'), (number) => documentOn('ONLINE', number, 'PENDING')),
  'late offline note': (store) =>
    store.recordSignedDocument(documentOn('CONTINGENCY', 1, 'CONTINGENCY', { since: AT, reason: 'Sem conexao com a internet' }), {
      documentId: 'synthetic-note', kind: 'SIGN_OFFLINE', fromStatus: 'PENDING', toStatus: 'CONTINGENCY', at: AT, errorClass: null, code: null, answer: {},
    }),
  block: (store) => store.reserveContingencyBlock({ request: request(OLD, 'CONTINGENCY'), size: 50, id: 'synthetic-block', holder: 'register-1', at: AT }),
};

const count = async (table, cnpj) => Number((await control.query(`SELECT count(*) AS n FROM ${table} WHERE issuer_cnpj = $1`, [cnpj])).rows[0].n);
const storedCnpj = async () => (await control.query('SELECT cnpj FROM fiscal_emitter_profiles WHERE owner_id = $1', [OWNER])).rows[0].cnpj;
const counters = async (cnpj) =>
  (await control.query(
    "SELECT series, next_number FROM fiscal_number_counters WHERE issuer_cnpj = $1 AND environment = 'homologacao' ORDER BY series",
    [cnpj],
  )).rows.map((row) => [Number(row.series), Number(row.next_number)]);
const owed = async () => (await count('fiscal_documents', OLD)) + (await count('fiscal_contingency_blocks', OLD));

before(async () => {
  await control.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE; CREATE SCHEMA ${SCHEMA}`);
  const migrations = new URL('../../prisma/migrations/', import.meta.url);
  for (const name of (await readdir(migrations)).filter((entry) => /^\d/.test(entry)).sort()) {
    await control.query(await readFile(new URL(`${name}/migration.sql`, migrations), 'utf8'));
  }
});

beforeEach(async () => {
  await control.query('TRUNCATE fiscal_emitter_profiles, fiscal_issuing_points, fiscal_number_counters, fiscal_documents, fiscal_contingency_blocks CASCADE');
  const store = storeOn('fiscal-setup');
  await store.saveProfile(PROFILE);
  await store.createIssuingPoint(point(POINT, 1, 2), OLD, { online: 1, contingency: 1 });
});

after(async () => {
  for (const held of holds) held.release();
  await Promise.all(pools.map((pool) => pool.end()));
});

for (const [name, write] of Object.entries(WRITES)) {
  test(`a ${name} numbered first: the change waits for it, then is refused naming it`, async () => {
    const { first, second, waited } = await overlap(write, change);
    assert.equal(first.error, undefined);
    assert.equal(second.error?.code, 'ISSUER_CHANGE_PENDING', `the change went through beside a ${name} of the old CNPJ`);
    assert.equal(second.error.pending.length, 1);
    assert.equal(await storedCnpj(), OLD);
    assert.deepEqual(await counters(NEW), []);
    assert.ok(waited);
  });

  test(`a change first: the ${name} waits for it, then is refused with no number drawn`, async () => {
    const { first, second, waited } = await overlap(change, write);
    assert.equal(first.error, undefined);
    assert.equal(second.error?.code, 'ISSUER_CHANGED', `a ${name} was numbered under the CNPJ the store had left`);
    assert.equal(await storedCnpj(), NEW);
    assert.equal(await owed(), 0);
    assert.deepEqual(await counters(OLD), [[1, 1], [2, 1]]);
    assert.ok(waited);
  });
}

const LATER = '2026-11-20T16:30:00.000Z';
const OFFLINE_SINCE = { since: AT, reason: 'Sem conexao com a internet' };
const eventOf = (kind, fromStatus, toStatus, at) => ({ documentId: 'synthetic-note', kind, fromStatus, toStatus, at, errorClass: null, code: null, answer: {} });

/** An offline note of the old CNPJ that SEFAZ rejected: it holds nothing (FUT-9146). */
async function rejectedOfflineNote() {
  const store = storeOn('fiscal-setup');
  const signed = documentOn('CONTINGENCY', 1, 'CONTINGENCY', OFFLINE_SINCE);
  await store.recordSignedDocument(signed, eventOf('SIGN_OFFLINE', 'PENDING', 'CONTINGENCY', AT));
  const stored = await store.getDocument(OWNER, 'synthetic-note');
  assert.ok(await store.saveTransition(stored, { document: { ...stored, status: 'REJECTED', updatedAt: LATER }, event: eventOf('REJECT', 'CONTINGENCY', 'REJECTED', LATER) }));
  return store.getDocument(OWNER, 'synthetic-note');
}

/** The write a resend ends on: the rejected note, signed again, is to be sent again. */
const resend = (rejected) => (store) =>
  store.saveTransition(rejected, { document: { ...rejected, status: 'CONTINGENCY', updatedAt: '2026-11-20T17:30:00.000Z' }, event: eventOf('RESIGN', 'REJECTED', 'CONTINGENCY', LATER) });
const noteStatus = async () => (await control.query("SELECT status FROM fiscal_documents WHERE id = 'synthetic-note'")).rows[0].status;

test('a rejected offline note signed again first: the change waits for it, then is refused naming it', async () => {
  const { first, second, waited } = await overlap(resend(await rejectedOfflineNote()), change);
  assert.equal(first.value, true);
  assert.equal(second.error?.code, 'ISSUER_CHANGE_PENDING', 'the change went through beside a note of the old CNPJ still to be sent');
  assert.deepEqual(second.error.pending.map((item) => [item.kind, item.from, item.to]), [['OFFLINE_NOTE_NOT_SENT', 1, 1]]);
  assert.equal(await storedCnpj(), OLD);
  assert.equal(await noteStatus(), 'CONTINGENCY');
  assert.ok(waited);
});

test('a change first: the rejected offline note signed again waits for it, then is refused and stays rejected', async () => {
  const { first, second, waited } = await overlap(change, resend(await rejectedOfflineNote()));
  assert.equal(first.error, undefined);
  assert.equal(second.error?.code, 'ISSUER_CHANGED', 'a note of the CNPJ the store had left was put back to be sent');
  assert.equal(await storedCnpj(), NEW);
  assert.equal(await noteStatus(), 'REJECTED');
  assert.ok(waited);
});

test('an issuing point created first: the change waits, and gives it counters under the new CNPJ too', async () => {
  const create = (store) => store.createIssuingPoint(point('second-point', 3, 4), OLD, { online: 1, contingency: 1 });
  const { first, second, waited } = await overlap(create, change);
  assert.equal(first.error, undefined);
  assert.equal(second.error, undefined);
  assert.deepEqual(await counters(NEW), [[1, 1], [2, 1], [3, 1], [4, 1]], 'an issuing point was left with no counter under the new CNPJ');
  assert.ok(waited);
});

test('two changes at once: the second is a conflict, and the first one stands', async () => {
  const other = (store) => store.saveProfile({ ...PROFILE, cnpj: '19131243000197' }, { cnpj: OLD });
  const { first, second, waited } = await overlap(change, other);
  assert.equal(first.error, undefined);
  assert.equal(second.error?.code, 'CONFLICT');
  assert.equal(await storedCnpj(), NEW);
  assert.ok(waited);
});

const RANGE = { ownerId: OWNER, blockId: 'synthetic-block' };
const unused = () => { throw new Error('not part of this case'); };

/** The document service over one store; `voided` collects the ranges sent to the fake SEFAZ. */
function serviceOver(store, voided = []) {
  let id = 0;
  return createFiscalDocuments({
    store,
    issuer: {
      inutilize: async ({ from, to }) => {
        voided.push([from, to]);
        return { ok: true, answer: { inutilizationXml: null, protocol: 'synthetic-protocol' } };
      },
    },
    signing: { STORE_CERTIFICATE: { kind: 'STORE_CERTIFICATE', materialFor: async () => ({ certificate: { pfxBase64: 'x', password: 'x' }, csc: null }) } },
    cipher: { encrypt: unused, decrypt: unused },
    readCertificate: unused,
    storage: { put: unused, get: unused },
    sales: { saleFor: unused },
    notify: { emit: unused },
    now: () => new Date(AT),
    utcOffset: () => '-03:00',
    reasons: { contingency: 'SEFAZ indisponivel no momento', inutilization: 'Numero nao utilizado na emissao', substitution: 'Substituida por outra em contingencia' },
    staleAfterMs: 300_000,
    nfceOnlineToleranceMs: 900_000,
    newId: () => `synthetic-void-${(id += 1)}`,
  });
}

const releaseAt = (store, sequenceUsed, nothingToCome = false) =>
  serviceOver(store).releaseBlock({ ...RANGE, holder: 'register-1', sequenceUsed, nothingToCome });
const confirmLost = (store) => serviceOver(store).confirmBlockLost({ ...RANGE, confirmedBy: 'person-1' });
const storedLoss = async () =>
  (await control.query("SELECT used_up_to, lost_confirmed_by FROM fiscal_contingency_blocks WHERE id = 'synthetic-block'")).rows[0];
const storedBlock = async () => (await control.query("SELECT fate, used_up_to, released_at IS NOT NULL AS released FROM fiscal_contingency_blocks WHERE id = 'synthetic-block'")).rows[0];
const storedVoids = async () =>
  (await control.query('SELECT first_number, last_number FROM fiscal_contingency_voids ORDER BY first_number')).rows.map((row) => [row.first_number, row.last_number]);

/** A store whose `method` waits for `held` before it runs. */
const pausedAt = (store, method, held) => ({
  ...store,
  [method]: async (...input) => {
    await held.pause();
    return store[method](...input);
  },
});

/** The service call inside one transaction of its own, held open just before its commit. */
async function uncommitted(name, held, run) {
  const pool = new Pool({ connectionString, application_name: name, options: `-c search_path=${SCHEMA}`, max: 1 });
  pools.push(pool);
  await pool.query('BEGIN');
  try {
    const result = await run(createPrismaFiscalStore({ prisma: { ...sqlOver(pool), $transaction: unused } }));
    await held.pause();
    await pool.query('COMMIT');
    return result;
  } catch (error) {
    await pool.query('ROLLBACK');
    throw error;
  }
}

test('a release not committed yet: a void beside it is refused, and after it only the unused numbers go', async () => {
  await WRITES.block(storeOn('fiscal-setup'));
  const held = latch();
  const release = settle(uncommitted('fiscal-first', held, (store) => releaseAt(store, 3)));
  await stopped(held, release);
  const voided = [];
  const beside = await settle(serviceOver(storeOn('fiscal-second'), voided).voidKnownGaps(RANGE));
  assert.equal(beside.error?.code, 'TRANSITION_REFUSED', 'numbers were voided before the release was stored');
  assert.deepEqual(voided, []);
  held.release();
  assert.equal((await release).error, undefined);
  await serviceOver(storeOn('fiscal-second'), voided).voidKnownGaps(RANGE);
  assert.deepEqual(voided, [[4, 50]]);
  assert.deepEqual(await storedVoids(), [[4, 50]]);
});

test('a release that raises the used number while a void is under way: no used number is voided', async () => {
  await WRITES.block(storeOn('fiscal-setup'));
  await releaseAt(storeOn('fiscal-setup'), 3);
  const held = latch();
  const voided = [];
  const voiding = settle(serviceOver(pausedAt(storeOn('fiscal-first'), 'findContingencyBlock', held), voided).voidKnownGaps(RANGE));
  await stopped(held, voiding);
  await releaseAt(storeOn('fiscal-second'), 7);
  held.release();
  assert.equal((await voiding).error, undefined);
  assert.deepEqual(voided, [], 'numbers 4 to 7, used by the holder, were voided');
  await serviceOver(storeOn('fiscal-first'), voided).voidKnownGaps(RANGE);
  assert.deepEqual(voided, [[8, 50]]);
  assert.deepEqual(await storedVoids(), [[8, 50]]);
});

test('a void that ends while a release is under way: the release is a conflict, and the block stays as voided', async () => {
  await WRITES.block(storeOn('fiscal-setup'));
  await releaseAt(storeOn('fiscal-setup'), 3);
  const held = latch();
  const raising = settle(releaseAt(pausedAt(storeOn('fiscal-first'), 'closeContingencyBlock', held), 7));
  await stopped(held, raising);
  const voided = [];
  await serviceOver(storeOn('fiscal-second'), voided).voidKnownGaps(RANGE);
  assert.deepEqual(voided, [[4, 50]]);
  held.release();
  assert.equal((await raising).error?.code, 'CONFLICT', 'a voided number was then counted as used');
  assert.deepEqual(await storedBlock(), { fate: 'CLOSED', used_up_to: 3, released: true });
});

test('a loss confirmed, not committed yet: a release that says nothing is to come waits, then is a conflict', async () => {
  await WRITES.block(storeOn('fiscal-setup'));
  await releaseAt(storeOn('fiscal-setup'), 3);
  const held = latch();
  const confirming = settle(uncommitted('fiscal-first', held, confirmLost));
  await stopped(held, confirming);
  const releasing = settle(releaseAt(storeOn('fiscal-second'), 3, true));
  const waited = await waitsForLock('fiscal-second', releasing);
  held.release();
  assert.equal((await confirming).error, undefined);
  assert.equal((await releasing).error?.code, 'CONFLICT', 'numbers a person confirmed as unknown became voidable');
  assert.ok(waited);
  assert.deepEqual(await storedLoss(), { used_up_to: 3, lost_confirmed_by: 'person-1' });
});

test('a release that says nothing is to come, not committed yet: a confirmation waits, then is a conflict', async () => {
  await WRITES.block(storeOn('fiscal-setup'));
  await releaseAt(storeOn('fiscal-setup'), 3);
  const held = latch();
  const releasing = settle(uncommitted('fiscal-first', held, (store) => releaseAt(store, 3, true)));
  await stopped(held, releasing);
  const confirming = settle(confirmLost(storeOn('fiscal-second')));
  const waited = await waitsForLock('fiscal-second', confirming);
  held.release();
  assert.equal((await releasing).error, undefined);
  assert.equal((await confirming).error?.code, 'CONFLICT');
  assert.ok(waited);
  assert.deepEqual(await storedLoss(), { used_up_to: 0, lost_confirmed_by: null });
});
