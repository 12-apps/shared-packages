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
 * - `prune(now)` — deletes every row past its `expiresAt`: ONE statement over
 *   the `expires_at` index; the correlation rows go with it by the foreign
 *   key's `ON DELETE CASCADE`. The host schedules it (hourly is plenty: the
 *   windows are 24 and 48 hours).
 */
import type { IntegrationLogReader, IntegrationLogSink } from '../core/ports';
import type { IntegrationAttempt } from '../core/types';
import { createPrismaReader } from '../query/prisma-reader';
import type { IntegrationAttemptCreateData, IntegrationLogDelegates, JsonInput } from './prisma-delegates';

export interface PrismaIntegrationLog {
  readonly sink: IntegrationLogSink & { readonly reader: IntegrationLogReader };
  readonly reader: IntegrationLogReader;
  prune(now?: Date): Promise<{ deleted: number }>;
}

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
        startedAt: record.startedAt,
      })),
    },
  };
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
    async prune(now = new Date()) {
      const { count } = await delegates.attempts.deleteMany({ where: { expiresAt: { lte: now } } });
      return { deleted: count };
    },
  };
}
