import type { RefundRefusal } from '../core/refund-retry';
import type {
  NewRefundSeriesRow,
  RefundRetryStore,
  RefundSeriesRow,
  RefundSeriesSettlement,
} from '../core/refund-series-store';
import type { MerchantRef } from '../core/types';

/**
 * Prisma-backed {@link RefundRetryStore} over the OWNED `PaymentRefundRetry`
 * model (FUT-4740). Duck-typed like its siblings: the host passes its generated
 * delegate. Every write after the insert is an `updateMany` on `(id, version)`,
 * so the database decides which of two writers wins and the loser writes
 * nothing.
 */

interface RetryColumns {
  merchantKind: string;
  merchantId: string;
  provider: string;
  providerChargeId: string;
  reference: string;
  subject: string;
  boundTo: string;
  amountCents: number | null;
  cause: string | null;
  series: number;
  attempt: number;
  attempts: number | null;
  nextAt: Date | null;
  claimedAt: Date | null;
  exhausted: boolean;
  refusal: string | null;
  reported: boolean;
  settledAt: Date | null;
  settledHow: string | null;
  /** FUT-4951's baseline; optional so a client generated before its migration still reads the rows. */
  refundedBeforeCents?: number | null;
  refundedBeforeAt?: Date | null;
  lastSentCents?: number | null;
}

export interface RetryRow extends RetryColumns {
  id: string;
  version: number;
}

export interface RefundRetryDelegate {
  findUnique(args: {
    where: { provider_providerChargeId_subject: { provider: string; providerChargeId: string; subject: string } };
  }): Promise<RetryRow | null>;
  findMany(args: {
    where:
      | { merchantKind: string; merchantId: string; reference: string }
      | { settledAt: null; exhausted: false; nextAt: { lte: Date } };
    orderBy?: { nextAt: 'asc' };
    take?: number;
  }): Promise<RetryRow[]>;
  create(args: { data: RetryColumns }): Promise<RetryRow>;
  updateMany(args: { where: { id: string; version: number }; data: RetryColumns & { version: number } }): Promise<{ count: number }>;
}

const iso = (date: Date | null): string | null => (date ? date.toISOString() : null);
const date = (value: string | null): Date | null => (value ? new Date(value) : null);

/** A row of the table as the store answers it: for a host that reads the rows inside a statement of its own (FUT-8058). */
export function refundSeriesRowOf(row: RetryRow): RefundSeriesRow {
  return {
    id: row.id,
    merchant: { kind: row.merchantKind, id: row.merchantId } as MerchantRef,
    provider: row.provider,
    providerChargeId: row.providerChargeId,
    reference: row.reference,
    subject: row.subject,
    boundTo: row.boundTo,
    amountCents: row.amountCents,
    cause: row.cause,
    series: row.series,
    attempt: row.attempt,
    ...(row.attempts !== null ? { of: row.attempts } : {}),
    nextAt: iso(row.nextAt),
    claimedAt: iso(row.claimedAt),
    exhausted: row.exhausted,
    refusal: row.refusal as RefundRefusal | null,
    reported: row.reported,
    settledAt: iso(row.settledAt),
    settledHow: row.settledHow as RefundSeriesSettlement | null,
    // A client generated before the baseline's migration has no such column: the row has no baseline.
    ...(row.refundedBeforeCents !== undefined ? { refundedBeforeCents: row.refundedBeforeCents, refundedBeforeAt: iso(row.refundedBeforeAt ?? null) } : {}),
    ...(row.lastSentCents !== undefined ? { lastSentCents: row.lastSentCents } : {}),
    version: row.version,
  };
}

function columnsOf(row: NewRefundSeriesRow): RetryColumns {
  return {
    merchantKind: row.merchant.kind,
    merchantId: row.merchant.id,
    provider: row.provider,
    providerChargeId: row.providerChargeId,
    reference: row.reference,
    subject: row.subject,
    boundTo: row.boundTo,
    amountCents: row.amountCents,
    cause: row.cause,
    series: row.series,
    attempt: row.attempt,
    attempts: row.of ?? null,
    nextAt: date(row.nextAt),
    claimedAt: date(row.claimedAt),
    exhausted: row.exhausted,
    refusal: row.refusal,
    reported: row.reported,
    settledAt: date(row.settledAt),
    settledHow: row.settledHow,
    ...baselineColumns(row),
  };
}

/**
 * The baseline's columns (FUT-4951), written only by a row that names them: a row that never had
 * one (absent) writes nothing there, so a host whose client predates the columns keeps working
 * until a provider with read-back asks for a baseline.
 */
function baselineColumns(row: NewRefundSeriesRow): Pick<RetryColumns, 'refundedBeforeCents' | 'refundedBeforeAt' | 'lastSentCents'> {
  return {
    ...(row.refundedBeforeCents !== undefined ? { refundedBeforeCents: row.refundedBeforeCents, refundedBeforeAt: date(row.refundedBeforeAt ?? null) } : {}),
    ...(row.lastSentCents !== undefined ? { lastSentCents: row.lastSentCents } : {}),
  };
}

/** A unique violation: another writer inserted the row first. */
const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002';

export function createPrismaRefundRetryStore(delegate: RefundRetryDelegate): RefundRetryStore {
  return {
    async find(provider, providerChargeId, subject) {
      const row = await delegate.findUnique({ where: { provider_providerChargeId_subject: { provider, providerChargeId, subject } } });
      return row ? refundSeriesRowOf(row) : null;
    },
    async findByReference(merchant, reference) {
      const rows = await delegate.findMany({ where: { merchantKind: merchant.kind, merchantId: merchant.id, reference } });
      return rows.map(refundSeriesRowOf);
    },
    async insert(row) {
      try {
        return refundSeriesRowOf(await delegate.create({ data: columnsOf(row) }));
      } catch (error) {
        if (isUniqueViolation(error)) return null;
        throw error;
      }
    },
    async saveIf(row, version) {
      const { count } = await delegate.updateMany({
        where: { id: row.id, version },
        data: { ...columnsOf(row), version: version + 1 },
      });
      return count === 1 ? { ...row, version: version + 1 } : null;
    },
    async due(now, limit) {
      const rows = await delegate.findMany({
        where: { settledAt: null, exhausted: false, nextAt: { lte: now } },
        orderBy: { nextAt: 'asc' },
        take: limit,
      });
      return rows.map(refundSeriesRowOf);
    },
  };
}

/** The one write {@link closeRefundSeries} makes of a host's delegate. */
export interface RefundSeriesCloseDelegate {
  updateMany(args: {
    where: { OR: { id: string; version: number }[] };
    data: { nextAt: null; claimedAt: null; settledHow: string; refusal?: string; settledAt?: Date; version: { increment: number } };
  }): Promise<{ count: number }>;
}

/** What closing writes over a row besides the end itself: a claim it closes lost its answer, and an end already written keeps its instant. */
const closingOf = (row: RefundSeriesRow, at: Date): { refusal?: RefundRefusal; settledAt?: Date } => ({
  ...(row.claimedAt === null ? {} : { refusal: 'UNKNOWN' }),
  ...(row.settledAt === null ? { settledAt: at } : {}),
});

/**
 * Close several series in the caller's transaction, each only at the version it was read (FUT-8058): one statement for
 * all the rows that close alike, which is every row unless one is claimed. False when any of them moved: the others may
 * be written by then, so the caller MUST roll back.
 */
export async function closeRefundSeries(
  delegate: RefundSeriesCloseDelegate,
  rows: readonly RefundSeriesRow[],
  settledHow: RefundSeriesSettlement,
  at: Date,
): Promise<boolean> {
  const alike = new Map<string, { data: ReturnType<typeof closingOf>; rows: RefundSeriesRow[] }>();
  for (const row of rows) {
    const data = closingOf(row, at);
    const key = Object.keys(data).join();
    const group = alike.get(key);
    if (group) group.rows.push(row);
    else alike.set(key, { data, rows: [row] });
  }
  for (const group of alike.values()) {
    const { count } = await delegate.updateMany({
      where: { OR: group.rows.map(({ id, version }) => ({ id, version })) },
      data: { nextAt: null, claimedAt: null, settledHow, ...group.data, version: { increment: 1 } },
    });
    if (count !== group.rows.length) return false;
  }
  return true;
}

/** One SQL statement with its values apart: `texts` has one piece more than `values`, a value going between each two. */
export interface SqlPart {
  texts: string[];
  values: unknown[];
}

/**
 * {@link closeRefundSeries} as one UPDATE for a host that ends the series inside a statement of its own (FUT-8058). Takes
 * at least one row and returns one for each it closed: fewer means one moved, and the caller MUST roll back.
 */
export function closeRefundSeriesSql(rows: readonly RefundSeriesRow[], settledHow: RefundSeriesSettlement, at: Date): SqlPart {
  const instant = at.toISOString();
  const between = rows.slice(1).map(() => ['::int), (', '::text, ']).flat();
  return {
    texts: [
      'UPDATE "payment_refund_retries" SET "next_at" = NULL, "claimed_at" = NULL, ' +
        '"refusal" = CASE WHEN "claimed_at" IS NULL THEN "refusal" ELSE \'UNKNOWN\' END, ' +
        '"version" = "version" + 1, "settled_how" = ',
      ', "settled_at" = COALESCE("settled_at", ',
      '::timestamp(3)), "updated_at" = ',
      '::timestamp(3) WHERE ("id", "version") IN ((',
      '::text, ',
      ...between,
      '::int)) RETURNING 1',
    ],
    values: [settledHow, instant, instant, ...rows.flatMap(({ id, version }) => [id, version])],
  };
}
