import { PGlite, types } from '@electric-sql/pglite';

import type { CaptureRow, PrismaTerminalCaptureClient } from '../../server/prisma-store';

/**
 * A PGlite engine holding `terminal_captures` as the host migrated it, behind
 * the client the Prisma store takes: each delegate method is the one SQL
 * statement Prisma sends for it, and `statements` lists them.
 */

const FIELDS = {
  id: 'id',
  clientId: 'client_id',
  transactionCode: 'transaction_code',
  kind: 'kind',
  amountCents: 'amount_cents',
  state: 'state',
  source: 'source',
  deviceId: 'device_id',
  orderId: 'order_id',
  paymentId: 'payment_id',
  transactionId: 'transaction_id',
  hostNsu: 'host_nsu',
  authorizationCode: 'authorization_code',
  cardBrand: 'card_brand',
  installments: 'installments',
  terminalSerial: 'terminal_serial',
  entryMode: 'entry_mode',
  capturedAt: 'captured_at',
  refundFlaggedAt: 'refund_flagged_at',
  refundReason: 'refund_reason',
  refundClearedAt: 'refund_cleared_at',
  holdKey: 'hold_key',
} as const;

/** What Prisma's client writes by itself on an insert, and never reads back for the store. */
const CLOCKS = { createdAt: 'created_at', updatedAt: 'updated_at' } as const;

const DDL = `
  CREATE TABLE "terminal_captures" (
    "id" TEXT NOT NULL PRIMARY KEY, "client_id" TEXT NOT NULL, "transaction_code" TEXT NOT NULL,
    "kind" TEXT NOT NULL CHECK ("kind" IN ('CREDIT', 'DEBIT', 'PIX')), "amount_cents" INTEGER NOT NULL CHECK ("amount_cents" > 0),
    "state" TEXT NOT NULL DEFAULT 'UNBOUND', "source" TEXT NOT NULL, "device_id" TEXT, "order_id" TEXT, "payment_id" TEXT,
    "transaction_id" TEXT, "host_nsu" TEXT, "authorization_code" TEXT, "card_brand" TEXT, "installments" INTEGER,
    "terminal_serial" TEXT, "entry_mode" TEXT, "captured_at" TIMESTAMP(3) NOT NULL,
    "refund_flagged_at" TIMESTAMP(3), "refund_reason" TEXT, "refund_cleared_at" TIMESTAMP(3), "hold_key" TEXT, "staff_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
    UNIQUE ("client_id", "transaction_code"));`;

type Values = Record<string, unknown>;
interface UpdateArgs {
  where: Values;
  data: Values;
}

const COLUMNS: Readonly<Record<string, string>> = { ...FIELDS, ...CLOCKS };

const columnOf = (field: string): string => `"${COLUMNS[field]}"`;

/** The `where` shapes the store sends, as SQL: equality, null, `in`, `not null` and an `OR` of those. */
function conditionOf(where: Values, values: unknown[]): string {
  const parts = Object.entries(where).map(([field, wanted]) => {
    if (field === 'OR') return `(${(wanted as Values[]).map((arm) => conditionOf(arm, values)).join(' OR ')})`;
    if (wanted === null) return `${columnOf(field)} IS NULL`;
    if (typeof wanted === 'object' && 'not' in wanted) return `${columnOf(field)} IS NOT NULL`;
    if (typeof wanted === 'object' && 'in' in wanted) return `${columnOf(field)} = ANY ($${values.push(wanted.in)}::text[])`;
    return `${columnOf(field)} = $${values.push(wanted)}`;
  });
  return parts.join(' AND ');
}

const readOf = (fields: readonly string[]): string => fields.map((field) => `${columnOf(field)} AS "${field}"`).join(', ');

const COMPARED = Object.keys(FIELDS).filter((field) => field !== 'id');

export interface CapturesDb {
  client: PrismaTerminalCaptureClient;
  /** The client of a host whose Prisma answers no written row: every act over several is one at a time. */
  plainClient: PrismaTerminalCaptureClient;
  /** The capture statements `act` sends. */
  statementsOf(act: () => Promise<unknown>): Promise<readonly string[]>;
  /** Every row by its code, without its id (each engine writes its own). */
  rows(): Promise<Values[]>;
  /** {@link rows} with the two clocks each was written with. */
  rowsAndClocks(): Promise<Values[]>;
  /** Where each row's version is, and who locked it last: other values once it was written or locked again. */
  versions(): Promise<Values[]>;
  /** Run `act` in a session whose wall clock is `zone`'s. */
  inTimeZone(zone: string, act: () => Promise<void>): Promise<void>;
  /** The codes in the order their rows were written. */
  writtenOrder(): Promise<string[]>;
  /** Hold every capture for `key`, as another request would. */
  holdAll(key: string): Promise<void>;
  /** Run `act` on a table migrated before the hold column. */
  withoutHoldColumn(act: () => Promise<void>): Promise<void>;
  /** Run `act` inside a transaction that ends as `end` says. */
  transaction<T>(end: 'COMMIT' | 'ROLLBACK', act: () => Promise<T>): Promise<T>;
  reset(): Promise<void>;
  close(): Promise<void>;
}

export async function openCapturesDb(): Promise<CapturesDb> {
  // As Prisma reads a TIMESTAMP: the wall clock is UTC, whatever this process's zone is.
  const db = new PGlite({ parsers: { [types.TIMESTAMP]: (value: string) => new Date(`${value.replace(' ', 'T')}Z`) } });
  await db.exec(DDL);
  let sent: string[] = [];
  let ids = 0;

  async function ask<T>(sql: string, values: readonly unknown[]): Promise<T[]> {
    sent.push(sql);
    return (await db.query<T>(sql, [...values])).rows;
  }

  async function update({ where, data }: UpdateArgs): Promise<{ transactionCode: string }[]> {
    const values: unknown[] = [];
    const set = Object.entries(data).map(([field, value]) => `${columnOf(field)} = $${values.push(value)}`);
    return ask(
      `UPDATE "terminal_captures" SET ${set.join(', ')} WHERE ${conditionOf(where, values)} RETURNING "transaction_code" AS "transactionCode"`,
      values,
    );
  }

  const plain: PrismaTerminalCaptureClient['terminalCapture'] = {
    async createMany({ data }) {
      const now = new Date();
      const row: Values = { ...data[0], id: `one-${(ids += 1)}`, createdAt: now, updatedAt: now };
      const fields = Object.keys(row);
      const added = await ask(
        `INSERT INTO "terminal_captures" (${fields.map(columnOf).join(', ')})
         VALUES (${fields.map((_, at) => `$${at + 1}`).join(', ')}) ON CONFLICT DO NOTHING RETURNING "id"`,
        Object.values(row),
      );
      return { count: added.length };
    },
    async findUnique({ where, select }) {
      const values: unknown[] = [];
      const condition = conditionOf({ ...where.clientId_transactionCode }, values);
      const [row] = await ask<CaptureRow>(`SELECT ${readOf(Object.keys(select))} FROM "terminal_captures" WHERE ${condition}`, values);
      return row ?? null;
    },
    async findMany({ where, select }) {
      const values: unknown[] = [];
      const condition = conditionOf({ ...where }, values);
      return ask<CaptureRow>(`SELECT ${readOf(Object.keys(select))} FROM "terminal_captures" WHERE ${condition}`, values);
    },
    updateMany: async ({ where, data }) => ({ count: (await update({ where: { ...where }, data: { ...data } })).length }),
  };
  const read = async (columns: string): Promise<Values[]> =>
    (await db.query<Values>(`SELECT ${columns} FROM "terminal_captures" ORDER BY "client_id", "transaction_code"`)).rows;
  const $executeRaw = async (): Promise<number> => 0;

  return {
    client: {
      $executeRaw,
      terminalCapture: { ...plain, updateManyAndReturn: ({ where, data }) => update({ where: { ...where }, data: { ...data } }) },
      $queryRawUnsafe: async <T>(sql: string, ...values: unknown[]) => (await ask(sql, values)) as T,
    },
    plainClient: { $executeRaw, terminalCapture: plain },
    async statementsOf(act) {
      sent = [];
      await act();
      return sent;
    },
    rows: () => read(readOf(COMPARED)),
    rowsAndClocks: () => read(readOf([...COMPARED, ...Object.keys(CLOCKS)])),
    versions: () => read('ctid::text AS "at", xmax::text AS "lockedBy"'),
    async inTimeZone(zone, act) {
      await db.query(`SELECT set_config('TimeZone', $1, false)`, [zone]);
      try {
        await act();
      } finally {
        await db.query(`SELECT set_config('TimeZone', 'UTC', false)`);
      }
    },
    async writtenOrder() {
      const { rows } = await db.query<{ code: string }>('SELECT "transaction_code" AS "code" FROM "terminal_captures" ORDER BY ctid');
      return rows.map((row) => row.code);
    },
    holdAll: async (key) => void (await db.query('UPDATE "terminal_captures" SET "hold_key" = $1', [key])),
    async withoutHoldColumn(act) {
      await db.exec('ALTER TABLE "terminal_captures" RENAME COLUMN "hold_key" TO "elsewhere"');
      try {
        await act();
      } finally {
        await db.exec('ALTER TABLE "terminal_captures" RENAME COLUMN "elsewhere" TO "hold_key"');
      }
    },
    async transaction(end, act) {
      await db.exec('BEGIN');
      const done = await act();
      await db.exec(end);
      return done;
    },
    reset: async () => void (await db.exec('TRUNCATE "terminal_captures"')),
    close: () => db.close(),
  };
}
