import { readdirSync, readFileSync } from "node:fs";

import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it, vi } from "vitest";

import type { CategoryRemovalJobPayload } from "../core/category-removal-port";
import { storeWith } from "./category-removal-fixture";
import { FIRST, asks, latest } from "./category-sync-fixture";
import { NOW, TENANT } from "./harness";
import { pgliteDb } from "./pglite-db";

/** The category removal on REAL Postgres (FUT-7685): the shipped migrations, then the engine's own writes under the table's CHECKs and unique key. */

/* eslint-disable test-flakiness/no-unmocked-fs, test-flakiness/no-database-operations, test-flakiness/no-test-isolation --
   The committed SQL and a real database are the subject. Each case boots its
   own in-memory PGlite inside the case, so nothing is shared between cases. */

vi.setConfig({ testTimeout: 60_000 });

const MIGRATIONS = new URL("../../prisma/migrations/", import.meta.url);
const sqlOf = (dir: string) => readFileSync(new URL(`${dir}/migration.sql`, MIGRATIONS), "utf8");

async function mounted() {
  const pg = new PGlite();
  for (const dir of readdirSync(MIGRATIONS).sort()) await pg.exec(sqlOf(dir));
  const store = await storeWith({ products: [], options: { store: pgliteDb(pg) } });
  await pg.query(
    `INSERT INTO marketplace_catalogue_categories (id, client_id, provider, host_category_id, name, external_id, updated_at)
     VALUES ('row-1', $1, 'IFOOD', 'hc-1', 'Burgers', 'cat-1', $2)`,
    [TENANT, NOW],
  );
  const rows = async () => (await pg.query("SELECT action, state, claimed_at, hidden_at IS NOT NULL AS hidden, removed_at IS NOT NULL AS removed FROM marketplace_catalogue_category_removals")).rows;
  return { pg, store, rows };
}

describe("the category removal on real Postgres", () => {
  it("hides, deletes and forgets the id, once the category's own row was purged too", async () => {
    const { pg, store, rows } = await mounted();
    await store.archive();
    await store.archive();
    await store.settle(() => store.calls.length > 0);
    expect(await rows()).toEqual([{ action: "REMOVE", state: "SENDING", claimed_at: null, hidden: true, removed: false }]);

    await pg.exec("DELETE FROM marketplace_catalogue_categories");
    await store.settle();

    expect(store.calls).toEqual(["UNAVAILABLE cat-1", "delete cat-1"]);
    expect(await rows()).toEqual([{ action: "REMOVE", state: "DONE", claimed_at: null, hidden: true, removed: true }]);
  });

  // PGlite serves one connection: this shows the claim's SQL and its millisecond stamps, not two backends racing on a row lock.
  it("lets one of two runs have the record", async () => {
    const { store, rows } = await mounted();
    await store.archive();
    const job = latest(asks(store.h)) as CategoryRemovalJobPayload;

    const ended = await Promise.allSettled([store.h.engine.runCategoryRemoval(job, FIRST), store.h.engine.runCategoryRemoval(job, FIRST)]);

    expect(ended.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(store.calls).toEqual(["UNAVAILABLE cat-1"]);
    expect(await rows()).toMatchObject([{ claimed_at: null, hidden: true }]);
  });

  it("replays its migration as a no-op, and refuses what it does not know", async () => {
    const { pg, store, rows } = await mounted();
    await store.archive();

    await pg.exec(sqlOf("20261224120000_marketplace_catalogue_category_removals"));

    expect(await rows()).toHaveLength(1);
    for (const change of ["action = 'HIDE'", "state = 'LOST'", "kept_code = 'WHY'", "failure_code = 'NO_IDEA'", "provider = 'ifood'"]) {
      await expect(pg.query(`UPDATE marketplace_catalogue_category_removals SET ${change}`)).rejects.toThrow(/violates check constraint/);
    }
  });
});
