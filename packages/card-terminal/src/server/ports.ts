import type { CaptureKind, CaptureSource, CaptureState, CaptureTrace, TerminalCaptureRecord } from './model';

/**
 * The terminal capture ledger's ports. The engine decides; the host answers
 * these over its own tables, and every one of them runs on the HOST's
 * transaction handle when one is passed — `TTx` is whatever that handle is, and
 * the package never looks inside it.
 */

/** A capture as it is first written: UNBOUND, held by nothing, never flagged. */
export interface NewTerminalCapture extends Required<CaptureTrace> {
  clientId: string;
  transactionCode: string;
  kind: CaptureKind;
  amountCents: number;
  source: CaptureSource;
  deviceId: string | null;
  capturedAt: Date;
}

/**
 * The version of a row a move decided on. A write predicated on it lands only
 * on that row as it was read: a flag (or a clear) committed after the read
 * makes it match nothing, and the move decides again.
 */
export interface CaptureVersion {
  id: string;
  state: CaptureState;
  orderId: string | null;
  refundFlaggedAt: Date | null;
  refundClearedAt: Date | null;
  /**
   * When true, the write also requires the row to still await its terminal
   * report: a legacy `JOURNAL` row with no `transactionId`,
   * `authorizationCode` or `terminalSerial`. So only the first report fills it.
   */
  awaitingReport?: boolean;
  /**
   * When present, the write also requires the row's hold to be exactly this
   * (`null`: held for none). Absent: the hold is not part of the predicate, so
   * a store that keeps no holds is never asked for the column.
   */
  holdKey?: string | null;
}

/** The columns a move may write. Absent: left as it is. */
export interface CapturePatch extends CaptureTrace {
  kind?: CaptureKind;
  amountCents?: number;
  state?: CaptureState;
  deviceId?: string;
  orderId?: string;
  paymentId?: string;
  refundFlaggedAt?: Date;
  refundReason?: string;
  refundClearedAt?: Date | null;
  /** The sale context the capture is held for; `null` clears the hold. Written only on a store that keeps holds. */
  holdKey?: string | null;
}

/** Where the held sweep's read resumes: strictly after this capture, in (`capturedAt`, `id`) order. */
export interface StaleHeldCursor {
  capturedAt: Date;
  id: string;
}

/** A capture as the table holds it after a write, and whether that write inserted it. */
export interface StoredCapture {
  capture: TerminalCaptureRecord;
  created: boolean;
}

/** The captures {@link TerminalCaptureStore.insertOrReadMany} answers, and the statements it sent to the table for them. */
export interface StoredCaptures {
  captures: readonly StoredCapture[];
  statements: number;
}

/** A refund flag as it is written: the time and why. */
export interface RefundFlag {
  at: Date;
  reason: string;
}

/**
 * The capture table, bound to one handle (the host's transaction, or none).
 *
 * Each method is ONE statement in a database-backed store; the engine's
 * guarantees rest on these predicates holding inside that statement.
 */
export interface TerminalCaptureStore {
  /** Insert unless `(clientId, transactionCode)` exists — never a caught unique violation. True when inserted. */
  insertIfAbsent(row: NewTerminalCapture): Promise<boolean>;
  /**
   * {@link insertIfAbsent} for several rows of one tenant (never empty, each
   * code once), and the captures now under those codes, in ONE statement:
   * inserted by it (`created`), or already there and left as they are. One that
   * another transaction commits while the insert waits on it may be absent.
   * `statements` is what this call really sent: 1, or more on a client that
   * writes one row at a time.
   *
   * Optional, so a store written before it still type-checks: without it the
   * engine inserts one row at a time and reads them. Both stores this package
   * ships answer it.
   */
  insertOrReadMany?(rows: readonly NewTerminalCapture[]): Promise<StoredCaptures>;
  find(clientId: string, transactionCode: string): Promise<TerminalCaptureRecord | null>;
  /** The tenant's captures under these codes, in no particular order. */
  findMany(clientId: string, transactionCodes: readonly string[]): Promise<TerminalCaptureRecord[]>;
  /** Write `patch` only on the row exactly as `seen`. True when it landed. */
  writeIfUnchanged(seen: CaptureVersion, patch: CapturePatch): Promise<boolean>;
  /**
   * Flag the capture unless a flag is live (flagged and not cleared), and,
   * when `unboundOnly`, only while it is UNBOUND. The clear is reset. True when written.
   */
  flagIfNotLive(clientId: string, transactionCode: string, flag: RefundFlag, unboundOnly: boolean): Promise<boolean>;
  /**
   * {@link flagIfNotLive} for several codes of one tenant (never empty, each
   * once) in ONE statement. The codes that were flagged. Optional, as
   * {@link insertOrReadMany}: without it the engine flags one at a time.
   */
  flagManyIfNotLive?(clientId: string, transactionCodes: readonly string[], flag: RefundFlag, unboundOnly: boolean): Promise<readonly string[]>;
  /** Flag every capture the sale holds whose flag is not live. How many were flagged. */
  flagHeldBy(clientId: string, orderId: string, flag: RefundFlag): Promise<number>;
  /**
   * Flag `UNBOUND_TIMEOUT`, oldest first and at most `limit`, the UNBOUND,
   * never-flagged captures taken AND recorded at or before `cutoff` — both
   * clocks: the terminal's and the store's own. Across tenants. How many.
   */
  flagStaleUnbound(now: Date, cutoff: Date, limit: number): Promise<number>;
  /**
   * At most `limit`, oldest capture first (`capturedAt`, then `id`), the
   * ORDER_CREATED captures whose flag is not live, taken AND recorded at or
   * before `cutoff` (both clocks, as {@link flagStaleUnbound}), strictly after
   * `after` when it is given. Across tenants. Read only: the sweep asks the
   * host which of their sales are still unpaid before it flags any, and pages
   * on with `after` past the rows the host did not name, so a head of rows
   * that are never flagged (a paid sale's leftover) never hides a newer one.
   *
   * Optional, so a store written before it still type-checks: without it the
   * held sweep flags nothing. Both stores this package ships answer it.
   */
  findStaleHeld?(cutoff: Date, limit: number, after?: StaleHeldCursor): Promise<TerminalCaptureRecord[]>;
  /** The ORDER_CREATED captures of these sales, oldest capture first. */
  findCreatedFor(clientId: string, orderIds: readonly string[]): Promise<TerminalCaptureRecord[]>;
  /**
   * The UNBOUND captures these terminals (never empty) took at this tenant
   * that are not owed back: never flagged, flagged `UNBOUND_TIMEOUT` (a bind
   * clears that one), or cleared, and held for no sale context (a store that
   * keeps holds). Oldest capture first.
   */
  findUnclaimed(clientId: string, deviceIds: readonly string[]): Promise<TerminalCaptureRecord[]>;
  /**
   * The UNBOUND captures held for this sale context at this tenant whose flag
   * is not live (never flagged, or cleared), oldest capture first. A flagged
   * capture is owed back, so it is never offered as held.
   *
   * Optional, so a store written before it still type-checks: its presence is
   * what says the store keeps holds (the host's table maps a nullable
   * `hold_key` column). Without it, holding a capture throws and nothing is
   * written.
   */
  findHeld?(clientId: string, holdKey: string): Promise<TerminalCaptureRecord[]>;
}

/** The store on the host's transaction, or on its root handle when none is passed. */
export type TerminalCaptureStoreFor<TTx = unknown> = (tx?: TTx) => TerminalCaptureStore;

/** Which payment terminals are the tenant's. */
export interface TerminalDirectory<TTx = unknown> {
  /** Every one of `deviceIds` (never empty) is a terminal of this tenant. */
  devicesBelong(clientId: string, deviceIds: readonly string[], tx?: TTx): Promise<boolean>;
}

/** A sale, named with its tenant: a sale id is the host's, scoped by the tenant. */
export interface SaleRef {
  clientId: string;
  orderId: string;
}

/** Which sales and payment rows are the tenant's, and which are still unpaid. */
export interface SaleDirectory<TTx = unknown> {
  /** The sale is this tenant's. */
  saleBelongs(tx: TTx, clientId: string, orderId: string): Promise<boolean>;
  /** The payment row is the sale's own, and the sale is this tenant's. */
  paymentBelongs(tx: TTx, clientId: string, orderId: string, paymentId: string): Promise<boolean>;
  /**
   * Of `sales` (never empty), the ones that are the tenant's, were written at
   * or before `cutoff`, and are NOT paid: the sales a held capture's money
   * waited on for the whole window. A sale answered here has its ORDER_CREATED
   * captures flagged `SALE_NOT_PAID`, so a host answers only what it knows is
   * unpaid; a sale it cannot place is left out, and its captures stay as they
   * are.
   *
   * Optional, so a host written before it still type-checks: without it the
   * held sweep flags nothing, and a held capture is flagged only when the host
   * cancels its sale (`flagSale`), as before.
   */
  staleUnpaidSales?(sales: readonly SaleRef[], cutoff: Date, tx?: TTx): Promise<readonly SaleRef[]>;
}

/**
 * A nested rollback point inside the host's transaction (SQL `SAVEPOINT`), so
 * one capture that cannot bind undoes only its own writes and the rest go on.
 */
export interface Savepoint<TTx = unknown> {
  open(tx: TTx): Promise<void>;
  release(tx: TTx): Promise<void>;
  rollBack(tx: TTx): Promise<void>;
}

/** What the SQL savepoint needs of a handle. */
export interface RawSqlHandle {
  $executeRawUnsafe(query: string): PromiseLike<unknown>;
}

/** The {@link Savepoint} as three SQL statements on a handle that runs raw SQL. */
export function sqlSavepoint<TTx extends RawSqlHandle>(name = 'terminal_capture'): Savepoint<TTx> {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Not a savepoint name: ${name}`);
  return {
    open: async (tx) => void (await tx.$executeRawUnsafe(`SAVEPOINT ${name}`)),
    release: async (tx) => void (await tx.$executeRawUnsafe(`RELEASE SAVEPOINT ${name}`)),
    rollBack: async (tx) => void (await tx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${name}`)),
  };
}
