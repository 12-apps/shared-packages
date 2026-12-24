import { readdirSync, readFileSync } from "node:fs";

import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it, vi } from "vitest";

import type { CatalogueJobPayload } from "../core/catalogue-job";
import { TENANT, createHarness, scriptedHttp } from "./harness";
import { pgliteDb } from "./pglite-db";

/**
 * The migration, applied to REAL Postgres (PGlite), in the three situations
 * it claims to handle:
 *
 *  1. a FRESH host — nothing exists, so it builds everything;
 *  2. a REPLAY — the whole folder re-applied is a no-op;
 *  3. the PREDECESSOR's host — the tables the private package created, with
 *     its foreign keys and its closed provider lists, and without the outbound
 *     columns: it must gain the columns, lose the closed lists, and keep the
 *     host's foreign keys.
 */

/* eslint-disable test-flakiness/no-unmocked-fs, test-flakiness/no-database-operations, test-flakiness/no-test-isolation, test-flakiness/no-long-text-match --
   The committed SQL and a real database ARE the subject, for the whole file:
   a mocked read would assert against a fixture rather than the bytes a host's
   `migrate deploy` runs. Each case boots its own in-memory PGlite inside the
   case, so nothing is shared between cases. */

vi.setConfig({ testTimeout: 60_000 });

const MIGRATIONS = new URL("../../prisma/migrations/", import.meta.url);

function migrationSql(): string[] {
  return readdirSync(MIGRATIONS)
    .sort()
    .map((dir) => readFileSync(new URL(`${dir}/migration.sql`, MIGRATIONS), "utf8"));
}

/** The migrations before `name`, and `name`'s own SQL: a host whose last release stopped just before it. */
function migrationsUpTo(name: string): { before: string[]; target: string } {
  const dirs = readdirSync(MIGRATIONS).sort();
  const index = dirs.indexOf(name);
  if (index < 0) throw new Error(`no migration ${name}`);
  const sql = migrationSql();
  return { before: sql.slice(0, index), target: sql[index] as string };
}

async function applyAll(db: PGlite): Promise<void> {
  for (const sql of migrationSql()) await db.exec(sql);
}

async function columns(db: PGlite, table: string): Promise<string[]> {
  const result = await db.query<{ column_name: string }>(
    "SELECT column_name FROM information_schema.columns WHERE table_name = $1 ORDER BY column_name",
    [table],
  );
  return result.rows.map((row) => row.column_name);
}

async function constraints(db: PGlite, table: string): Promise<string[]> {
  const result = await db.query<{ conname: string }>(
    "SELECT conname FROM pg_constraint WHERE conrelid = $1::regclass ORDER BY conname",
    [table],
  );
  return result.rows.map((row) => row.conname);
}

const insertAcceptance = (provider: string, status = "AWAITING", acknowledged = "NULL") =>
  `INSERT INTO marketplace_acceptances (id, client_id, order_id, provider, external_order_id, status, acknowledged_at, updated_at)
   VALUES ('a-${provider}-${status}', 't', 'o-${provider}-${status}', '${provider}', 'x-${provider}-${status}', '${status}', ${acknowledged}, now())`;

/** The predecessor's own shape: host foreign keys, closed provider lists, no outbound columns. */
const PREDECESSOR = `
CREATE TABLE clients ("id" TEXT PRIMARY KEY);
CREATE TABLE orders ("id" TEXT PRIMARY KEY);
INSERT INTO clients VALUES ('t');
INSERT INTO orders VALUES ('o-IFOOD-AWAITING');
CREATE TABLE "marketplace_acceptances" (
  "id" TEXT NOT NULL PRIMARY KEY, "client_id" TEXT NOT NULL, "order_id" TEXT NOT NULL,
  "provider" TEXT NOT NULL, "external_order_id" TEXT NOT NULL, "external_display_id" TEXT,
  "status" TEXT NOT NULL DEFAULT 'AWAITING', "acknowledge_by" TIMESTAMP(3), "acknowledged_at" TIMESTAMP(3),
  "external_due_at" TIMESTAMP(3), "commission_cents" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL
);
ALTER TABLE "marketplace_acceptances" ADD CONSTRAINT "marketplace_acceptances_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE;
ALTER TABLE "marketplace_acceptances" ADD CONSTRAINT "marketplace_acceptances_provider_valid"
  CHECK ("provider" IN ('IFOOD', 'RAPPI'));
`;

describe("the engine's migration", () => {
  it("builds every table on a fresh database, with the outbound columns", async () => {
    const db = new PGlite();
    await applyAll(db);

    expect(await columns(db, "marketplace_acceptances")).toEqual(
      expect.arrayContaining([
        "confirmed_at",
        "confirm_failed_at",
        "cancellation_status",
        "cancellation_reason_code",
        "delivered_by",
      ]),
    );
    for (const table of ["marketplace_integrations", "marketplace_menu_links", "marketplace_inbox_events"]) {
      expect((await columns(db, table)).length).toBeGreaterThan(0);
    }
    await db.close();
  });

  it("is a no-op when replayed", async () => {
    const db = new PGlite();
    await applyAll(db);
    const before = await constraints(db, "marketplace_acceptances");

    await expect(applyAll(db)).resolves.toBeUndefined();

    expect(await constraints(db, "marketplace_acceptances")).toEqual(before);
    await db.close();
  });

  it("checks the provider's SHAPE, not a closed list: a new adapter's id is a row, a malformed one is not", async () => {
    const db = new PGlite();
    await applyAll(db);

    await expect(db.exec(insertAcceptance("NINETY_NINE_FOOD"))).resolves.toBeDefined();
    await expect(db.exec(insertAcceptance("ifood"))).rejects.toThrow(/provider_shape/);
    await db.close();
  });

  it("holds the cancellation request to its four states", async () => {
    const db = new PGlite();
    await applyAll(db);
    await db.exec(insertAcceptance("IFOOD"));

    await expect(
      db.exec("UPDATE marketplace_acceptances SET cancellation_status = 'REQUESTED'"),
    ).resolves.toBeDefined();
    await expect(db.exec("UPDATE marketplace_acceptances SET cancellation_status = 'MAYBE'")).rejects.toThrow(
      /cancellation_status_check/,
    );
    await db.close();
  });

  it("[O8] adds follow_status ON to every existing connection, and the status table with its guards (FUT-4653)", async () => {
    const db = new PGlite();
    await db.exec(PREDECESSOR);
    // A connection the previous release wrote, before the column exists.
    const { before: migrations, target: last } = migrationsUpTo("20261126120000_marketplace_status_updates");
    for (const sql of migrations) await db.exec(sql);
    await db.exec(
      `INSERT INTO marketplace_integrations (id, client_id, provider, credentials, updated_at) VALUES ('i1', 't', 'IFOOD', '', now())`,
    );
    await db.exec(last);

    const flags = await db.query<{ follow_status: boolean }>("SELECT follow_status FROM marketplace_integrations");
    expect(flags.rows).toEqual([{ follow_status: true }]);
    expect(await columns(db, "marketplace_status_updates")).toEqual(
      ["claim_key", "client_id", "created_at", "id", "order_id", "provider", "source", "state", "step", "updated_at"],
    );
    const row = (step: string, source = "STORE", state = "SENT") =>
      `INSERT INTO marketplace_status_updates (id, client_id, order_id, provider, step, source, state, claim_key, updated_at)
       VALUES ('s-${step}-${source}', 't', 'o1', 'IFOOD', '${step}', '${source}', '${state}', 'k', now())`;
    await expect(db.exec(row("READY"))).resolves.toBeDefined();
    await expect(db.exec(row("READY", "MARKETPLACE", "NOTED"))).rejects.toThrow(/order_id_step_key/);
    await expect(db.exec(row("CONCLUDED", "MARKETPLACE", "NOTED"))).resolves.toBeDefined();
    await expect(db.exec(row("PACKED"))).rejects.toThrow(/step_check/);
    await expect(db.exec(row("DISPATCHED", "SOMEONE"))).rejects.toThrow(/source_check/);
    await expect(db.exec(row("DISPATCHED", "STORE", "LOST"))).rejects.toThrow(/state_check/);
    await db.close();
  });

  it("adds auth_mode CREDENTIALS to every existing connection, and the link table with its guards (FUT-5613)", async () => {
    const db = new PGlite();
    await db.exec(PREDECESSOR);
    const { before, target } = migrationsUpTo("20261127090000_marketplace_app_link");
    for (const sql of before) await db.exec(sql);
    await db.exec(
      `INSERT INTO marketplace_integrations (id, client_id, provider, credentials, updated_at) VALUES ('i1', 't', 'IFOOD', '', now())`,
    );
    await db.exec(target);

    const modes = await db.query<{ auth_mode: string }>("SELECT auth_mode FROM marketplace_integrations");
    expect(modes.rows).toEqual([{ auth_mode: "CREDENTIALS" }]);
    await expect(db.exec("UPDATE marketplace_integrations SET auth_mode = 'LINKED'")).resolves.toBeDefined();
    await expect(db.exec("UPDATE marketplace_integrations SET auth_mode = 'OTHER'")).rejects.toThrow(/auth_mode_check/);
    expect(await columns(db, "marketplace_link_attempts")).toEqual([
      "client_id",
      "created_at",
      "environment",
      "expires_at",
      "id",
      "provider",
      "updated_at",
      "user_code",
      "verification_url",
      "verification_url_complete",
      "verifier",
    ]);
    const attempt = (id: string, provider = "IFOOD", environment = "PRODUCTION") =>
      `INSERT INTO marketplace_link_attempts (id, client_id, provider, environment, verifier, user_code, verification_url, verification_url_complete, expires_at, updated_at)
       VALUES ('${id}', 't', '${provider}', '${environment}', 'sealed', 'ABCD-EFGH', 'https://p/', 'https://p/?c=1', now(), now())`;
    await expect(db.exec(attempt("l1"))).resolves.toBeDefined();
    await expect(db.exec(attempt("l2"))).rejects.toThrow(/client_id_provider_key/);
    await expect(db.exec(attempt("l3", "ifood"))).rejects.toThrow(/provider_shape/);
    await expect(db.exec(attempt("l4", "RAPPI", "STAGING"))).rejects.toThrow(/environment_check/);
    await db.close();
  });

  it("holds a merchant to one LIVE connection per marketplace: archived rows and rows with no merchant are outside it (FUT-5613)", async () => {
    const db = new PGlite();
    await applyAll(db);
    const connection = (id: string, client: string, merchant: string | null, archived = false) =>
      `INSERT INTO marketplace_integrations (id, client_id, provider, credentials, external_merchant_id, archived_at, updated_at)
       VALUES ('${id}', '${client}', 'IFOOD', '', ${merchant === null ? "NULL" : `'${merchant}'`}, ${archived ? "now()" : "NULL"}, now())`;
    await expect(db.exec(connection("a", "t-a", "m-1"))).resolves.toBeDefined();
    await expect(db.exec(connection("b", "t-b", "m-1"))).rejects.toThrow(/live_merchant_key/);
    await expect(db.exec(connection("c", "t-c", "m-1", true))).resolves.toBeDefined();
    await expect(db.exec(connection("d", "t-d", null))).resolves.toBeDefined();
    await expect(db.exec(connection("e", "t-e", null))).resolves.toBeDefined();
    await expect(db.exec("UPDATE marketplace_integrations SET archived_at = NULL WHERE id = 'c'")).rejects.toThrow(/live_merchant_key/);
    await db.close();
  });

  it("completes on a host whose live connections already share a merchant: no index, no row rewritten (FUT-5613)", async () => {
    const db = new PGlite();
    await db.exec(PREDECESSOR);
    const { before, target } = migrationsUpTo("20261127090000_marketplace_app_link");
    for (const sql of before) await db.exec(sql);
    for (const [id, client] of [["i1", "t-1"], ["i2", "t-2"]]) {
      await db.exec(
        `INSERT INTO marketplace_integrations (id, client_id, provider, credentials, external_merchant_id, updated_at) VALUES ('${id}', '${client}', 'IFOOD', '', 'm-1', now())`,
      );
    }

    await expect(db.exec(target)).resolves.toBeDefined();

    const index = await db.query("SELECT 1 FROM pg_indexes WHERE indexname = 'marketplace_integrations_live_merchant_key'");
    expect(index.rows).toEqual([]);
    const rows = await db.query<{ id: string; external_merchant_id: string; archived_at: Date | null }>(
      "SELECT id, external_merchant_id, archived_at FROM marketplace_integrations ORDER BY id",
    );
    expect(rows.rows).toEqual([
      { id: "i1", external_merchant_id: "m-1", archived_at: null },
      { id: "i2", external_merchant_id: "m-1", archived_at: null },
    ]);
    await db.close();
  });

  it("runs the status claim on real Postgres: the second claim of a step loses, the stamp is predicated", async () => {
    const db = new PGlite();
    await applyAll(db);
    const { db: store } = pgliteDb(db);
    const table = store.marketplaceStatusUpdate!;
    const data = { clientId: "t", orderId: "o1", provider: "IFOOD", step: "DISPATCHED", source: "STORE", state: "SENDING", claimKey: "k1" };

    await table.create({ data });
    await expect(table.create({ data })).rejects.toMatchObject({ code: "P2002" });
    expect(await table.updateMany({ where: { orderId: "o1", step: "DISPATCHED", state: "SENDING", claimKey: "k1" }, data: { state: "SENT" } })).toEqual({ count: 1 });
    expect(await table.updateMany({ where: { orderId: "o1", step: "DISPATCHED", state: "SENDING" }, data: { state: "FAILED" } })).toEqual({ count: 0 });
    expect(await table.findMany({ where: { orderId: "o1", step: { in: ["DISPATCHED", "CONCLUDED"] } } })).toEqual([
      expect.objectContaining({ step: "DISPATCHED", state: "SENT" }),
    ]);
    await db.close();
  });

  it("keeps a dispute on real Postgres (FUT-6099): one row per dispute, the claim predicated, the board's read", async () => {
    const db = new PGlite();
    await applyAll(db);
    await applyAll(db);
    const { db: store } = pgliteDb(db);
    const table = store.marketplaceDispute!;
    const data = {
      clientId: "t",
      orderId: "o1",
      provider: "IFOOD",
      externalOrderId: "ext-1",
      disputeId: "d1",
      action: "CANCELLATION",
      openedAt: new Date("2026-12-03T12:00:00.000Z"),
      alternatives: [{ id: "a1", type: "REFUND", maxAmountCents: 1490, allowedMinutes: [] }],
    };

    await table.create({ data });
    await expect(table.create({ data })).rejects.toMatchObject({ code: "P2002" });
    await expect(table.create({ data: { ...data, disputeId: "d2", status: "LOST" } })).rejects.toThrow(/status_check/u);
    const claim = { where: { clientId: "t", disputeId: "d1", status: "OPEN" }, data: { status: "SENDING", answer: "ACCEPT" } };
    expect(await table.updateMany(claim)).toEqual({ count: 1 });
    expect(await table.updateMany(claim)).toEqual({ count: 0 });
    const live = await table.findMany({
      where: { clientId: "t", OR: [{ status: { in: ["OPEN", "SENDING", "ANSWERED"] } }, { settledAt: { gte: new Date(0) } }] },
    });
    expect(live).toEqual([expect.objectContaining({ disputeId: "d1", status: "SENDING", alternatives: data.alternatives })]);
    await db.close();
  });

  it("adopts the predecessor's table: adds the columns, drops the closed list, keeps the host's foreign key", async () => {
    const db = new PGlite();
    await db.exec(PREDECESSOR);

    await applyAll(db);

    expect(await columns(db, "marketplace_acceptances")).toEqual(
      expect.arrayContaining(["confirmed_at", "cancellation_status", "cancellation_reason_code", "delivered_by"]),
    );
    const names = await constraints(db, "marketplace_acceptances");
    expect(names).toContain("marketplace_acceptances_order_id_fkey");
    expect(names).toContain("marketplace_acceptances_provider_shape");
    expect(names).not.toContain("marketplace_acceptances_provider_valid");
    await db.close();
  });

});

/**
 * [R2-1] Adoption must not turn the predecessor's ACCEPTED orders into confirms
 * the engine owes: on main nothing confirmed through an API, so the outbound
 * sweep's first pass would otherwise send a day of finished orders' confirms.
 * The harness clock is 2026-11-11T12:00Z; the rows are 1 h and 3 h older.
 */
describe("adopting the predecessor's accepted orders", () => {
  const ACCEPTED_ROWS = `
    INSERT INTO orders VALUES ('o-1h'), ('o-3h'), ('o-wait');
    INSERT INTO marketplace_acceptances (id, client_id, order_id, provider, external_order_id, status, acknowledge_by, acknowledged_at, updated_at) VALUES
      ('a1', 't', 'o-1h', 'IFOOD', 'x1', 'ACCEPTED', NULL, '2026-11-11T11:00:00Z', now()),
      ('a2', 't', 'o-3h', 'IFOOD', 'x2', 'ACCEPTED', NULL, '2026-11-11T09:00:00Z', now()),
      ('a3', 't', 'o-wait', 'IFOOD', 'x3', 'AWAITING', '2026-11-11T12:05:00Z', NULL, now());`;

  async function confirmedAt(db: PGlite): Promise<Record<string, unknown>> {
    const rows = (await db.query<{ order_id: string; confirmed_at: Date | null }>(
      "SELECT order_id, confirmed_at FROM marketplace_acceptances ORDER BY order_id",
    )).rows;
    return Object.fromEntries(rows.map((row) => [row.order_id, row.confirmed_at?.toISOString() ?? null]));
  }

  async function sweepQueues(db: PGlite): Promise<string[]> {
    const h = createHarness({ store: pgliteDb(db) });
    await h.engine.sweepOutbound();
    return h.enqueued.map((job) => `${job.payload.action}:${job.payload.orderId}`);
  }

  it("stamps them confirmed at their acceptance, so the first sweep queues no confirm", async () => {
    const db = new PGlite();
    await db.exec(PREDECESSOR + ACCEPTED_ROWS);

    await applyAll(db);

    expect(await confirmedAt(db)).toEqual({
      "o-1h": "2026-11-11T11:00:00.000Z",
      "o-3h": "2026-11-11T09:00:00.000Z",
      "o-wait": null,
    });
    expect(await sweepQueues(db)).toEqual([]);
    await db.close();
  });

  it("stamps them too on a host that already ran the unmerged outbound migration (the columns exist, NULL)", async () => {
    const db = new PGlite();
    await db.exec(
      PREDECESSOR +
        `ALTER TABLE "marketplace_acceptances" ADD COLUMN "confirmed_at" TIMESTAMP(3);
         ALTER TABLE "marketplace_acceptances" ADD COLUMN "confirm_failed_at" TIMESTAMP(3);
         ALTER TABLE "marketplace_acceptances" ADD COLUMN "cancellation_status" TEXT;
         ALTER TABLE "marketplace_acceptances" ADD COLUMN "cancellation_reason_code" TEXT;` +
        ACCEPTED_ROWS,
    );

    await applyAll(db);

    expect((await confirmedAt(db))["o-1h"]).toBe("2026-11-11T11:00:00.000Z");
    expect(await sweepQueues(db)).toEqual([]);
    await db.close();
  });

  it("changes nothing on a replay: a confirm the engine genuinely owes stays owed and is swept", async () => {
    const db = new PGlite();
    await applyAll(db);
    // An order the ENGINE accepted, whose confirm has not gone out yet.
    await db.exec(`
      INSERT INTO marketplace_acceptances (id, client_id, order_id, provider, external_order_id, status, acknowledged_at, line_skus, updated_at)
      VALUES ('e1', 't', 'o-engine', 'IFOOD', 'x9', 'ACCEPTED', '2026-11-11T11:00:00Z', '["S"]', now())`);
    const before = await db.query("SELECT * FROM marketplace_acceptances ORDER BY id");

    await applyAll(db);

    const after = await db.query("SELECT * FROM marketplace_acceptances ORDER BY id");
    expect(after.rows).toEqual(before.rows);
    expect((await confirmedAt(db))["o-engine"]).toBeNull();
    expect(await sweepQueues(db)).toEqual(["confirm:o-engine"]);
    await db.close();
  });

  it("leaves a fresh host's table alone: nothing to stamp", async () => {
    const db = new PGlite();
    await applyAll(db);
    expect(await confirmedAt(db)).toEqual({});
    await db.close();
  });
});


/**
 * FUT-4768: the catalogue publication table, on real Postgres — its states and
 * prices CHECKed, and the engine's publish → job → withdraw meeting them.
 */
describe("the catalogue migration", () => {
  const insertPublication = (status: string, price = "NULL") =>
    `INSERT INTO marketplace_catalogue_publications (id, client_id, provider, product_id, status, price_cents, requested_at, updated_at)
     VALUES ('c-${status}-${price}', 't', 'IFOOD', 'p-${status}-${price}', '${status}', ${price}, now(), now())`;

  it("builds the table with its five states, and refuses any other state or a price of zero", async () => {
    const db = new PGlite();
    await applyAll(db);

    await expect(db.exec(insertPublication("PUBLISHING"))).resolves.toBeDefined();
    await expect(db.exec(insertPublication("LIVE"))).rejects.toThrow(/status_check/);
    await expect(db.exec(insertPublication("PUBLISHED", "0"))).rejects.toThrow(/price_check/);
    expect(await constraints(db, "marketplace_catalogue_publications")).toContain(
      "marketplace_catalogue_publications_provider_shape",
    );
    await db.close();
  });

  it("carries the engine's publish, job and withdraw through its CHECKs", async () => {
    const db = new PGlite();
    await applyAll(db);
    const h = createHarness({
      store: pgliteDb(db),
      http: scriptedHttp((request) =>
        request.url.endsWith("/oauth/token")
          ? { status: 200, body: JSON.stringify({ accessToken: "tok" }) }
          : request.url.endsWith("/catalogs")
            ? { status: 200, body: JSON.stringify([{ catalogId: "cg-default", context: ["DEFAULT"] }]) }
            : request.url.endsWith("/categories/cat-1/items")
              ? { status: 200, body: JSON.stringify({ items: [{ id: "it-1", name: "Burger", externalCode: "p-1", status: "UNAVAILABLE" }] }) }
              : { status: 200, body: JSON.stringify([{ id: "cat-1", name: "Burgers" }]) },
      ),
      catalogue: {
        items: async (_clientId, ids) =>
          new Map(ids.map((id) => [id, { name: "Burger", description: null, imageUrl: null, categoryName: "Burgers", priceCents: 2500 }])),
        image: async () => null,
      },
    });
    await h.connect("IFOOD");

    const asked = await h.engine.publish({ clientId: TENANT, provider: "IFOOD", productId: "p-1", priceCents: 2900 });
    if (asked.kind !== "queued") throw new Error(`publish answered ${asked.kind}`);
    const job = h.enqueued.at(-1)?.payload as unknown as CatalogueJobPayload;
    await h.engine.runCatalogue(job, { attempt: 1, maxAttempts: 3 });
    await h.engine.withdraw({ clientId: TENANT, provider: "IFOOD", productId: "p-1" });
    await h.engine.runCatalogue(h.enqueued.at(-1)?.payload as unknown as CatalogueJobPayload, { attempt: 1, maxAttempts: 3 });

    const rows = (await db.query<{ status: string; sent_price_cents: number }>(
      "SELECT status, sent_price_cents FROM marketplace_catalogue_publications",
    )).rows;
    expect(rows).toEqual([{ status: "WITHDRAWN", sent_price_cents: 2900 }]);
    await db.close();
  });

  it("keeps what each option of the item went out as, in `sent_options` (FUT-7395)", async () => {
    const db = new PGlite();
    await applyAll(db);
    const h = createHarness({
      store: pgliteDb(db),
      http: scriptedHttp((request) =>
        request.url.endsWith("/oauth/token")
          ? { status: 200, body: JSON.stringify({ accessToken: "tok" }) }
          : request.url.endsWith("/catalogs")
            ? { status: 200, body: JSON.stringify([{ catalogId: "cg-default", context: ["DEFAULT"] }]) }
            : { status: 200, body: JSON.stringify([{ id: "cat-1", name: "Burgers" }]) },
      ),
      catalogue: {
        items: async (_clientId, ids) =>
          new Map(
            ids.map((id) => [
              id,
              {
                name: "Burger",
                description: null,
                imageUrl: null,
                categoryName: "Burgers",
                priceCents: 2500,
                optionGroups: [
                  { ref: "extras", name: "Adicionais", min: 0, max: 1, options: [{ ref: "bacon", name: "Bacon", priceCents: 400, available: false, imageUrl: null }] },
                ],
              },
            ]),
          ),
        image: async () => null,
      },
    });
    await h.connect("IFOOD");

    await h.engine.publish({ clientId: TENANT, provider: "IFOOD", productId: "p-1" });
    await h.engine.runCatalogue(h.enqueued.at(-1)?.payload as unknown as CatalogueJobPayload, { attempt: 1, maxAttempts: 3 });

    const rows = (await db.query<{ status: string; sent_options: unknown }>("SELECT status, sent_options FROM marketplace_catalogue_publications")).rows;
    expect(rows).toEqual([
      { status: "PUBLISHED", sent_options: { bacon: { imageRef: null, imageSourceUrl: null, priceCents: 400, available: false } } },
    ]);
    await db.close();
  });

  it("keeps what the item went out as in `sent_item`, and sends a later option price and pause as PATCHes (FUT-7396)", async () => {
    const db = new PGlite();
    await applyAll(db);
    const http = scriptedHttp((request) =>
      request.url.endsWith("/oauth/token")
        ? { status: 200, body: JSON.stringify({ accessToken: "tok" }) }
        : request.url.endsWith("/catalogs")
          ? { status: 200, body: JSON.stringify([{ catalogId: "cg-default", context: ["DEFAULT"] }]) }
          : { status: 200, body: JSON.stringify([{ id: "cat-1", name: "Burgers" }]) },
    );
    const bacon = { ref: "bacon", name: "Bacon", priceCents: 400, available: true, imageUrl: null };
    const item = { name: "Burger", description: null, imageUrl: null, categoryName: "Burgers", priceCents: 2500 };
    const h = createHarness({
      store: pgliteDb(db),
      http,
      catalogue: {
        items: async (_clientId, ids) =>
          new Map(ids.map((id) => [id, { ...item, optionGroups: [{ ref: "extras", name: "Adicionais", min: 0, max: 1, options: [{ ...bacon }] }] }])),
        image: async () => null,
      },
    });
    await h.connect("IFOOD");
    await h.engine.publish({ clientId: TENANT, provider: "IFOOD", productId: "p-1" });
    await h.engine.runCatalogue(h.enqueued.at(-1)?.payload as unknown as CatalogueJobPayload, { attempt: 1, maxAttempts: 3 });
    const kept = (await db.query<{ sent_item: unknown }>("SELECT sent_item FROM marketplace_catalogue_publications")).rows;
    expect(kept).toEqual([
      {
        sent_item: {
          name: "Burger",
          description: null,
          categoryName: "Burgers",
          imageUrl: null,
          groups: [{ ref: "extras", name: "Adicionais", min: 0, max: 1, options: [{ ref: "bacon", name: "Bacon", imageUrl: null }] }],
          // The iFood category id the item went into (FUT-7680).
          categoryId: "cat-1",
        },
      },
    ]);

    bacon.priceCents = 500;
    bacon.available = false;
    const pending = await h.engine.catalogueChanges({ clientId: TENANT, productIds: ["p-1"] });
    expect(pending.map((entry) => [entry.status, entry.changes.map((change) => change.kind)])).toEqual([["PUBLISHED", ["optionPrice", "optionAvailable"]]]);
    const queued = await h.engine.publish({ clientId: TENANT, provider: "IFOOD", productId: "p-1" });
    expect(queued.kind).toBe("queued");
    const before = http.requests.length;
    await h.engine.runCatalogue(h.enqueued.at(-1)?.payload as unknown as CatalogueJobPayload, { attempt: 1, maxAttempts: 3 });

    const sent = http.requests.slice(before).filter((request) => !request.url.endsWith("/oauth/token"));
    expect(sent.map((request) => `${request.method} ${request.url.split("/").slice(-2).join("/")}`)).toEqual([
      // FUT-7680: a PATCH-only publish first checks its category is still on
      // iFood (iFood answers 200 to a PATCH for an item it no longer has).
      "GET merchant-IFOOD/catalogs",
      "GET cg-default/categories",
      "PATCH options/price",
      "PATCH options/status",
    ]);
    const rows = (await db.query<{ status: string; sent_options: unknown }>("SELECT status, sent_options FROM marketplace_catalogue_publications")).rows;
    expect(rows).toEqual([
      { status: "PUBLISHED", sent_options: { bacon: { imageRef: null, imageSourceUrl: null, priceCents: 500, available: false } } },
    ]);
    expect(await h.engine.catalogueChanges({ clientId: TENANT, productIds: ["p-1"] })).toEqual([{ provider: "IFOOD", productId: "p-1", status: "PUBLISHED", changes: [] }]);
    await db.close();
  });
});

describe("the category mapping's key (FUT-7680)", () => {
  const insertCategory = (id: string, hostCategoryId: string | null, name: string) =>
    `INSERT INTO marketplace_catalogue_categories (id, client_id, provider, name, host_category_id, updated_at)
     VALUES ('${id}', 't', 'IFOOD', '${name}', ${hostCategoryId === null ? "NULL" : `'${hostCategoryId}'`}, now())`;

  it("keys a row by its host category: two categories of one name have a row each, one category has one", async () => {
    const db = new PGlite();
    await applyAll(db);

    await db.exec(insertCategory("a", "hc-1", "Burgers"));
    await expect(db.exec(insertCategory("b", "hc-2", "Burgers"))).resolves.toBeDefined();
    await expect(db.exec(insertCategory("c", "hc-1", "Lanches"))).rejects.toThrow(/host_category_key/);
    await db.close();
  });

  it("keys a row with no host category by name, apart from the keyed rows", async () => {
    const db = new PGlite();
    await applyAll(db);

    await db.exec(insertCategory("a", "hc-1", "Outros"));
    await expect(db.exec(insertCategory("b", null, "Outros"))).resolves.toBeDefined();
    await expect(db.exec(insertCategory("c", null, "Outros"))).rejects.toThrow(/unkeyed_name_key/);
    await db.close();
  });

  it("keeps a host's existing name-keyed rows, now unkeyed, through the upgrade", async () => {
    const { before, target } = migrationsUpTo("20261221120000_marketplace_catalogue_category_host_id");
    const db = new PGlite();
    for (const sql of before) await db.exec(sql);
    await db.exec(`INSERT INTO marketplace_catalogue_categories (id, client_id, provider, name, external_id, updated_at)
                   VALUES ('old', 't', 'IFOOD', 'Burgers', 'cat-1', now())`);

    await db.exec(target);
    await db.exec(target);

    const rows = await db.query("SELECT name, external_id, host_category_id FROM marketplace_catalogue_categories");
    expect(rows.rows).toEqual([{ name: "Burgers", external_id: "cat-1", host_category_id: null }]);
    await db.close();
  });
});

/**
 * Every index the partial declares exists in the migrations under the name
 * Prisma gives it, and that name fits Postgres's 63 characters. Prisma names
 * an unmapped `@@unique` `<table>_<columns>_key` and an `@@index`
 * `<table>_<columns>_idx`; past 63 characters Postgres truncates what the
 * migration creates and Prisma expects another name, which is drift.
 */
describe("the partial's index names", () => {
  const PARTIAL = new URL("../../prisma/marketplace.prisma", import.meta.url);

  function expectedIndexNames(): string[] {
    const names: string[] = [];
    for (const block of readFileSync(PARTIAL, "utf8").split(/\nmodel /u).slice(1)) {
      const table = /@@map\("([^"]+)"\)/u.exec(block)?.[1];
      if (!table) continue;
      const columnOf = (field: string): string =>
        new RegExp(`\\n\\s+${field}\\s[^\\n]*@map\\("([^"]+)"\\)`, "u").exec(block)?.[1] ?? field;
      for (const match of block.matchAll(/@@(unique|index)\(\[([^\]]+)\](?:,\s*map:\s*"([^"]+)")?\)/gu)) {
        const [, kind, fields = "", map] = match;
        const columns = fields.split(",").map((field) => columnOf(field.trim()));
        names.push(map ?? `${table}_${columns.join("_")}_${kind === "unique" ? "key" : "idx"}`);
      }
    }
    return names;
  }

  it("fit in 63 characters", () => {
    const tooLong = expectedIndexNames().filter((name) => name.length > 63);
    expect(tooLong).toEqual([]);
  });

  it("are the names the migrations create", async () => {
    const db = new PGlite();
    await applyAll(db);
    const created = new Set(
      (await db.query<{ indexname: string }>("SELECT indexname FROM pg_indexes WHERE tablename LIKE 'marketplace_%'")).rows.map(
        (row) => row.indexname,
      ),
    );
    expect(expectedIndexNames().filter((name) => !created.has(name))).toEqual([]);
    await db.close();
  });
});
