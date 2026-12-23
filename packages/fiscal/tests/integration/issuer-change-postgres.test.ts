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
 */
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { after, before, beforeEach, test } from 'node:test';
import { createPrismaFiscalStore } from '../../dist/documents/index.js';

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
    release: () => released.resolve(),
    pause: async () => {
      reached.resolve();
      await released.promise;
    },
  };
  holds.push(held);
  return held;
}

async function waitsForLock(name) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const { rowCount } = await control.query(
      "SELECT 1 FROM pg_stat_activity WHERE application_name = $1 AND wait_event_type = 'Lock'",
      [name],
    );
    if (rowCount > 0) return true;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`${name} neither waited for a lock nor finished`);
}

const settle = (promise) => promise.then((value) => ({ value }), (error) => ({ error }));

/** `first` stops just before its commit, `second` starts, and `first` commits once `second` waits or is done. */
async function overlap(first, second) {
  const held = latch();
  const firstDone = settle(first(storeOn('fiscal-first', held.pause)));
  await Promise.race([held.reached, firstDone]);
  const secondDone = settle(second(storeOn('fiscal-second')));
  const waited = await Promise.race([waitsForLock('fiscal-second'), secondDone.then(() => false)]);
  held.release();
  return { first: await firstDone, second: await secondDone, waited };
}

const change = (store) => store.saveProfile({ ...PROFILE, cnpj: NEW }, { cnpj: OLD });

const WRITES = {
  note: (store) =>
    store.createDocument(request(OLD, 'ONLINE'), (number) => ({
      ...request(OLD, 'ONLINE'), id: 'synthetic-note', subjectId: 'order-1', number, keyCode: '12345678', status: 'PENDING',
      sale: { payments: [] }, totals: {}, buyerTaxId: null, accessKey: null, protocol: null, statusCode: null, statusReason: null,
      lastErrorClass: null, outcomeUnknown: false, issuedAt: AT, authorizedAt: null, contingency: null, cancelledAt: null,
      cancelReason: null, cancelProtocol: null, replacedById: null, numberVoid: null, xmlKey: null, eventXmlKey: null, attempts: 0,
      failures: 0, nextAttemptAt: null, attention: false, deadlineWarnedAt: null, createdAt: AT, updatedAt: AT,
    })),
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
