import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createFlagReader,
  type FeatureFlagsDb,
  type FlagDefinition,
  grantRule,
  type UserFeatureGrantRow,
  userFlagGrantedSql,
} from "../index";

/**
 * The reader and the SQL fragment render ONE rule ({@link grantRule}); this
 * runs both against the same rows in a real Postgres and requires the same
 * answer for every case the veil decides: enabled, disabled, a key outside
 * the catalog, a retired key, no row, a blank user and an empty catalog.
 */

interface Query {
  readonly text: string;
  readonly values: unknown[];
}

/** A tag that binds every value as `$n`, the way `Prisma.sql` does. */
const sql = (strings: TemplateStringsArray, ...values: unknown[]): Query => ({
  text: strings.reduce((text, part, index) => `${text}$${index}${part}`),
  values,
});

const CATALOG: readonly FlagDefinition[] = [
  { key: "delivery-beta", label: "Delivery (beta)" },
  { key: "novo-dashboard", label: "Novo dashboard" },
];

/** `retired-flag` has rows but left the catalog; `never-granted` has none. */
const ROWS = [
  { userId: "u1", flagKey: "delivery-beta", enabled: true },
  { userId: "u1", flagKey: "novo-dashboard", enabled: false },
  { userId: "u1", flagKey: "retired-flag", enabled: true },
  { userId: "u2", flagKey: "novo-dashboard", enabled: true },
  { userId: "", flagKey: "delivery-beta", enabled: true },
] as const;

let pg: PGlite;

/**
 * The structural delegate over the same table, translating exactly the
 * `where` the reader sends, so the reader's query runs in Postgres too.
 */
function pgDb(): FeatureFlagsDb {
  const findMany: FeatureFlagsDb["userFeatureGrant"]["findMany"] = async (args) => {
    const where = args.where ?? {};
    const keys = typeof where.flagKey === "object" ? where.flagKey.in : null;
    const { rows } = await pg.query<{ flag_key: string }>(
      `SELECT flag_key FROM user_feature_grants
        WHERE user_id = $1 AND ($2::boolean IS NULL OR enabled = $2) AND ($3::text[] IS NULL OR flag_key = ANY($3))`,
      [where.userId ?? null, where.enabled ?? null, keys],
    );
    return rows.map((row) => ({ flagKey: row.flag_key }) as UserFeatureGrantRow);
  };
  const refuse = (): never => {
    throw new Error("the reader only reads with findMany");
  };
  return {
    userFeatureGrant: { findMany, findUnique: refuse, upsert: refuse, delete: refuse, count: refuse },
  };
}

async function fragmentSays(catalog: readonly FlagDefinition[], userId: string, key: string): Promise<boolean> {
  const fragment = userFlagGrantedSql(sql, catalog, userId, key);
  const { rows } = await pg.query<{ granted: boolean }>(`SELECT ${fragment.text} AS granted`, fragment.values);
  return rows[0]?.granted ?? false;
}

async function readerSays(catalog: readonly FlagDefinition[], userId: string, key: string): Promise<boolean> {
  const reader = createFlagReader({ db: () => Promise.resolve(pgDb()), catalog });
  return reader.isEnabled(userId, key);
}

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(`CREATE TABLE user_feature_grants (
    id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id text NOT NULL,
    flag_key text NOT NULL,
    enabled boolean NOT NULL DEFAULT true,
    UNIQUE (user_id, flag_key)
  )`);
  for (const row of ROWS) {
    await pg.query("INSERT INTO user_feature_grants (user_id, flag_key, enabled) VALUES ($1, $2, $3)", [
      row.userId,
      row.flagKey,
      row.enabled,
    ]);
  }
});

afterAll(async () => {
  await pg.close();
});

describe("grantRule — the reader and the SQL fragment agree", () => {
  const cases: ReadonlyArray<readonly [string, string, string, boolean]> = [
    ["an enabled catalog grant", "u1", "delivery-beta", true],
    ["a disabled row (the explicit opt-out)", "u1", "novo-dashboard", false],
    ["a retired key that still has a row", "u1", "retired-flag", false],
    ["a key that was never in the catalog", "u1", "never-granted", false],
    ["no row for this user", "u3", "delivery-beta", false],
    ["another user's enabled grant", "u2", "novo-dashboard", true],
    ["a blank user, even with a blank-id row", "", "delivery-beta", false],
    ["a whitespace user", "   ", "delivery-beta", false],
  ];

  it.each(cases)("%s", async (_name, userId, key, expected) => {
    expect(await fragmentSays(CATALOG, userId, key)).toBe(expected);
    expect(await readerSays(CATALOG, userId, key)).toBe(expected);
  });

  it("an empty catalog lights nothing in either rendering", async () => {
    expect(await fragmentSays([], "u1", "delivery-beta")).toBe(false);
    expect(await readerSays([], "u1", "delivery-beta")).toBe(false);
  });

  it("binds the user and the keys as parameters, never as SQL text", () => {
    const fragment = userFlagGrantedSql(sql, CATALOG, "u1'; DROP TABLE x; --", "delivery-beta");
    expect(fragment.text).not.toContain("u1");
    expect(fragment.text).not.toContain("delivery-beta");
    expect(fragment.values).toEqual(["u1'; DROP TABLE x; --", true, ["delivery-beta"]]);
  });

  it("is one rule: the fragment's values are the rule object's", () => {
    const rule = grantRule(CATALOG, "u1", "delivery-beta");
    expect(userFlagGrantedSql(sql, CATALOG, "u1", "delivery-beta").values).toEqual([
      rule.userId,
      rule.enabled,
      rule.flagKey.in,
    ]);
  });
});
