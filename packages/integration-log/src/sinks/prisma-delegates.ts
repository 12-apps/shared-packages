/**
 * The slice of the host's generated Prisma client this package uses, typed
 * structurally so the package never imports a generated client. The host
 * passes `prisma.integrationAttempt` and `prisma.integrationAttemptCorrelation`
 * — the delegates of the models in `prisma/integration-log.prisma`, which the
 * host copies into its schema.
 */
import type { IntegrationAttempt } from '../core/types';

/** One `integration_attempts` row, as Prisma returns it. */
export interface IntegrationAttemptRow {
  id: string;
  integration: string;
  operation: string;
  direction: string;
  outcome: string;
  attemptNumber: number;
  tenantId: string | null;
  correlation: unknown;
  meta: unknown;
  startedAt: Date;
  durationMs: number;
  requestMethod: string | null;
  requestUrl: string | null;
  requestHeaders: unknown;
  requestBody: unknown;
  responseStatus: number | null;
  responseHeaders: unknown;
  responseBody: unknown;
  errorClass: string | null;
  errorMessage: string | null;
  errorCode: string | null;
  expiresAt: Date;
}

/** A value Prisma accepts for a JSON column (its `InputJsonValue`, structurally). */
export type JsonInput =
  | string
  | number
  | boolean
  | { readonly [key: string]: JsonInput | null }
  | readonly (JsonInput | null)[];

/** What `create` is given. JSON columns are omitted, never `null`, when empty. */
export interface IntegrationAttemptCreateData {
  id: string;
  integration: string;
  operation: string;
  direction: string;
  outcome: string;
  attemptNumber: number;
  tenantId: string | null;
  correlation: Record<string, string>;
  meta?: Record<string, string | number | boolean | null>;
  startedAt: Date;
  durationMs: number;
  requestMethod?: string;
  requestUrl?: string;
  requestHeaders?: Record<string, string>;
  requestBody?: JsonInput;
  responseStatus?: number;
  responseHeaders?: Record<string, string>;
  responseBody?: JsonInput;
  errorClass?: string;
  errorMessage?: string;
  errorCode?: string;
  expiresAt: Date;
  correlations: { create: { kind: string; value: string; tenantId: string | null; startedAt: Date }[] };
}

type Range = { gte?: Date; lt?: Date; lte?: Date };

export interface IntegrationAttemptWhere {
  integration?: string;
  operation?: string;
  outcome?: string | { in: string[] } | { not: string };
  tenantId?: string;
  startedAt?: Range | Date;
  id?: { lt: string };
  expiresAt?: { lte: Date };
  AND?: IntegrationAttemptWhere[];
  OR?: IntegrationAttemptWhere[];
}

export interface IntegrationAttemptGroupRow {
  integration: string;
  operation: string;
  errorClass: string | null;
  outcome: string;
  _count: { _all: number };
  _max: { startedAt: Date | null };
}

type Order = 'asc' | 'desc';

export interface IntegrationAttemptDelegate {
  create(args: { data: IntegrationAttemptCreateData }): Promise<unknown>;
  findMany(args: {
    where: IntegrationAttemptWhere;
    orderBy: ({ startedAt: Order } | { id: Order } | { expiresAt: Order })[];
    take: number;
    skip?: number;
  }): Promise<IntegrationAttemptRow[]>;
  groupBy(args: {
    by: ['integration', 'operation', 'errorClass', 'outcome'];
    where: IntegrationAttemptWhere;
    _count: { _all: true };
    _max: { startedAt: true };
    orderBy: { _max: { startedAt: 'desc' } }[];
    take: number;
  }): Promise<IntegrationAttemptGroupRow[]>;
  deleteMany(args: { where: IntegrationAttemptWhere }): Promise<{ count: number }>;
}

/** The keyset condition past a timeline cursor, in the page's direction. */
export type CorrelationAfter =
  | { startedAt: { gt: Date } }
  | { startedAt: { lt: Date } }
  | { startedAt: Date; attemptId: { gt: string } }
  | { startedAt: Date; attemptId: { lt: string } };

export interface IntegrationAttemptCorrelationWhere {
  kind: string;
  value: string;
  tenantId?: string;
  OR?: CorrelationAfter[];
}

export interface IntegrationAttemptCorrelationDelegate {
  findMany(args: {
    where: IntegrationAttemptCorrelationWhere;
    orderBy: ({ startedAt: Order } | { attemptId: Order })[];
    take: number;
    include: { attempt: true };
  }): Promise<{ attemptId: string; startedAt: Date; attempt: IntegrationAttemptRow }[]>;
}

export interface IntegrationLogDelegates {
  readonly attempts: IntegrationAttemptDelegate;
  readonly correlations: IntegrationAttemptCorrelationDelegate;
}

function headerMap(value: unknown): Record<string, string> | undefined {
  if (value === null || value === undefined || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const output: Record<string, string> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) output[key] = String(item);
  return output;
}

function metaOfRow(value: unknown): IntegrationAttempt['meta'] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return value as IntegrationAttempt['meta'];
}

function present<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

function requestOfRow(row: IntegrationAttemptRow): IntegrationAttempt['request'] {
  const headers = headerMap(row.requestHeaders);
  const request = {
    ...(present(row.requestMethod) ? { method: row.requestMethod } : {}),
    ...(present(row.requestUrl) ? { url: row.requestUrl } : {}),
    ...(headers ? { headers } : {}),
    ...(present(row.requestBody) ? { body: row.requestBody } : {}),
  };
  return Object.keys(request).length > 0 ? request : undefined;
}

function responseOfRow(row: IntegrationAttemptRow): IntegrationAttempt['response'] {
  const headers = headerMap(row.responseHeaders);
  const response = {
    ...(present(row.responseStatus) ? { status: row.responseStatus } : {}),
    ...(headers ? { headers } : {}),
    ...(present(row.responseBody) ? { body: row.responseBody } : {}),
  };
  return Object.keys(response).length > 0 ? response : undefined;
}

function errorOfRow(row: IntegrationAttemptRow): IntegrationAttempt['error'] {
  if (!present(row.errorClass)) return undefined;
  return {
    class: row.errorClass,
    message: row.errorMessage ?? '',
    ...(present(row.errorCode) ? { code: row.errorCode } : {}),
  };
}

/** A stored row back into the record shape sinks were given. */
export function rowToAttempt(row: IntegrationAttemptRow): IntegrationAttempt {
  const request = requestOfRow(row);
  const response = responseOfRow(row);
  const error = errorOfRow(row);
  const meta = metaOfRow(row.meta);
  return {
    id: row.id,
    integration: row.integration,
    operation: row.operation,
    correlation: headerMap(row.correlation) ?? {},
    tenantId: row.tenantId,
    attempt: row.attemptNumber,
    direction: row.direction as IntegrationAttempt['direction'],
    startedAt: row.startedAt,
    durationMs: row.durationMs,
    outcome: row.outcome as IntegrationAttempt['outcome'],
    ...(request ? { request } : {}),
    ...(response ? { response } : {}),
    ...(error ? { error } : {}),
    ...(meta ? { meta } : {}),
    expiresAt: row.expiresAt,
  };
}
