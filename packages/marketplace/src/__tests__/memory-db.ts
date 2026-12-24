import type { MarketplaceDb } from "../core/ports";

/**
 * An in-memory stand-in for the four Prisma delegates the engine uses — just
 * the query subset the engine actually writes (equality, `in`, `not`, `lt`, `OR`,
 * compound unique keys, `increment`), so a test reads real rows back instead
 * of asserting on mock call shapes. Unique indexes are enforced the way the
 * migration enforces them, with Prisma's `P2002` code.
 */

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;

/** The compound unique keys Prisma names, and the columns behind each. */
const COMPOUND_KEYS: Record<string, readonly string[]> = {
  provider_eventId: ["provider", "eventId"],
  clientId_provider: ["clientId", "provider"],
  clientId_provider_externalSku: ["clientId", "provider", "externalSku"],
  clientId_provider_productId: ["clientId", "provider", "productId"],
  clientId_provider_hostCategoryId: ["clientId", "provider", "hostCategoryId"],
  provider_disputeId: ["provider", "disputeId"],
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !(value instanceof Date) && !Array.isArray(value);
}

function same(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

type Comparable = number | Date | string;

/** Each operator the engine writes, alone or combined (`{ lt, gte }`). */
const OPERATORS: Record<string, (value: unknown, operand: unknown) => boolean> = {
  in: (value, operand) => (operand as unknown[]).some((item) => same(value, item)),
  not: (value, operand) => !same(value ?? null, operand),
  lt: (value, operand) => value !== null && value !== undefined && (value as Comparable) < (operand as Comparable),
  gte: (value, operand) => value !== null && value !== undefined && (value as Comparable) >= (operand as Comparable),
};

function matchesCondition(value: unknown, condition: unknown): boolean {
  if (!isPlainObject(condition)) return same(value ?? null, condition);
  return Object.entries(condition).every(([operator, operand]) => {
    const test = OPERATORS[operator];
    if (!test) throw new Error(`memory-db: unsupported condition ${JSON.stringify(condition)}`);
    return test(value, operand);
  });
}

function expandWhere(where: Where): Where {
  const out: Where = {};
  for (const [key, value] of Object.entries(where)) {
    const columns = COMPOUND_KEYS[key];
    if (columns && isPlainObject(value)) {
      for (const column of columns) out[column] = value[column];
    } else out[key] = value;
  }
  return out;
}

function matches(row: Row, where: Where | undefined): boolean {
  if (!where) return true;
  return Object.entries(expandWhere(where)).every(([key, condition]) =>
    // `OR`: any of its branches, as Prisma reads it.
    key === "OR" ? (condition as Where[]).some((branch) => matches(row, branch)) : matchesCondition(row[key], condition),
  );
}

function applyData(row: Row, data: Row): void {
  for (const [key, value] of Object.entries(data)) {
    if (isPlainObject(value) && "increment" in value) {
      row[key] = (row[key] as number) + (value.increment as number);
    } else row[key] = value;
  }
}

class UniqueViolation extends Error {
  code = "P2002";
}

/** A unique index: its columns, and for a partial one the rows it covers. */
type UniqueSpec = readonly string[] | { columns: readonly string[]; where: (row: Row) => boolean };

interface TableSpec {
  defaults: () => Row;
  unique: readonly UniqueSpec[];
}

/** One table: rows plus the unique indexes the migration declares. */
class MemoryTable {
  rows: Row[] = [];
  private seq = 0;
  constructor(
    private readonly name: string,
    private readonly spec: TableSpec,
  ) {}

  private assertUnique(candidate: Row, except?: Row): void {
    for (const unique of this.spec.unique) {
      const { columns, where } = "columns" in unique ? unique : { columns: unique, where: () => true };
      if (!where(candidate)) continue;
      const clash = this.rows.find(
        (row) => row !== except && where(row) && columns.every((column) => same(row[column], candidate[column])),
      );
      if (clash) throw new UniqueViolation(`${this.name}: unique (${columns.join(", ")})`);
    }
  }

  private orderRows(rows: Row[], orderBy: unknown): Row[] {
    if (!isPlainObject(orderBy)) return rows;
    const [[key, direction]] = Object.entries(orderBy) as [[string, "asc" | "desc"]];
    const sign = direction === "desc" ? -1 : 1;
    return [...rows].sort((a, b) => {
      const left = a[key] instanceof Date ? (a[key] as Date).getTime() : (a[key] as number | string);
      const right = b[key] instanceof Date ? (b[key] as Date).getTime() : (b[key] as number | string);
      return left < right ? -sign : left > right ? sign : 0;
    });
  }

  /** Apply an update unless the row it makes breaks a unique index, as Postgres refuses it. */
  private applyChecked(row: Row, data: Row): void {
    const next = { ...row };
    applyData(next, data);
    this.assertUnique(next, row);
    applyData(row, data);
  }

  /** Put the rows back as a snapshot had them. */
  restore(rows: Row[]): void {
    this.rows = rows;
  }

  async findMany(args: unknown): Promise<unknown[]> {
    const { where, orderBy, take } = (args ?? {}) as { where?: Where; orderBy?: unknown; take?: number };
    const found = this.orderRows(this.rows.filter((row) => matches(row, where)), orderBy);
    return found.slice(0, take ?? found.length).map((row) => ({ ...row }));
  }

  async findFirst(args: unknown): Promise<unknown> {
    return (await this.findMany(args))[0] ?? null;
  }

  async findUnique(args: unknown): Promise<unknown> {
    return this.findFirst(args);
  }

  async create(args: unknown): Promise<unknown> {
    const { data } = args as { data: Row };
    this.seq += 1;
    const row: Row = { id: `${this.name}-${this.seq}`, ...this.spec.defaults(), ...data };
    this.assertUnique(row);
    this.rows.push(row);
    return { ...row };
  }

  async update(args: unknown): Promise<unknown> {
    const { where, data } = args as { where: Where; data: Row };
    const row = this.rows.find((candidate) => matches(candidate, where));
    if (!row) throw new Error(`${this.name}: no row to update`);
    this.applyChecked(row, data);
    return { ...row };
  }

  async updateMany(args: unknown): Promise<{ count: number }> {
    const { where, data } = args as { where: Where; data: Row };
    const hit = this.rows.filter((row) => matches(row, where));
    for (const row of hit) this.applyChecked(row, data);
    return { count: hit.length };
  }

  async upsert(args: unknown): Promise<unknown> {
    const { where, create, update } = args as { where: Where; create: Row; update: Row };
    const row = this.rows.find((candidate) => matches(candidate, where));
    if (!row) return this.create({ data: create });
    this.applyChecked(row, update);
    return { ...row };
  }

  async deleteMany(args: unknown): Promise<{ count: number }> {
    const { where } = args as { where: Where };
    const before = this.rows.length;
    this.rows = this.rows.filter((row) => !matches(row, where));
    return { count: before - this.rows.length };
  }
}

const EPOCH = new Date("2026-01-01T00:00:00.000Z");

/** The eight tables, with the defaults and uniques of the shipped migration. */
export function createMemoryDb() {
  const tables = {
    marketplaceIntegration: new MemoryTable("integration", {
      defaults: () => ({
        enabled: false,
        environment: "SANDBOX",
        externalMerchantId: null,
        autoAccept: false,
        followStatus: true,
        ackSlaSeconds: 300,
        status: "UNVERIFIED",
        lastEventAt: null,
        lastVerifiedAt: null,
        archivedAt: null,
        authMode: "CREDENTIALS",
      }),
      unique: [
        ["clientId", "provider"],
        // marketplace_integrations_live_merchant_key: one live connection per merchant (FUT-5613).
        { columns: ["provider", "externalMerchantId"], where: (row) => (row.archivedAt ?? null) === null && (row.externalMerchantId ?? null) !== null },
      ],
    }),
    marketplaceLinkAttempt: new MemoryTable("attempt", {
      defaults: () => ({ environment: "PRODUCTION", createdAt: EPOCH, updatedAt: EPOCH }),
      unique: [["clientId", "provider"]],
    }),
    marketplaceMenuLink: new MemoryTable("link", {
      defaults: () => ({ externalName: null, menuItemId: null, variationId: null, lastSeenAt: EPOCH }),
      unique: [["clientId", "provider", "externalSku"]],
    }),
    marketplaceInboxEvent: new MemoryTable("inbox", {
      defaults: () => ({
        status: "PENDING",
        attempts: 0,
        error: null,
        receivedAt: EPOCH,
        processedAt: null,
        acknowledgedAt: null,
      }),
      unique: [["provider", "eventId"]],
    }),
    marketplaceAcceptance: new MemoryTable("acceptance", {
      defaults: () => ({
        externalDisplayId: null,
        deliveredBy: null,
        status: "AWAITING",
        acknowledgeBy: null,
        acknowledgedAt: null,
        externalDueAt: null,
        commissionCents: null,
        confirmedAt: null,
        confirmFailedAt: null,
        cancellationStatus: null,
        cancellationReasonCode: null,
        cancellationOffendingSkus: null,
        cancellationRequestedAt: null,
        cancellationFailureReason: null,
        preparationMinutes: null,
        lineSkus: null,
        cancellationReasons: null,
        createdAt: EPOCH,
      }),
      unique: [["orderId"], ["provider", "externalOrderId"]],
    }),
    marketplaceCataloguePublication: new MemoryTable("publication", {
      defaults: () => ({
        status: "PUBLISHING",
        priceCents: null,
        sentPriceCents: null,
        externalId: null,
        imageRef: null,
        imageSourceUrl: null,
        sentOptions: null,
        sentItem: null,
        warningCode: null,
        failedAction: null,
        failureCode: null,
        failureReason: null,
        publishedAt: null,
        withdrawnAt: null,
        failedAt: null,
        createdAt: EPOCH,
      }),
      unique: [["clientId", "provider", "productId"]],
    }),
    marketplaceCatalogueCategory: new MemoryTable("category", {
      defaults: () => ({ externalId: null, claimedAt: null, hostCategoryId: null, renameSentAt: null, createdAt: EPOCH, updatedAt: EPOCH }),
      // FUT-7680: keyed by the host category's id (NULLs distinct, as Postgres
      // reads them); a row with none is keyed by name (the partial index).
      unique: [
        { columns: ["clientId", "provider", "hostCategoryId"], where: (row) => row.hostCategoryId != null },
        { columns: ["clientId", "provider", "name"], where: (row) => row.hostCategoryId == null },
      ],
    }),
    marketplaceStatusUpdate: new MemoryTable("status", {
      defaults: () => ({ createdAt: EPOCH, updatedAt: EPOCH }),
      unique: [["orderId", "step"]],
    }),
    marketplaceDispute: new MemoryTable("dispute", {
      defaults: () => ({
        status: "OPEN",
        answer: null,
        answerReasonCode: null,
        answerAlternativeId: null,
        answerAmountCents: null,
        answerMinutes: null,
        answeredAt: null,
        answerFailure: null,
        settlement: null,
        settledAt: null,
        settledAmountCents: null,
        createdAt: EPOCH,
        updatedAt: EPOCH,
      }),
      unique: [["provider", "disputeId"]],
    }),
    marketplaceCatalogueCategorySync: new MemoryTable("category-sync", {
      defaults: () => ({ state: "SENDING", failureCode: null, failureDetail: null, claimedAt: null, sentAt: null, failedAt: null, freedNames: [] }),
      unique: [["clientId", "provider"]],
    }),
    marketplaceCatalogueCategoryRemoval: new MemoryTable("category-removal", {
      defaults: () => ({
        action: "REMOVE",
        state: "SENDING",
        keptCode: null,
        failureCode: null,
        failureDetail: null,
        claimedAt: null,
        hideSentAt: null,
        hiddenAt: null,
        removedAt: null,
        failedAt: null,
      }),
      unique: [["clientId", "provider", "hostCategoryId", "externalId"]],
    }),
    marketplaceOpeningHours: new MemoryTable("hours", {
      defaults: () => ({
        state: "SENDING",
        failureCode: null,
        failureDetail: null,
        requestedAt: EPOCH,
        sentAt: null,
        failedAt: null,
        createdAt: EPOCH,
        updatedAt: EPOCH,
      }),
      unique: [["clientId", "provider"]],
    }),
    marketplaceStorePause: new MemoryTable("pause", {
      defaults: () => ({
        state: "OPEN",
        wanted: "OPEN",
        until: null,
        reason: null,
        timeZone: null,
        externalId: null,
        sentUntil: null,
        attemptKey: null,
        attemptUntil: null,
        retiredExternalIds: null,
        failureCode: null,
        failureDetail: null,
        requestedAt: EPOCH,
        leaseUntil: null,
        pausedAt: null,
        resumedAt: null,
        failedAt: null,
        createdAt: EPOCH,
        updatedAt: EPOCH,
      }),
      unique: [["clientId", "provider"]],
    }),
  };
  const db: MarketplaceDb = tables;

  /**
   * A transaction: snapshot every table, run, and restore the snapshot on a
   * throw — the rollback a real `$transaction` gives.
   */
  async function transaction<T>(fn: (tx: MarketplaceDb) => Promise<T>): Promise<T> {
    const snapshot = Object.values(tables).map((table) => table.rows.map((row) => ({ ...row })));
    try {
      return await fn(db);
    } catch (error) {
      Object.values(tables).forEach((table, index) => table.restore(snapshot[index] ?? []));
      throw error;
    }
  }
  return { db, tables, transaction };
}

