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

async function mounted(answer?: Parameters<typeof fakeIfood>[1], host = [{ id: "hc-1", name: "Lanches" }], order?: string[]) {
  const pg = new PGlite();
  for (const dir of readdirSync(MIGRATIONS).sort()) await pg.exec(sqlOf(dir));
  const ifood = fakeIfood({ "merchant-IFOOD": [{ id: "cat-1", name: "Burgers" }, { id: "cat-2", name: "Drinks" }] }, answer);
  const store = pgliteDb(pg);
  const h = createHarness({ http: ifood.http, store, categories: { list: async () => host, ...(order && { order: async () => order }) } });
  await h.connect("IFOOD");
  await pg.query(
    `INSERT INTO marketplace_catalogue_categories (id, client_id, provider, host_category_id, name, external_id, updated_at)
     VALUES ('row-1', $1, 'IFOOD', 'hc-1', 'Burgers', 'cat-1', $2)`,
    [TENANT, NOW],
  );
  const runLatest = (attempt = { attempt: 3, maxAttempts: 3 }) =>
    h.engine.runCategorySync(h.enqueued.filter((job) => job.name === "marketplace.categories").at(-1)?.payload as unknown as CategorySyncJobPayload, attempt);
  return { pg, h, store, ifood, runLatest };
}

describe("the category sync on real Postgres", () => {
  it("renames in place and stamps the ask", async () => {
    const { pg, h, ifood, runLatest } = await mounted();

    await h.engine.syncCategories({ clientId: TENANT });
    expect(await runLatest()).toEqual({ kind: "done", renamed: 1 });

    expect(ifood.posts()).toEqual([]);
    expect(ifood.merchants["merchant-IFOOD"]).toEqual([{ id: "cat-1", name: "Lanches" }, { id: "cat-2", name: "Drinks" }]);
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

  const freed = async (pg: PGlite) => (await pg.query<{ freed_names: unknown }>("SELECT freed_names FROM marketplace_catalogue_category_syncs")).rows[0]!.freed_names;
  const BURGERS = { name: "Burgers", externalId: "cat-1" };

  it("has the name a rename frees on record before the rename leaves, and a later ask keeps it", async () => {
    const seen: unknown[] = [];
    const refs: { pg?: PGlite } = {};
    const { pg, h, runLatest } = await mounted(async ({ method }) => {
      if (method === "PATCH") seen.push(await freed(refs.pg!));
      return null;
    });
    refs.pg = pg;
    await h.engine.syncCategories({ clientId: TENANT });
    expect(await freed(pg)).toEqual([]);

    expect(await runLatest()).toEqual({ kind: "done", renamed: 1 });
    expect(seen).toEqual([[BURGERS]]);

    h.setNow(new Date(NOW.getTime() + 60_000));
    await h.engine.syncCategories({ clientId: TENANT });
    expect(await freed(pg)).toEqual([BURGERS]);
  });

  it("loses no freed name when a second run takes the ask over between the first one's read and its write", async () => {
    const { pg, h, store, ifood, runLatest } = await mounted(undefined, [{ id: "hc-1", name: "Lanches" }, { id: "hc-2", name: "Bebidas" }]);
    await pg.query(
      `INSERT INTO marketplace_catalogue_categories (id, client_id, provider, host_category_id, name, external_id, updated_at)
       VALUES ('row-2', $1, 'IFOOD', 'hc-2', 'Drinks', 'cat-2', $2)`,
      [TENANT, NOW],
    );
    await h.engine.syncCategories({ clientId: TENANT });
    const syncs = store.db.marketplaceCatalogueCategorySync!;
    const read = syncs.findFirst.bind(syncs);
    const second: { ended?: unknown } = {};
    vi.spyOn(syncs, "findFirst").mockImplementation(async (args: unknown) => {
      const row = await read(args);
      if ("ended" in second || !(args as { select?: { freedNames?: boolean } }).select?.freedNames) return row;
      second.ended = null;
      // The first run stops here for longer than its hold lasts.
      h.setNow(new Date(NOW.getTime() + 4 * 60_000));
      second.ended = await runLatest();
      return row;
    });

    const [first] = await Promise.allSettled([runLatest({ attempt: 1, maxAttempts: 3 })]);

    expect(second.ended).toEqual({ kind: "done", renamed: 2 });
    expect(first).toEqual({ status: "fulfilled", value: { kind: "skipped", reason: "already SENT" } });
    expect(await freed(pg)).toEqual([BURGERS, { name: "Drinks", externalId: "cat-2" }]);
    expect(ifood.patches()).toHaveLength(2);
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

  it("sends the menu's order under the same claim: one of two runs at once", async () => {
    const host = [{ id: "hc-1", name: "Burgers" }, { id: "hc-2", name: "Drinks" }];
    const { pg, h, ifood, runLatest } = await mounted(undefined, host, ["hc-2", "hc-1"]);
    await pg.query(
      `INSERT INTO marketplace_catalogue_categories (id, client_id, provider, host_category_id, name, external_id, updated_at)
       VALUES ('row-2', $1, 'IFOOD', 'hc-2', 'Drinks', 'cat-2', $2)`,
      [TENANT, NOW],
    );
    await h.engine.syncCategories({ clientId: TENANT });

    const ended = await Promise.allSettled([runLatest({ attempt: 1, maxAttempts: 3 }), runLatest({ attempt: 1, maxAttempts: 3 })]);

    expect(ended.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(ifood.merchants["merchant-IFOOD"]!.map(({ id, index }) => [id, index])).toEqual([["cat-1", 2], ["cat-2", 1]]);
    expect(ifood.patches()).toHaveLength(2);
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
