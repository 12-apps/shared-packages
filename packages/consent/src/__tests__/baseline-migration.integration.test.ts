/**
 * The baseline on a real PostgreSQL (PGlite): what it makes on an empty
 * database, and that it does nothing where the table is already there.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const BASELINE = readFileSync(join(__dirname, "../../prisma/migrations/20261230060000_marketing_consents/migration.sql"), "utf8");
const GRANTED = `('a', 'u1', 'c1', 'EMAIL', '2026-12-01', 'SIGNUP', 'v1', NULL, NULL, '2026-12-01')`;
const REVOKED = `('b', 'u2', 'c1', 'EMAIL', '2026-12-01', 'CHECKOUT', 'v1', '2026-12-02', 'UNSUBSCRIBE_LINK', '2026-12-02')`;
const INSERT = `INSERT INTO "marketing_consents" VALUES `;

/** Everything a second run could change: columns, constraints, indexes and rows. */
async function dump(db: PGlite) {
  const read = async (sql: string) => (await db.query(sql)).rows;
  return {
    columns: await read(`SELECT column_name, data_type, datetime_precision, is_nullable, column_default FROM information_schema.columns WHERE table_name = 'marketing_consents' ORDER BY ordinal_position`),
    constraints: await read(`SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = 'marketing_consents'::regclass ORDER BY conname`),
    indexes: await read(`SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'marketing_consents' ORDER BY indexname`),
    rows: await read(`SELECT * FROM "marketing_consents" ORDER BY id`),
  };
}

describe("the baseline migration", () => {
  let db: PGlite;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(BASELINE);
  }, 60_000);

  afterAll(() => db.close());

  it("makes the table with the names a host's SQL and its own migrations rely on, and no foreign key", async () => {
    const { columns, constraints, indexes } = await dump(db);
    const names = (rows: unknown[], key: string) => rows.map((row) => (row as Record<string, string>)[key]);
    expect(names(columns, "column_name")).toEqual([
      "id", "user_id", "client_id", "channel", "granted_at", "source", "wording_version", "revoked_at", "revoked_source", "updated_at",
    ]);
    expect(names(constraints, "conname")).toEqual([
      "marketing_consents_channel_check",
      "marketing_consents_pkey",
      "marketing_consents_revoked_pair_check",
      "marketing_consents_revoked_source_check",
      "marketing_consents_source_check",
    ]);
    expect(names(indexes, "indexname")).toEqual(["marketing_consents_active_idx", "marketing_consents_pkey", "marketing_consents_user_id_client_id_channel_key"]);
    expect(names(indexes, "indexdef")[0]).toContain("(client_id, user_id) WHERE (revoked_at IS NULL)");
  });

  it("does nothing a second time, on a table with rows", async () => {
    await db.exec(`${INSERT}${GRANTED}, ${REVOKED}`);
    const before = await dump(db);
    expect(before.rows).toHaveLength(2);
    await db.exec(BASELINE);
    expect(await dump(db)).toEqual(before);
  });

  it.each([
    ["another channel", `('c', 'u3', 'c1', 'SMS', now(), 'SIGNUP', 'v1', NULL, NULL, now())`, "channel_check"],
    ["another source", `('c', 'u3', 'c1', 'EMAIL', now(), 'IMPORT', 'v1', NULL, NULL, now())`, "source_check"],
    ["another way out", `('c', 'u3', 'c1', 'EMAIL', now(), 'SIGNUP', 'v1', now(), 'ADMIN', now())`, "revoked_source_check"],
    ["a revoke with no source", `('c', 'u3', 'c1', 'EMAIL', now(), 'SIGNUP', 'v1', now(), NULL, now())`, "revoked_pair_check"],
    ["a second row for the same buyer, store and channel", GRANTED.replace("'a'", "'c'"), "user_id_client_id_channel_key"],
  ])("refuses %s", async (_case, row, rule) => {
    await expect(db.exec(INSERT + row)).rejects.toThrow(rule);
  });
});
