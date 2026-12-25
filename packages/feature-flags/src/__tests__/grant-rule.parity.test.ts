import { describe, expect, it } from "vitest";

import { createFlagReader, type FlagDefinition, grantRule, userFlagGrantedSql } from "../index";
import { fakeDb } from "./fake-db";

/**
 * The reader and the SQL fragment render ONE rule ({@link grantRule}). Here the
 * reader runs against `fakeDb`, which honours exactly the `where` it sends, and
 * the fragment is pinned to its text and to values that ARE the rule's, for
 * every case the veil decides: enabled, disabled, a key outside the catalog, a
 * retired key, no row, a blank user and an empty catalog. That the rendered SQL
 * answers the same on Postgres is proven by the host, where real-database
 * tests live (future-pay, the network plan's integration test).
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

const FRAGMENT =
  'EXISTS (SELECT 1 FROM "user_feature_grants" g WHERE g."user_id" = $1 AND g."enabled" = $2 AND g."flag_key" = ANY($3::text[]))';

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
];

async function readerSays(catalog: readonly FlagDefinition[], userId: string, key: string): Promise<boolean> {
  const { db } = fakeDb(ROWS);
  return createFlagReader({ db: () => Promise.resolve(db), catalog }).isEnabled(userId, key);
}

/** The fragment for the case, checked to be the rule's: the same text always, the rule's own values bound. */
function fragmentOf(catalog: readonly FlagDefinition[], userId: string, key: string): Query {
  const fragment = userFlagGrantedSql(sql, catalog, userId, key);
  const rule = grantRule(catalog, userId, key);
  expect(fragment.text).toBe(FRAGMENT);
  expect(fragment.values).toEqual([rule.userId, rule.enabled, rule.flagKey.in]);
  return fragment;
}

describe("grantRule — the reader and the SQL fragment render one rule", () => {
  const cases: ReadonlyArray<readonly [string, string, string, boolean, readonly string[]]> = [
    ["an enabled catalog grant", "u1", "delivery-beta", true, ["delivery-beta"]],
    ["a disabled row (the explicit opt-out)", "u1", "novo-dashboard", false, ["novo-dashboard"]],
    ["a retired key that still has a row", "u1", "retired-flag", false, []],
    ["a key that was never in the catalog", "u1", "never-granted", false, []],
    ["no row for this user", "u3", "delivery-beta", false, ["delivery-beta"]],
    ["another user's enabled grant", "u2", "novo-dashboard", true, ["novo-dashboard"]],
    ["a blank user, even with a blank-id row", "", "delivery-beta", false, []],
    ["a whitespace user", "   ", "delivery-beta", false, []],
  ];

  it.each(cases)("%s", async (_name, userId, key, expected, keys) => {
    expect(await readerSays(CATALOG, userId, key)).toBe(expected);
    // Only enabled rows of the asked catalog keys can match; an empty key list is FALSE in SQL.
    expect(fragmentOf(CATALOG, userId, key).values).toEqual([userId, true, keys]);
  });

  it("an empty catalog lights nothing in either rendering", async () => {
    expect(await readerSays([], "u1", "delivery-beta")).toBe(false);
    expect(fragmentOf([], "u1", "delivery-beta").values).toEqual(["u1", true, []]);
  });

  it("asks only enabled rows: the rule says so, and the fragment binds it", () => {
    expect(grantRule(CATALOG, "u1").enabled).toBe(true);
    expect(fragmentOf(CATALOG, "u1", "delivery-beta").values[1]).toBe(true);
  });

  it("binds the user and the keys as parameters, never as SQL text", () => {
    const hostile = "u1' OR '1'='1";
    const fragment = fragmentOf(CATALOG, hostile, "delivery-beta");
    expect(fragment.text).not.toContain("u1");
    expect(fragment.text).not.toContain("delivery-beta");
    expect(fragment.values).toEqual([hostile, true, ["delivery-beta"]]);
  });
});
