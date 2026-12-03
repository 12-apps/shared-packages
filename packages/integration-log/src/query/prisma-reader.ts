/**
 * The read side over the database sink's two tables.
 *
 * Every query is bounded and index-backed:
 *
 * - `timeline` reads `integration_attempt_correlations` by `(kind, value)`
 *   in `started_at` order — a range scan of that one index, stopped by the
 *   limit — and joins each hit to its attempt by primary key.
 * - `list` is keyset-paginated on `(started_at, id)` descending, so page N
 *   costs what page 1 costs; the page size is capped.
 * - `failureSummary` refuses a window wider than 7 days (retention is 48
 *   hours by default, so that is every failure kept) and returns at most
 *   200 groups.
 */
import type {
  AttemptFilters,
  AttemptPage,
  FailureGroup,
  IntegrationLogReader,
  ListOptions,
  SummaryWindow,
  Timeline,
} from '../core/ports';
import {
  MAX_PAGE_SIZE,
  MAX_SUMMARY_GROUPS,
  MAX_SUMMARY_WINDOW_MS,
  MAX_TIMELINE_LIMIT,
} from '../core/ports';
import type { CorrelationRef, IntegrationAttempt } from '../core/types';
import type { IntegrationAttemptWhere, IntegrationLogDelegates } from '../sinks/prisma-delegates';
import { rowToAttempt } from '../sinks/prisma-delegates';

/** A query the reader refuses: a bad cursor, window or correlation. */
export class IntegrationLogQueryError extends Error {
  override readonly name = 'IntegrationLogQueryError';
}

const DEFAULT_TIMELINE_LIMIT = 200;
const DEFAULT_PAGE_SIZE = 50;
const DEFAULT_SUMMARY_GROUPS = 50;

function bounded(requested: number | undefined, fallback: number, max: number): number {
  if (requested === undefined) return fallback;
  if (!Number.isInteger(requested) || requested < 1) {
    throw new IntegrationLogQueryError(`limit must be a positive integer, got ${String(requested)}`);
  }
  return Math.min(requested, max);
}

/** The timeline order: start, then attempt number, then id — stable across integrations. */
export function compareTimeline(a: IntegrationAttempt, b: IntegrationAttempt): number {
  return (
    a.startedAt.getTime() - b.startedAt.getTime() ||
    a.attempt - b.attempt ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/** Opaque to callers: `<startedAt ms>_<id>` of the last item of a page. */
export function encodeCursor(item: Pick<IntegrationAttempt, 'startedAt' | 'id'>): string {
  return `${item.startedAt.getTime()}_${item.id}`;
}

export function decodeCursor(cursor: string): { startedAt: Date; id: string } {
  const at = cursor.indexOf('_');
  const ms = Number(cursor.slice(0, at));
  const id = cursor.slice(at + 1);
  if (at <= 0 || !Number.isSafeInteger(ms) || id === '') {
    throw new IntegrationLogQueryError('invalid cursor');
  }
  return { startedAt: new Date(ms), id };
}

function filterWhere(filters: AttemptFilters): IntegrationAttemptWhere {
  const outcome = filters.outcome;
  const range = {
    ...(filters.from ? { gte: filters.from } : {}),
    ...(filters.to ? { lt: filters.to } : {}),
  };
  return {
    ...(filters.integration !== undefined ? { integration: filters.integration } : {}),
    ...(filters.operation !== undefined ? { operation: filters.operation } : {}),
    ...(typeof outcome === 'string' ? { outcome } : {}),
    ...(Array.isArray(outcome) ? { outcome: { in: [...outcome] } } : {}),
    ...(filters.tenantId !== undefined ? { tenantId: filters.tenantId } : {}),
    ...(Object.keys(range).length > 0 ? { startedAt: range } : {}),
  };
}

function checkWindow(window: SummaryWindow): void {
  const span = window.to.getTime() - window.from.getTime();
  if (!(span > 0)) throw new IntegrationLogQueryError('window.to must be after window.from');
  if (span > MAX_SUMMARY_WINDOW_MS) {
    throw new IntegrationLogQueryError(`window is wider than ${MAX_SUMMARY_WINDOW_MS} ms`);
  }
}

function checkCorrelation(correlation: CorrelationRef): void {
  if (!correlation.kind || !correlation.value) {
    throw new IntegrationLogQueryError('a timeline needs a correlation kind and value');
  }
}

export function createPrismaReader(delegates: IntegrationLogDelegates): IntegrationLogReader {
  return {
    async timeline(correlation, options = {}): Promise<Timeline> {
      checkCorrelation(correlation);
      const limit = bounded(options.limit, DEFAULT_TIMELINE_LIMIT, MAX_TIMELINE_LIMIT);
      const rows = await delegates.correlations.findMany({
        where: { kind: correlation.kind, value: correlation.value },
        orderBy: [{ startedAt: 'asc' }, { attemptId: 'asc' }],
        take: limit + 1,
        include: { attempt: true },
      });
      const attempts = rows.slice(0, limit).map((row) => rowToAttempt(row.attempt)).sort(compareTimeline);
      return { correlation, attempts, truncated: rows.length > limit };
    },

    async list(filters = {}, options: ListOptions = {}): Promise<AttemptPage> {
      const limit = bounded(options.limit, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
      const where = filterWhere(filters);
      if (options.cursor) {
        const after = decodeCursor(options.cursor);
        where.AND = [
          {
            OR: [
              { startedAt: { lt: after.startedAt } },
              { startedAt: after.startedAt, id: { lt: after.id } },
            ],
          },
        ];
      }
      const rows = await delegates.attempts.findMany({
        where,
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const items = rows.slice(0, limit).map(rowToAttempt);
      const last = items[items.length - 1];
      return { items, nextCursor: rows.length > limit && last ? encodeCursor(last) : null };
    },

    async failureSummary(window, filters = {}, options = {}): Promise<readonly FailureGroup[]> {
      checkWindow(window);
      const limit = bounded(options.limit, DEFAULT_SUMMARY_GROUPS, MAX_SUMMARY_GROUPS);
      const rows = await delegates.attempts.groupBy({
        by: ['integration', 'operation', 'errorClass'],
        where: {
          ...filterWhere({ ...filters, from: window.from, to: window.to }),
          outcome: { not: 'ok' },
        },
        _count: { _all: true },
        _max: { startedAt: true },
        orderBy: [{ _max: { startedAt: 'desc' } }],
        take: limit,
      });
      return rows
        .map((row) => ({
          integration: row.integration,
          operation: row.operation,
          errorClass: row.errorClass,
          count: row._count._all,
          lastSeen: row._max.startedAt ?? window.from,
        }))
        .sort((a, b) => b.lastSeen.getTime() - a.lastSeen.getTime() || b.count - a.count);
    },
  };
}
