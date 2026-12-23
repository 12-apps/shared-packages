import { readdirSync, readFileSync } from "node:fs";

import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it, vi } from "vitest";

import type { CategorySyncJobPayload } from "../core/category-sync";
import { fakeIfood } from "./fake-ifood-categories";
import { NOW, TENANT, createHarness } from "./harness";
import { pgliteDb } from "./pglite-db";

/**
 * The category sync on REAL Postgres (FUT-7684): the shipped migrations, then
 * an ask and its run through the engine, so every write meets the table's
 * CHECKs and its unique key.
 */

/* eslint-disable test-flakiness/no-unmocked-fs, test-flakiness/no-database-operations, test-flakiness/no-test-isolation --
   The committed SQL and a real database are the subject. Each case boots its
   own in-memory PGlite inside the case, so nothing is shared between cases. */

vi.setConfig({ testTimeout: 60_000 });

const MIGRATIONS = new URL("../../prisma/migrations/", import.meta.url);
const SYNCS = "20261222120000_marketplace_catalogue_category_syncs";
const sqlOf = (dir: string) => readFileSync(new URL(`${dir}/migration.sql`, MIGRATIONS), "utf8");

async function mounted(answer?: Parameters<typeof fakeIfood>[1]) {
  const pg = new PGlite();
  for (const dir of readdirSync(MIGRATIONS).sort()) await pg.exec(sqlOf(dir));
  const ifood = fakeIfood({ "merchant-IFOOD": [{ id: "cat-1", name: "Burgers" }] }, answer);
  const h = createHarness({ http: ifood.http, store: pgliteDb(pg), categories: { list: async () => [{ id: "hc-1", name: "Lanches" }] } });
  await h.connect("IFOOD");
  await pg.query(
    `INSERT INTO marketplace_catalogue_categories (id, client_id, provider, host_category_id, name, external_id, updated_at)
     VALUES ('row-1', $1, 'IFOOD', 'hc-1', 'Burgers', 'cat-1', $2)`,
    // Stored before the store's first ask, on the engine's clock.
    [TENANT, new Date(NOW.getTime() - 60_000)],
  );
  const runLatest = (attempt = { attempt: 3, maxAttempts: 3 }) =>
    h.engine.runCategorySync(h.enqueued.filter((job) => job.name === "marketplace.categories").at(-1)?.payload as unknown as CategorySyncJobPayload, attempt);
  return { pg, h, ifood, runLatest };
}

describe("the category sync on real Postgres", () => {
  it("renames in place and stamps the ask", async () => {
    const { pg, h, ifood, runLatest } = await mounted();

    await h.engine.syncCategories({ clientId: TENANT });
    expect(await runLatest()).toEqual({ kind: "done", renamed: 1 });

    expect(ifood.posts()).toEqual([]);
    expect(ifood.merchants["merchant-IFOOD"]).toEqual([{ id: "cat-1", name: "Lanches" }]);
    const rows = await pg.query("SELECT name, external_id, rename_sent_at FROM marketplace_catalogue_categories");
    expect(rows.rows).toEqual([{ name: "Lanches", external_id: "cat-1", rename_sent_at: null }]);
    expect(await h.engine.categorySyncState(TENANT)).toMatchObject([{ provider: "IFOOD", state: "SENT", sentAt: NOW }]);
  });

  it("keeps on the row that a rename went out, until iFood answers", async () => {
    const patches = { sent: 0 };
    const { pg, h, runLatest } = await mounted((request) => {
      if (request.method !== "PATCH") return null;
      patches.sent += 1;
      if (patches.sent === 1) throw new Error("timeout");
      return null;
    });
    const row = async () => (await pg.query<{ name: string; sent: boolean }>("SELECT name, rename_sent_at IS NOT NULL AS sent FROM marketplace_catalogue_categories")).rows;

    await h.engine.syncCategories({ clientId: TENANT });
    expect(await runLatest()).toMatchObject({ kind: "owed" });
    expect(await row()).toEqual([{ name: "Burgers", sent: true }]);

    expect(await runLatest()).toEqual({ kind: "done", renamed: 1 });
    expect(await row()).toEqual([{ name: "Lanches", sent: false }]);
  });

  it("writes the category's id on what an older release sent, once, before the first rename", async () => {
    const { pg, h, runLatest } = await mounted();
    const first = Array.from({ length: 500 }, (_, at) => `('pub-${at}', '${TENANT}', 'IFOOD', 'p-${at}', 'PUBLISHED', '{"name":"Item ${at}","categoryName":"Burgers"}', now(), now(), now())`);
    await pg.exec(`INSERT INTO marketplace_catalogue_publications (id, client_id, provider, product_id, status, sent_item, requested_at, published_at, updated_at) VALUES ${first.join(", ")}`);
    const kept = async () => (await pg.query("SELECT DISTINCT sent_item->>'categoryId' AS id, count(*)::int AS items, count(DISTINCT sent_item->>'name')::int AS names FROM marketplace_catalogue_publications GROUP BY 1")).rows;

    await h.engine.syncCategories({ clientId: TENANT });
    expect(await runLatest()).toEqual({ kind: "done", renamed: 1 });

    expect(await kept()).toEqual([{ id: "cat-1", items: 500, names: 500 }]);
    // The date it goes by: the first ask's, and no later ask moves it.
    h.setNow(new Date(NOW.getTime() + 60_000));
    await h.engine.syncCategories({ clientId: TENANT });
    expect((await pg.query("SELECT created_at, requested_at FROM marketplace_catalogue_category_syncs")).rows).toEqual([{ created_at: NOW, requested_at: new Date(NOW.getTime() + 60_000) }]);
  });

  // PGlite serves one connection, so this shows the claim's SQL and its millisecond stamps, not two backends racing on a row lock.
  it("lets one of two runs have the ask, and frees it when that one ends", async () => {
    const { pg, h, ifood, runLatest } = await mounted();
    await h.engine.syncCategories({ clientId: TENANT });

    const ended = await Promise.allSettled([runLatest({ attempt: 1, maxAttempts: 3 }), runLatest({ attempt: 1, maxAttempts: 3 })]);

    expect(ended.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(ifood.patches()).toHaveLength(1);
    expect((await pg.query("SELECT state, claimed_at FROM marketplace_catalogue_category_syncs")).rows).toEqual([{ state: "SENT", claimed_at: null }]);
  });

  it("replays its migration as a no-op, and refuses a state, a code and a provider it does not know", async () => {
    const { pg, h } = await mounted();
    await h.engine.syncCategories({ clientId: TENANT });

    await pg.exec(sqlOf(SYNCS));

    expect((await pg.query("SELECT state FROM marketplace_catalogue_category_syncs")).rows).toEqual([{ state: "SENDING" }]);
    for (const change of ["state = 'LOST'", "failure_code = 'NO_IDEA'", "provider = 'ifood'"]) {
      await expect(pg.query(`UPDATE marketplace_catalogue_category_syncs SET ${change}`)).rejects.toThrow(/violates check constraint/);
    }
  });
});
