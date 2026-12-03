/**
 * The package migration, run for real on PGlite (WASM Postgres): the tables
 * exist with every column the partial maps, the CHECKs refuse what the core
 * refuses, the cascade takes correlation rows with their attempt, and the
 * three read paths are served by an index, not a sequential scan.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const PRISMA_DIR = resolve(import.meta.dirname, '../../prisma');
const MIGRATIONS_DIR = join(PRISMA_DIR, 'migrations');

async function applyMigrations(target: PGlite): Promise<void> {
  const entries = await readdir(MIGRATIONS_DIR, { withFileTypes: true });
  const dirs = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  expect(dirs.length).toBeGreaterThan(0);
  for (const dir of dirs) await target.exec(await readFile(join(MIGRATIONS_DIR, dir, 'migration.sql'), 'utf8'));
}

/** `{ table: [column, …] }` from the partial's `@@map` / `@map` / bare scalar fields. */
async function partialColumns(): Promise<Record<string, string[]>> {
  const source = await readFile(join(PRISMA_DIR, 'integration-log.prisma'), 'utf8');
  const tables: Record<string, string[]> = {};
  for (const [, body] of source.matchAll(/^model \w+ \{\n([\s\S]*?)^\}/gm)) {
    const table = /@@map\("([^"]+)"\)/.exec(body!)?.[1];
    if (!table) throw new Error('every model maps its table');
    const columns: string[] = [];
    for (const line of body!.split('\n')) {
      const field = /^\s+(\w+)\s+(String|Int|DateTime|Json|Boolean)\b\??\s*(.*)$/.exec(line);
      if (!field) continue;
      columns.push(/@map\("([^"]+)"\)/.exec(field[3]!)?.[1] ?? field[1]!);
    }
    tables[table] = columns;
  }
  return tables;
}

let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  await applyMigrations(db);
});

afterEach(async () => {
  await db.close();
});

async function insertAttempt(id: string, overrides: Record<string, string> = {}): Promise<void> {
  const values = {
    outcome: "'ok'",
    direction: "'outbound'",
    started_at: "'2026-12-03T10:00:00Z'",
    expires_at: "'2026-12-04T10:00:00Z'",
    ...overrides,
  };
  await db.query(
    `INSERT INTO integration_attempts (id, integration, operation, direction, outcome, started_at, duration_ms, expires_at)
     VALUES ($1, 'acme-pay', 'charge.create', ${values.direction}, ${values.outcome}, ${values.started_at}, 10, ${values.expires_at})`,
    [id],
  );
}

describe('the integration-log migration', () => {
  it('creates every column the Prisma partial maps', async () => {
    const expected = await partialColumns();
    expect(Object.keys(expected).sort()).toEqual(['integration_attempt_correlations', 'integration_attempts']);
    for (const [table, columns] of Object.entries(expected)) {
      const { rows } = await db.query<{ column_name: string }>(
        'SELECT column_name FROM information_schema.columns WHERE table_name = $1',
        [table],
      );
      expect(rows.map((row) => row.column_name).sort()).toEqual([...columns].sort());
    }
  });

  it('refuses an unknown outcome or direction, an attempt number below 1 and a negative duration', async () => {
    await expect(insertAttempt('a1', { outcome: "'meh'" })).rejects.toThrow(/outcome_check/);
    await expect(insertAttempt('a2', { direction: "'sideways'" })).rejects.toThrow(/direction_check/);
    await insertAttempt('a3');
    await expect(db.query("UPDATE integration_attempts SET attempt_number = 0 WHERE id = 'a3'")).rejects.toThrow(
      /attempt_number_check/,
    );
    await expect(db.query("UPDATE integration_attempts SET duration_ms = -1 WHERE id = 'a3'")).rejects.toThrow(
      /duration_ms_check/,
    );
  });

  it('defaults the correlation map to {} and the attempt number to 1', async () => {
    await insertAttempt('a1');
    const { rows } = await db.query<{ correlation: unknown; attempt_number: number }>(
      "SELECT correlation, attempt_number FROM integration_attempts WHERE id = 'a1'",
    );
    expect(rows[0]).toEqual({ correlation: {}, attempt_number: 1 });
  });

  it('deletes correlation rows with their attempt (the prune is one delete)', async () => {
    await insertAttempt('old', { expires_at: "'2026-12-01T00:00:00Z'" });
    await insertAttempt('new', { expires_at: "'2026-12-09T00:00:00Z'" });
    await db.exec(`
      INSERT INTO integration_attempt_correlations (attempt_id, kind, value, started_at) VALUES
        ('old', 'payment', 'pay_1', '2026-12-03T10:00:00Z'),
        ('old', 'order', 'o_1', '2026-12-03T10:00:00Z'),
        ('new', 'payment', 'pay_1', '2026-12-03T10:00:00Z');
    `);
    const deleted = await db.query("DELETE FROM integration_attempts WHERE expires_at <= '2026-12-05T00:00:00Z'");
    expect(deleted.affectedRows).toBe(1);
    const { rows } = await db.query<{ attempt_id: string }>('SELECT attempt_id FROM integration_attempt_correlations');
    expect(rows).toEqual([{ attempt_id: 'new' }]);
  });

  it('refuses a correlation row for an attempt that does not exist, and a duplicate kind on one attempt', async () => {
    await expect(
      db.query(
        "INSERT INTO integration_attempt_correlations (attempt_id, kind, value, started_at) VALUES ('ghost', 'payment', 'p', now())",
      ),
    ).rejects.toThrow(/foreign key/);
    await insertAttempt('a1');
    await db.query(
      "INSERT INTO integration_attempt_correlations (attempt_id, kind, value, started_at) VALUES ('a1', 'payment', 'p', now())",
    );
    await expect(
      db.query(
        "INSERT INTO integration_attempt_correlations (attempt_id, kind, value, started_at) VALUES ('a1', 'payment', 'q', now())",
      ),
    ).rejects.toThrow(/duplicate key/);
  });

});

/**
 * N1 (IL1 review round 1): the reads the package makes, EXPLAINed on 50,000
 * rows (two days of them, as the retention keeps) with the planner free to choose (no `enable_seqscan = off`). The SQL is
 * what the Prisma calls in `src/query/prisma-reader.ts` and `src/sinks/prisma.ts`
 * ask for. 1% of the rows are failures, over 20 integrations (and one rare
 * one, 0.1%) and 200 tenants.
 */
describe('every read is index-backed at volume', () => {
  // 50k, not 200k (FUT-6161): every plan below is the same at both sizes, and
  // 200k took 96 s per case on main's busy runner, past vitest's 60 s RPC timeout.
  const ROWS = 50_000;
  /** Two days of rows, whatever ROWS is: the windows below are dates. */
  const STEP_MS = Math.floor(172_800_000 / ROWS);

  // Seeded in chunks: one PGlite call is one synchronous WASM run, and a single
  // large insert held the worker past vitest's 60 s RPC timeout on a busy
  // runner ("Timeout calling onTaskUpdate", FUT-6161).
  const CHUNK = 20_000;

  async function seed(): Promise<void> {
    for (let from = 1; from <= ROWS; from += CHUNK) {
      const to = Math.min(from + CHUNK - 1, ROWS);
      await seedRange(from, to);
    }
    await db.exec('ANALYZE;');
  }

  async function seedRange(from: number, to: number): Promise<void> {
    await db.exec(`
      INSERT INTO integration_attempts
        (id, integration, operation, direction, outcome, tenant_id, started_at, duration_ms, error_class, expires_at)
      SELECT
        'att-' || i,
        CASE WHEN i % 1000 = 0 THEN 'int-rare' ELSE 'int-' || (i % 20) END,
        'op-' || (i % 7),
        'outbound',
        CASE WHEN i % 100 = 0 THEN 'failure' ELSE 'ok' END,
        't-' || (i % 200),
        timestamp '2026-12-01 00:00:00' + (i * interval '${STEP_MS} milliseconds'),
        10,
        CASE WHEN i % 100 = 0 THEN 'http_5xx' END,
        timestamp '2026-12-02 00:00:00' + (i * interval '${STEP_MS} milliseconds')
      FROM generate_series(${from}, ${to}) AS i;
      INSERT INTO integration_attempt_correlations (attempt_id, kind, value, tenant_id, started_at)
      SELECT 'att-' || i, 'payment', 'pay-' || (i % 50000), 't-' || (i % 200),
        timestamp '2026-12-01 00:00:00' + (i * interval '${STEP_MS} milliseconds')
      FROM generate_series(${from}, ${to}) AS i;
    `);
  }

  const plan = async (sql: string) =>
    (await db.query<{ 'QUERY PLAN': string }>(`EXPLAIN ${sql}`)).rows.map((row) => row['QUERY PLAN']).join('\n');

  it('timeline, list, failure summary and prune each read an index, never the whole table', async () => {
    await seed();
    const reads: Record<string, [string, RegExp]> = {
      'timeline, oldest first': [
        "SELECT * FROM integration_attempt_correlations WHERE kind = 'payment' AND value = 'pay-7' " +
          'ORDER BY started_at ASC, attempt_id ASC LIMIT 201',
        /kind_value_started_at_idx/,
      ],
      'timeline, newest first, one tenant, past a cursor': [
        "SELECT * FROM integration_attempt_correlations WHERE kind = 'payment' AND value = 'pay-7' AND tenant_id = 't-7' " +
          "AND (started_at < '2026-12-02T12:00:00' OR (started_at = '2026-12-02T12:00:00' AND attempt_id < 'att-9')) " +
          'ORDER BY started_at DESC, attempt_id DESC LIMIT 201',
        /kind_value_started_at_idx/,
      ],
      'the timeline join to attempts': ["SELECT * FROM integration_attempts WHERE id IN ('att-7', 'att-50007')", /pkey/],
      'list, unfiltered': ['SELECT * FROM integration_attempts ORDER BY started_at DESC, id DESC LIMIT 51', /started_at_idx/],
      // A busy integration is found fastest by walking started_at_idx; a rare one needs its own index.
      'list by a rare integration': [
        "SELECT * FROM integration_attempts WHERE integration = 'int-rare' ORDER BY started_at DESC, id DESC LIMIT 51",
        /integration_started_at_idx/,
      ],
      'list by tenant': [
        "SELECT * FROM integration_attempts WHERE tenant_id = 't-3' ORDER BY started_at DESC, id DESC LIMIT 51",
        /tenant_id_started_at_idx/,
      ],
      // At 1% failures the planner walks started_at backwards (about 100 entries per failure row)
      // or reads the failures from (outcome, started_at); either is bounded, neither scans the table.
      'list by outcome': [
        "SELECT * FROM integration_attempts WHERE outcome IN ('failure', 'timeout') ORDER BY started_at DESC, id DESC LIMIT 51",
        /outcome_started_at_idx|integration_attempts_started_at_idx/,
      ],
      'failure summary': [
        'SELECT integration, operation, error_class, outcome, count(*), max(started_at) FROM integration_attempts ' +
          "WHERE outcome IN ('failure', 'timeout', 'refused') AND started_at >= '2026-12-01' AND started_at < '2026-12-03' " +
          'GROUP BY integration, operation, error_class, outcome ORDER BY max(started_at) DESC LIMIT 50',
        /outcome_started_at_idx/,
      ],
      'prune: the batch boundary': [
        "SELECT * FROM integration_attempts WHERE expires_at <= '2026-12-02T06:00:00' ORDER BY expires_at ASC OFFSET 999 LIMIT 1",
        /expires_at_idx/,
      ],
      'prune: one batch': ["DELETE FROM integration_attempts WHERE expires_at <= '2026-12-02T00:15:00'", /expires_at_idx/],
    };
    for (const [name, [sql, index]] of Object.entries(reads)) {
      const explained = await plan(sql);
      expect(explained, name).toMatch(index);
      expect(explained, name).not.toMatch(/Seq Scan on integration_attempt/);
    }
  }, 180_000);

  it('the failure summary reads the failures, not the successes around them', async () => {
    await seed();
    const { rows } = await db.query<{ 'QUERY PLAN': string }>(
      'EXPLAIN (ANALYZE, FORMAT TEXT) SELECT integration, operation, error_class, outcome, count(*) FROM integration_attempts ' +
        "WHERE outcome IN ('failure', 'timeout', 'refused') AND started_at >= '2026-12-01' AND started_at < '2026-12-03' " +
        'GROUP BY integration, operation, error_class, outcome',
    );
    const text = rows.map((row) => row['QUERY PLAN']).join('\n');
    const scanned = [...text.matchAll(/Index (?:Only )?Scan[^\n]*actual time=[^\n]*rows=(\d+)/g)].map((match) => Number(match[1]));
    const bitmap = [...text.matchAll(/Bitmap Heap Scan[^\n]*actual time=[^\n]*rows=(\d+)/g)].map((match) => Number(match[1]));
    const read = Math.max(0, ...scanned, ...bitmap);
    expect(read).toBeGreaterThan(0);
    expect(read).toBeLessThanOrEqual(ROWS / 100);
  }, 180_000);
});
