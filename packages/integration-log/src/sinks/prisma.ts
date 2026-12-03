/**
 * The database sink — the only sink that can be queried.
 *
 * Writes one `integration_attempts` row and one
 * `integration_attempt_correlations` row per correlation key, in a single
 * nested `create` (one statement round, atomic). It exposes:
 *
 * - `sink` — hand it to `createIntegrationRecorder({ sinks })`; its `reader`
 *   property is the query API.
 * - `reader` — timeline, list and failure summary (`../query`).
 * - `prune(now)` — deletes the rows past their `expiresAt` in BOUNDED
 *   batches: it reads the expiry of the 1,000th oldest expired row (one row,
 *   over the `expires_at` index) and deletes up to it; the correlation rows
 *   go with them by `ON DELETE CASCADE`. At most 100 batches per call, so one
 *   prune never holds a long lock or a huge transaction (rows that share
 *   the boundary's exact millisecond go in the same batch). `done: false` says rows remain; the next scheduled
 *   call takes them. Hourly is plenty: the windows are 24 and 48 hours.
 */
import type { IntegrationLogReader, IntegrationLogSink } from '../core/ports';
import type { IntegrationAttempt } from '../core/types';
import { createPrismaReader } from '../query/prisma-reader';
import type { IntegrationAttemptCreateData, IntegrationLogDelegates, JsonInput } from './prisma-delegates';

export interface PruneOptions {
  /** Rows per delete. Default 1,000. */
  readonly batchSize?: number;
  /** Batches per call. Default 100. */
  readonly maxBatches?: number;
}

export interface PruneResult {
  readonly deleted: number;
  /** False when `maxBatches` ran out with expired rows left. */
  readonly done: boolean;
}

export interface PrismaIntegrationLog {
  readonly sink: IntegrationLogSink & { readonly reader: IntegrationLogReader };
  readonly reader: IntegrationLogReader;
  prune(now?: Date, options?: PruneOptions): Promise<PruneResult>;
}

const DEFAULT_PRUNE_BATCH = 1_000;
const DEFAULT_PRUNE_BATCHES = 100;

export interface PrismaSinkOptions {
  /** Defaults to `integration-log-db`. */
  readonly name?: string;
}

function optional<K extends string, V>(key: K, value: V | undefined | null): Partial<Record<K, V>> {
  return value === undefined || value === null ? {} : ({ [key]: value } as Record<K, V>);
}

/** A redacted body as plain JSON (dates become strings, `undefined` disappears). */
function jsonBody(body: unknown): JsonInput | undefined {
  if (body === undefined || body === null) return undefined;
  try {
    return JSON.parse(JSON.stringify(body)) as JsonInput;
  } catch {
    return String(body);
  }
}

function requestColumns(request: IntegrationAttempt['request']): Partial<IntegrationAttemptCreateData> {
  if (!request) return {};
  return {
    ...optional('requestMethod', request.method),
    ...optional('requestUrl', request.url),
    ...optional('requestHeaders', request.headers && { ...request.headers }),
    ...optional('requestBody', jsonBody(request.body)),
  };
}

function responseColumns(response: IntegrationAttempt['response']): Partial<IntegrationAttemptCreateData> {
  if (!response) return {};
  return {
    ...optional('responseStatus', response.status),
    ...optional('responseHeaders', response.headers && { ...response.headers }),
    ...optional('responseBody', jsonBody(response.body)),
  };
}

function errorColumns(error: IntegrationAttempt['error']): Partial<IntegrationAttemptCreateData> {
  if (!error) return {};
  return {
    errorClass: error.class,
    errorMessage: error.message,
    ...optional('errorCode', error.code),
  };
}

/** The row a record becomes. JSON columns are omitted, never `null`. */
export function attemptToCreateData(record: IntegrationAttempt): IntegrationAttemptCreateData {
  return {
    id: record.id,
    integration: record.integration,
    operation: record.operation,
    direction: record.direction,
    outcome: record.outcome,
    attemptNumber: record.attempt,
    tenantId: record.tenantId,
    correlation: { ...record.correlation },
    ...optional('meta', record.meta && { ...record.meta }),
    startedAt: record.startedAt,
    durationMs: record.durationMs,
    ...requestColumns(record.request),
    ...responseColumns(record.response),
    ...errorColumns(record.error),
    expiresAt: record.expiresAt,
    correlations: {
      create: Object.entries(record.correlation).map(([kind, value]) => ({
        kind,
        value,
        tenantId: record.tenantId,
        startedAt: record.startedAt,
      })),
    },
  };
}

function positiveInt(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isInteger(value) && value > 0 ? value : fallback;
}

async function pruneBatches(delegates: IntegrationLogDelegates, now: Date, options: PruneOptions): Promise<PruneResult> {
  const batchSize = positiveInt(options.batchSize, DEFAULT_PRUNE_BATCH);
  const step = async (batchesLeft: number, deleted: number): Promise<PruneResult> => {
    if (batchesLeft === 0) return { deleted, done: false };
    const [boundary] = await delegates.attempts.findMany({
      where: { expiresAt: { lte: now } },
      orderBy: [{ expiresAt: 'asc' }],
      skip: batchSize - 1,
      take: 1,
    });
    // Fewer than a batch left: delete them all and stop.
    const { count } = await delegates.attempts.deleteMany({ where: { expiresAt: { lte: boundary?.expiresAt ?? now } } });
    if (!boundary) return { deleted: deleted + count, done: true };
    return step(batchesLeft - 1, deleted + count);
  };
  return step(positiveInt(options.maxBatches, DEFAULT_PRUNE_BATCHES), 0);
}

export function createPrismaIntegrationLog(
  delegates: IntegrationLogDelegates,
  options: PrismaSinkOptions = {},
): PrismaIntegrationLog {
  const reader = createPrismaReader(delegates);
  const sink = {
    name: options.name ?? 'integration-log-db',
    reader,
    async write(record: IntegrationAttempt): Promise<void> {
      await delegates.attempts.create({ data: attemptToCreateData(record) });
    },
  };
  return {
    sink,
    reader,
    prune: (now = new Date(), options = {}) => pruneBatches(delegates, now, options),
  };
}
