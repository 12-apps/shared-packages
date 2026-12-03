/**
 * An in-memory stand-in for the two Prisma delegates, implementing exactly
 * the query shapes the sink and the reader emit — equality, `in`, `not`,
 * date ranges, `AND`/`OR`, ordering, `take`, `groupBy` and the cascading
 * delete — so the reader's logic is tested without a database. The SQL half
 * (indexes, cascade, checks) is `tests/integration/schema.test.ts`, on PGlite.
 */
import type {
  IntegrationAttemptCorrelationWhere,
  IntegrationAttemptCreateData,
  IntegrationAttemptGroupRow,
  IntegrationAttemptRow,
  IntegrationAttemptWhere,
  IntegrationLogDelegates,
} from '../../sinks/prisma-delegates';

interface CorrelationRow {
  attemptId: string;
  kind: string;
  value: string;
  tenantId: string | null;
  startedAt: Date;
}

type Comparable = string | number | Date | null;

function cmp(a: Comparable, b: Comparable): number {
  const left = a instanceof Date ? a.getTime() : a;
  const right = b instanceof Date ? b.getTime() : b;
  if (left === right) return 0;
  if (left === null) return -1;
  if (right === null) return 1;
  return left < right ? -1 : 1;
}

function matchesCondition(value: Comparable, condition: unknown): boolean {
  if (condition instanceof Date || typeof condition !== 'object' || condition === null) {
    return cmp(value, condition as Comparable) === 0;
  }
  const ops = condition as Record<string, unknown>;
  if ('gt' in ops && cmp(value, ops.gt as Comparable) <= 0) return false;
  if ('in' in ops && !(ops.in as Comparable[]).includes(value)) return false;
  if ('not' in ops && cmp(value, ops.not as Comparable) === 0) return false;
  if ('gte' in ops && cmp(value, ops.gte as Comparable) < 0) return false;
  if ('lt' in ops && cmp(value, ops.lt as Comparable) >= 0) return false;
  if ('lte' in ops && cmp(value, ops.lte as Comparable) > 0) return false;
  return true;
}

function matchesWhere(row: IntegrationAttemptRow, where: IntegrationAttemptWhere): boolean {
  for (const [key, condition] of Object.entries(where)) {
    if (condition === undefined) continue;
    if (key === 'AND' && !(condition as IntegrationAttemptWhere[]).every((part) => matchesWhere(row, part))) return false;
    if (key === 'OR' && !(condition as IntegrationAttemptWhere[]).some((part) => matchesWhere(row, part))) return false;
    if (key === 'AND' || key === 'OR') continue;
    if (!matchesCondition(row[key as keyof IntegrationAttemptRow] as Comparable, condition)) return false;
  }
  return true;
}

/** The correlation `where`: equality on kind/value/tenant, and the cursor's `OR` of keyset conditions. */
function matchesCorrelation(row: CorrelationRow, where: IntegrationAttemptCorrelationWhere): boolean {
  if (row.kind !== where.kind || row.value !== where.value) return false;
  if (where.tenantId !== undefined && row.tenantId !== where.tenantId) return false;
  if (!where.OR) return true;
  return where.OR.some((condition) =>
    Object.entries(condition).every(([key, expected]) =>
      matchesCondition(row[key as keyof CorrelationRow] as Comparable, expected),
    ),
  );
}

function sortBy<T>(rows: T[], orderBy: Record<string, 'asc' | 'desc'>[]): T[] {
  return [...rows].sort((a, b) => {
    for (const clause of orderBy) {
      const [field, direction] = Object.entries(clause)[0] as [string, 'asc' | 'desc'];
      const order = cmp((a as Record<string, Comparable>)[field] ?? null, (b as Record<string, Comparable>)[field] ?? null);
      if (order !== 0) return direction === 'asc' ? order : -order;
    }
    return 0;
  });
}

interface FakeDelegates extends IntegrationLogDelegates {
  readonly rows: IntegrationAttemptRow[];
  readonly correlationRows: CorrelationRow[];
  readonly calls: { method: string; args: unknown }[];
}

export function createFakeDelegates(): FakeDelegates {
  const rows: IntegrationAttemptRow[] = [];
  const correlationRows: CorrelationRow[] = [];
  const calls: { method: string; args: unknown }[] = [];

  function toRow(data: IntegrationAttemptCreateData): IntegrationAttemptRow {
    return {
      id: data.id,
      integration: data.integration,
      operation: data.operation,
      direction: data.direction,
      outcome: data.outcome,
      attemptNumber: data.attemptNumber,
      tenantId: data.tenantId,
      correlation: data.correlation,
      meta: data.meta ?? null,
      startedAt: data.startedAt,
      durationMs: data.durationMs,
      requestMethod: data.requestMethod ?? null,
      requestUrl: data.requestUrl ?? null,
      requestHeaders: data.requestHeaders ?? null,
      requestBody: data.requestBody ?? null,
      responseStatus: data.responseStatus ?? null,
      responseHeaders: data.responseHeaders ?? null,
      responseBody: data.responseBody ?? null,
      errorClass: data.errorClass ?? null,
      errorMessage: data.errorMessage ?? null,
      errorCode: data.errorCode ?? null,
      expiresAt: data.expiresAt,
    };
  }

  return {
    rows,
    correlationRows,
    calls,
    attempts: {
      async create({ data }) {
        calls.push({ method: 'attempts.create', args: data });
        if (rows.some((row) => row.id === data.id)) throw new Error('unique constraint: id');
        rows.push(toRow(data));
        for (const correlation of data.correlations.create) correlationRows.push({ attemptId: data.id, ...correlation });
        return {};
      },
      async findMany({ where, orderBy, take, skip = 0 }) {
        calls.push({ method: 'attempts.findMany', args: { where, orderBy, take, skip } });
        const sorted = sortBy(rows.filter((row) => matchesWhere(row, where)), orderBy as Record<string, 'asc' | 'desc'>[]);
        return sorted.slice(skip, skip + take);
      },
      async groupBy({ where, take }) {
        calls.push({ method: 'attempts.groupBy', args: { where, take } });
        const groups = new Map<string, IntegrationAttemptGroupRow>();
        for (const row of rows.filter((candidate) => matchesWhere(candidate, where))) {
          const key = JSON.stringify([row.integration, row.operation, row.errorClass, row.outcome]);
          const group = groups.get(key) ?? {
            integration: row.integration,
            operation: row.operation,
            errorClass: row.errorClass,
            outcome: row.outcome,
            _count: { _all: 0 },
            _max: { startedAt: null },
          };
          group._count._all += 1;
          if (!group._max.startedAt || row.startedAt > group._max.startedAt) group._max.startedAt = row.startedAt;
          groups.set(key, group);
        }
        return [...groups.values()]
          .sort((a, b) => cmp(b._max.startedAt, a._max.startedAt))
          .slice(0, take);
      },
      async deleteMany({ where }) {
        calls.push({ method: 'attempts.deleteMany', args: where });
        const doomed = new Set(rows.filter((row) => matchesWhere(row, where)).map((row) => row.id));
        for (let index = rows.length - 1; index >= 0; index -= 1) {
          if (doomed.has(rows[index]!.id)) rows.splice(index, 1);
        }
        // ON DELETE CASCADE.
        for (let index = correlationRows.length - 1; index >= 0; index -= 1) {
          if (doomed.has(correlationRows[index]!.attemptId)) correlationRows.splice(index, 1);
        }
        return { count: doomed.size };
      },
    },
    correlations: {
      async findMany({ where, orderBy, take }) {
        calls.push({ method: 'correlations.findMany', args: { where, orderBy, take } });
        const hits = correlationRows.filter((row) => matchesCorrelation(row, where));
        return sortBy(hits, orderBy as Record<string, 'asc' | 'desc'>[])
          .slice(0, take)
          .map((hit) => ({
            attemptId: hit.attemptId,
            startedAt: hit.startedAt,
            attempt: rows.find((row) => row.id === hit.attemptId)!,
          }));
      },
    },
  };
}
