import type { NewTerminalCapture } from './ports';
import type { CaptureRow } from './prisma-store';
import { wellFormed } from './well-formed';

/**
 * Several captures of one tenant inserted unless present, and every one of
 * them read, in ONE statement on `terminal_captures`.
 *
 * The insert is `createMany({ skipDuplicates })`'s (`ON CONFLICT DO NOTHING`:
 * a duplicate never aborts the caller's transaction, and a row already there
 * is neither written nor locked), in the order of the codes, so two of these
 * statements over the same captures never deadlock; beside single records of
 * them in one transaction, in another order, one still can. The rows already there come
 * from the statement's own snapshot, which holds none of the rows it inserted:
 * each capture is answered once. One that another transaction commits while
 * this insert waits on it is in neither, and the engine reads it.
 *
 * The rows travel as one JSON value, read into the table's own column types.
 * What Prisma's client writes by itself on a single insert is written here the
 * same: the id, both clocks (the table's default would be the session's wall
 * clock, and the sweeps compare `created_at`), and each text well formed.
 */

/** What an insert writes of a capture, by the model's field. */
const WRITTEN = {
  id: 'id',
  clientId: 'client_id',
  transactionCode: 'transaction_code',
  kind: 'kind',
  amountCents: 'amount_cents',
  source: 'source',
  deviceId: 'device_id',
  transactionId: 'transaction_id',
  hostNsu: 'host_nsu',
  authorizationCode: 'authorization_code',
  cardBrand: 'card_brand',
  installments: 'installments',
  terminalSerial: 'terminal_serial',
  entryMode: 'entry_mode',
  capturedAt: 'captured_at',
} as const;

/** What a new row leaves to the table (its default, or null) and the read answers. */
const LEFT_TO_THE_TABLE = {
  state: 'state',
  orderId: 'order_id',
  paymentId: 'payment_id',
  refundFlaggedAt: 'refund_flagged_at',
  refundReason: 'refund_reason',
  refundClearedAt: 'refund_cleared_at',
} as const;

type WrittenField = keyof typeof WRITTEN;
const WRITTEN_FIELDS = Object.keys(WRITTEN) as WrittenField[];

function insertOrReadSql(holds: boolean): string {
  const columns = [...Object.values(WRITTEN), 'created_at', 'updated_at'].map((column) => `"${column}"`).join(', ');
  const read = Object.entries({ ...WRITTEN, ...LEFT_TO_THE_TABLE, ...(holds ? { holdKey: 'hold_key' } : {}) })
    .map(([field, column]) => `"${column}" AS "${field}"`)
    .join(', ');
  return `WITH "asked" AS MATERIALIZED (
  SELECT * FROM jsonb_populate_recordset(NULL::"terminal_captures", CAST($2::text AS jsonb))),
"added" AS (
  INSERT INTO "terminal_captures" (${columns})
  SELECT ${columns} FROM "asked" ORDER BY "transaction_code"
  ON CONFLICT ("client_id", "transaction_code") DO NOTHING
  RETURNING ${read})
SELECT "added".*, TRUE AS "created" FROM "added"
UNION ALL
SELECT ${read}, FALSE AS "created" FROM "terminal_captures"
 WHERE "client_id" = $1 AND "transaction_code" = ANY (ARRAY(SELECT "transaction_code" FROM "asked"))`;
}

const SQL_WITH_HOLD = insertOrReadSql(true);
const SQL_WITHOUT_HOLD = insertOrReadSql(false);

/** A row by its columns, as Prisma's client would write it. */
function columnsOf(row: NewTerminalCapture, now: Date): Record<string, unknown> {
  const values: Record<WrittenField, unknown> = { ...row, id: crypto.randomUUID() };
  const written = WRITTEN_FIELDS.map((field) => {
    const value = values[field];
    return [WRITTEN[field], typeof value === 'string' ? wellFormed(value) : value];
  });
  return { ...Object.fromEntries(written), created_at: now, updated_at: now };
}

/** A client that answers one SQL text's rows, as Prisma's does. */
export interface SqlReader {
  $queryRawUnsafe<T>(query: string, ...values: unknown[]): PromiseLike<T>;
}

export type InsertedOrRead = CaptureRow & { created: boolean };

/** The rows' captures (never empty, one tenant's, each code once), in no order; `created` when this statement wrote it. */
export async function insertOrRead(client: SqlReader, clientId: string, rows: readonly NewTerminalCapture[], holds: boolean): Promise<InsertedOrRead[]> {
  const now = new Date();
  return client.$queryRawUnsafe<InsertedOrRead[]>(holds ? SQL_WITH_HOLD : SQL_WITHOUT_HOLD, clientId, JSON.stringify(rows.map((row) => columnsOf(row, now))));
}
