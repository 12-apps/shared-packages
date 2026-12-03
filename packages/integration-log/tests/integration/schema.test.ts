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
      db.query("INSERT INTO integration_attempt_correlations VALUES ('ghost', 'payment', 'p', now())"),
    ).rejects.toThrow(/foreign key/);
    await insertAttempt('a1');
    await db.query("INSERT INTO integration_attempt_correlations VALUES ('a1', 'payment', 'p', now())");
    await expect(
      db.query("INSERT INTO integration_attempt_correlations VALUES ('a1', 'payment', 'q', now())"),
    ).rejects.toThrow(/duplicate key/);
  });

  it('serves the timeline, the prune and the failure filter from an index', async () => {
    await db.exec('SET enable_seqscan = off');
    const plan = async (sql: string) =>
      (await db.query<{ 'QUERY PLAN': string }>(`EXPLAIN ${sql}`)).rows.map((row) => row['QUERY PLAN']).join('\n');

    const timeline = await plan(
      "SELECT * FROM integration_attempt_correlations WHERE kind = 'payment' AND value = 'pay_1' " +
        'ORDER BY started_at, attempt_id LIMIT 201',
    );
    const prune = await plan('DELETE FROM integration_attempts WHERE expires_at <= now()');
    const failing = await plan(
      "SELECT * FROM integration_attempts WHERE integration = 'acme-pay' AND operation = 'charge.create' " +
        "AND outcome = 'failure' AND started_at >= now() - interval '1 day'",
    );
    const byTenant = await plan(
      "SELECT * FROM integration_attempts WHERE tenant_id = 't_1' ORDER BY started_at DESC LIMIT 51",
    );
    expect(timeline).toMatch(/kind_value_started_at_idx/);
    expect(prune).toMatch(/expires_at_idx/);
    expect(failing).toMatch(/operation_outcome_started__idx/);
    expect(byTenant).toMatch(/tenant_id_started_at_idx/);
  });
});
