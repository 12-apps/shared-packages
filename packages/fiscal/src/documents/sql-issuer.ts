/**
 * The SQL half of a store's CNPJ (FUT-5084). The profile's row is the lock
 * every number hangs on: a draw, a block, a signed note and a new issuing point
 * hold it `FOR SHARE` (`holdIssuer`), and saving the profile takes it
 * `FOR UPDATE`. So a change of CNPJ either waits for the note being numbered
 * and then sees it, or makes that note wait and then refuses it. Each statement
 * after the lock must see what committed before it: READ COMMITTED,
 * PostgreSQL's default.
 */

import { FiscalDocumentError } from "./errors";
import { type IssuerDocument, assertNothingPending, pendingUnder, profileMoved, seriesTaken } from "./issuer-change";
import { type IssuerCounter, type IssuerCounterStore, pointSeries } from "./ports";
import type { EmitterProfile } from "./profile";
import { unsettledBlocksOf } from "./sql-blocks";
import { type FiscalPrismaClient, type FiscalSqlClient, holdIssuer, rows } from "./sql-client";
import { PROFILE_COLUMNS, type Row, pointOf, profilePlaceholder, profileValues } from "./sql-rows";

const INSERT_PROFILE = `INSERT INTO "fiscal_emitter_profiles" (${PROFILE_COLUMNS.map((c) => `"${c}"`).join(", ")})
VALUES (${PROFILE_COLUMNS.map((c, i) => profilePlaceholder(c, i + 1)).join(", ")})
ON CONFLICT ("owner_id") DO NOTHING RETURNING "owner_id"`;

const UPDATE_PROFILE = `UPDATE "fiscal_emitter_profiles"
SET ${PROFILE_COLUMNS.map((c, i) => `"${c}" = ${profilePlaceholder(c, i + 1)}`).join(", ")}
WHERE "owner_id" = $${PROFILE_COLUMNS.indexOf("owner_id") + 1}`;

async function lockedCnpj(tx: FiscalSqlClient, ownerId: string): Promise<string | null> {
  const [row] = await rows(tx, `SELECT "cnpj" FROM "fiscal_emitter_profiles" WHERE "owner_id" = $1 FOR UPDATE`, ownerId);
  return row === undefined ? null : String(row["cnpj"]);
}

const issuerDocumentOf = (row: Row): IssuerDocument => ({
  status: row["status"] as IssuerDocument["status"],
  numberVoid: row["number_void"] as IssuerDocument["numberVoid"],
  seriesKind: row["series_kind"] as IssuerDocument["seriesKind"],
  environment: row["environment"] as IssuerDocument["environment"],
  model: row["model"] as IssuerDocument["model"],
  series: Number(row["series"]),
  number: Number(row["number"]),
  issuingPointId: String(row["issuing_point_id"]),
});

/** Refuse while the owner owes anything under `cnpj`, in either environment. */
async function assertSettled(tx: FiscalSqlClient, ownerId: string, cnpj: string): Promise<void> {
  const documents = await rows(
    tx,
    `SELECT "status", "number_void", "series_kind", "environment", "model", "series", "number", "issuing_point_id" FROM "fiscal_documents"
     WHERE "owner_id" = $1 AND "issuer_cnpj" = $2
       AND ("status" IN ('PENDING', 'SUBMITTED', 'CONTINGENCY') OR "number_void" IN ('LOOKUP_FIRST', 'INUTILIZE', 'CANCEL')
         OR ("status" = 'REJECTED' AND "series_kind" = 'CONTINGENCY'))`,
    ownerId, cnpj,
  );
  assertNothingPending(pendingUnder({ documents: documents.map(issuerDocumentOf), blocks: await unsettledBlocksOf(tx, ownerId, cnpj) }));
}

type PointSeries = ReturnType<typeof pointSeries>[number];

/** The counter of one series and environment: a new one from 1, one the CNPJ had before as it stands. */
async function openCounterUnder(tx: FiscalSqlClient, cnpj: string, { point, series, kind }: PointSeries, environment: string): Promise<void> {
  await tx.$executeRawUnsafe(
    `INSERT INTO "fiscal_number_counters" ("issuer_cnpj", "environment", "model", "series", "issuing_point_id", "series_kind", "next_number")
         VALUES ($1, $2, $3, $4, $5, $6, 1) ON CONFLICT DO NOTHING`,
    cnpj, environment, point.model, series, point.id, kind,
  );
  const [counter] = await rows(
    tx,
    `SELECT "issuing_point_id" FROM "fiscal_number_counters" WHERE "issuer_cnpj" = $1 AND "environment" = $2 AND "model" = $3 AND "series" = $4`,
    cnpj, environment, point.model, series,
  );
  if (counter?.["issuing_point_id"] !== point.id) throw seriesTaken(series);
}

/** A counter under the new CNPJ for every series of the owner's points, in both environments. */
async function openCountersUnder(tx: FiscalSqlClient, ownerId: string, cnpj: string): Promise<void> {
  const points = (await rows(tx, `SELECT * FROM "fiscal_issuing_points" WHERE "owner_id" = $1`, ownerId)).map(pointOf);
  const wanted = pointSeries(points).flatMap((one) => ["homologacao", "producao"].map((environment) => ({ one, environment })));
  for (const { one, environment } of wanted) await openCounterUnder(tx, cnpj, one, environment);
}

/** Save the profile; a change of CNPJ is decided and written in this one transaction. */
export function saveProfileRow(db: FiscalPrismaClient, profile: EmitterProfile, expected?: { readonly cnpj: string | null }): Promise<void> {
  const { ownerId, cnpj } = profile;
  return db.$transaction(async (tx) => {
    let stored = await lockedCnpj(tx, ownerId);
    if (stored === null) {
      if ((await rows(tx, INSERT_PROFILE, ...profileValues(profile))).length > 0) return;
      // Another first save won: its row is there now.
      stored = await lockedCnpj(tx, ownerId);
    }
    if (stored !== (expected?.cnpj ?? cnpj)) throw profileMoved(ownerId);
    if (stored !== cnpj) {
      await assertSettled(tx, ownerId, stored);
      await openCountersUnder(tx, ownerId, cnpj);
    }
    await tx.$executeRawUnsafe(UPDATE_PROFILE, ...profileValues(profile));
  });
}

/** Whether a document or a block already used the counter `c`. */
const STARTED = `(EXISTS (SELECT 1 FROM "fiscal_documents" d WHERE d."issuer_cnpj" = c."issuer_cnpj" AND d."environment" = c."environment"
    AND d."model" = c."model" AND d."series" = c."series")
  OR EXISTS (SELECT 1 FROM "fiscal_contingency_blocks" b WHERE b."issuer_cnpj" = c."issuer_cnpj" AND b."environment" = c."environment"
    AND b."model" = c."model" AND b."series" = c."series"))`;

const counterOf = (row: Row): IssuerCounter => ({
  issuingPointId: String(row["issuing_point_id"]),
  environment: row["environment"] as IssuerCounter["environment"],
  model: row["model"] as IssuerCounter["model"],
  series: Number(row["series"]),
  seriesKind: row["series_kind"] as IssuerCounter["seriesKind"],
  nextNumber: Number(row["next_number"]),
  started: row["started"] === true,
});

async function setFirst(tx: FiscalSqlClient, input: Parameters<IssuerCounterStore["setFirstNumbers"]>[0]): Promise<void> {
  const { ownerId, issuerCnpj, issuingPointId, environment, numbers } = input;
  await holdIssuer(tx, ownerId, issuerCnpj);
  const key = [issuerCnpj, issuingPointId, numbers.map((one) => one.series)] as const;
  const where = `c."issuer_cnpj" = $1 AND c."issuing_point_id" = $2 AND c."series" = ANY($3::integer[])`;
  // Lock first, look after: a number drawn while this waited must be seen.
  await rows(tx, `SELECT 1 FROM "fiscal_number_counters" c WHERE ${where} ORDER BY c."series", c."environment" FOR UPDATE`, ...key);
  const counters = (await rows(tx, `SELECT c.*, ${STARTED} AS "started" FROM "fiscal_number_counters" c WHERE ${where}`, ...key)).map(counterOf);
  for (const { series } of numbers) {
    const current = counters.find((counter) => counter.series === series && counter.environment === environment);
    if (current === undefined) throw new FiscalDocumentError("NOT_FOUND", `no counter for series ${series} on issuing point ${issuingPointId}.`);
    if (current.started) throw new FiscalDocumentError("TRANSITION_REFUSED", `series ${series} already has numbers in use.`);
  }
  for (const counter of counters.filter((one) => !one.started)) {
    await tx.$executeRawUnsafe(
      `UPDATE "fiscal_number_counters" SET "next_number" = $5, "updated_at" = CURRENT_TIMESTAMP
       WHERE "issuer_cnpj" = $1 AND "environment" = $2 AND "model" = $3 AND "series" = $4`,
      issuerCnpj, counter.environment, counter.model, counter.series, numbers.find((one) => one.series === counter.series)?.first,
    );
  }
}

export function issuerCounterMethods(db: FiscalPrismaClient): IssuerCounterStore {
  return {
    async listIssuerCounters(ownerId) {
      const found = await rows(
        db,
        `SELECT c.*, ${STARTED} AS "started" FROM "fiscal_number_counters" c
           JOIN "fiscal_issuing_points" i ON i."id" = c."issuing_point_id"
           JOIN "fiscal_emitter_profiles" p ON p."owner_id" = i."owner_id" AND p."cnpj" = c."issuer_cnpj"
         WHERE i."owner_id" = $1 ORDER BY c."series", c."model", c."environment"`,
        ownerId,
      );
      return found.map(counterOf);
    },
    setFirstNumbers: (input) => db.$transaction((tx) => setFirst(tx, input)),
  };
}
