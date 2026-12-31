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

interface RetryRow extends RetryColumns {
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
      | { settledAt: null; exhausted: false; nextAt: { lte: Date }; settledHow?: null | { in: string[] } };
    orderBy?: { nextAt: 'asc' | 'desc' };
    take?: number;
  }): Promise<RetryRow[]>;
  create(args: { data: RetryColumns }): Promise<RetryRow>;
  updateMany(args: { where: { id: string; version: number }; data: RetryColumns & { version: number } }): Promise<{ count: number }>;
}

const iso = (date: Date | null): string | null => (date ? date.toISOString() : null);
const date = (value: string | null): Date | null => (value ? new Date(value) : null);

/**
 * A row settled with a `nextAt` (money back, the host still to be told, FUT-8466) is kept as an UNSETTLED one with
 * its `settled_how`, dated by `claimed_at`: the due index holds unsettled rows only, and a release that does not
 * know it takes it for an attempt whose process died, which it reads back. The row is given back as settled; one
 * such a release left with no claim is dated by its `nextAt`. A live row never carries a `settled_how`.
 */
const keptOpen = (row: NewRefundSeriesRow): boolean => row.settledAt !== null && row.nextAt !== null;
const MONEY_BACK: readonly string[] = ['REFUNDED', 'ADOPTED'];
const paidOpen = (row: RetryRow): boolean => row.settledAt === null && row.nextAt !== null && row.settledHow !== null && MONEY_BACK.includes(row.settledHow);
/** What tells the two kinds of due row apart in the table, where both are unsettled. */
const DUE_KIND = { OWED: { settledHow: null }, UNTOLD: { settledHow: { in: [...MONEY_BACK] } } };

/** The two instants of the row as they are stored. */
const storedInstants = (row: NewRefundSeriesRow) =>
  keptOpen(row) ? { settledAt: null, claimedAt: date(row.settledAt) } : { settledAt: date(row.settledAt), claimedAt: date(row.claimedAt) };

/** The two instants of a stored row as they are read. */
const readInstants = (row: RetryRow) =>
  paidOpen(row) ? { settledAt: iso(row.claimedAt ?? row.nextAt), claimedAt: null } : { settledAt: iso(row.settledAt), claimedAt: iso(row.claimedAt) };

function toRow(row: RetryRow): RefundSeriesRow {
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
    exhausted: row.exhausted,
    refusal: row.refusal as RefundRefusal | null,
    reported: row.reported,
    ...readInstants(row),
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
    exhausted: row.exhausted,
    refusal: row.refusal,
    reported: row.reported,
    ...storedInstants(row),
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
      return row ? toRow(row) : null;
    },
    async findByReference(merchant, reference) {
      const rows = await delegate.findMany({ where: { merchantKind: merchant.kind, merchantId: merchant.id, reference } });
      return rows.map(toRow);
    },
    async insert(row) {
      try {
        return toRow(await delegate.create({ data: columnsOf(row) }));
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
    async due(now, limit, only) {
      const rows = await delegate.findMany({
        where: { settledAt: null, exhausted: false, nextAt: { lte: now }, ...(only ? DUE_KIND[only] : {}) },
        orderBy: { nextAt: only === 'UNTOLD' ? 'desc' : 'asc' },
        take: limit,
      });
      return rows.map(toRow);
    },
  };
}
