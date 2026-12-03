/**
 * The Sentry sink — failures become Sentry events.
 *
 * It takes a Sentry-LIKE client rather than importing an SDK: anything with
 * `captureMessage(message, context)` in the shape `@sentry/node` and
 * `@sentry/browser` accept (`level`, `tags`, `contexts`, `fingerprint`). The
 * host passes its initialized SDK, or a throttled wrapper around it — rate
 * limiting is the host's, since only the host knows its quota.
 *
 * - Only non-`ok` attempts are sent unless `include: 'all'`.
 * - Correlation ids become tags (`correlation.<kind>`), so an event is found
 *   by the id support was given; the integration, operation, outcome and
 *   error class are tags too.
 * - The redacted exchange is attached as the `integration_attempt` context.
 * - The fingerprint groups by integration + operation + error class, the
 *   same grouping as the failure summary.
 *
 * Not queryable: Sentry is searched in Sentry.
 */
import type { IntegrationLogSink } from '../core/ports';
import type { IntegrationAttempt } from '../core/types';

export interface SentryCaptureContext {
  level: 'error' | 'warning' | 'info';
  tags: Record<string, string>;
  contexts: Record<string, Record<string, unknown>>;
  fingerprint: string[];
}

export interface SentryLikeClient {
  captureMessage(message: string, context: SentryCaptureContext): unknown;
}

export interface SentrySinkOptions {
  readonly client: SentryLikeClient;
  /** `failures` (default) or `all`. */
  readonly include?: 'failures' | 'all';
  /** Defaults to `integration-log-sentry`. */
  readonly name?: string;
}

/** Sentry refuses tag values over 200 characters. */
const MAX_TAG = 200;

function tag(value: string): string {
  return value.length > MAX_TAG ? value.slice(0, MAX_TAG) : value;
}

export function sentryContextFor(record: IntegrationAttempt): SentryCaptureContext {
  const tags: Record<string, string> = {
    'integration.name': tag(record.integration),
    'integration.operation': tag(record.operation),
    'integration.outcome': record.outcome,
    'integration.direction': record.direction,
    'integration.attempt': String(record.attempt),
  };
  if (record.error) tags['integration.error_class'] = tag(record.error.class);
  if (record.tenantId) tags['integration.tenant'] = tag(record.tenantId);
  for (const [kind, value] of Object.entries(record.correlation)) tags[`correlation.${kind}`] = tag(value);
  return {
    level: record.outcome === 'ok' ? 'info' : 'error',
    tags,
    contexts: {
      integration_attempt: {
        id: record.id,
        startedAt: record.startedAt.toISOString(),
        durationMs: record.durationMs,
        ...(record.request ? { request: record.request } : {}),
        ...(record.response ? { response: record.response } : {}),
        ...(record.error ? { error: record.error } : {}),
      },
    },
    fingerprint: ['integration-log', record.integration, record.operation, record.error?.class ?? record.outcome],
  };
}

export function sentryMessageFor(record: IntegrationAttempt): string {
  const reason = record.error ? `${record.error.class}: ${record.error.message}` : record.outcome;
  return `${record.integration} ${record.operation} ${record.outcome} — ${reason}`;
}

export function createSentrySink(options: SentrySinkOptions): IntegrationLogSink {
  const include = options.include ?? 'failures';
  return {
    name: options.name ?? 'integration-log-sentry',
    write(record) {
      if (include === 'failures' && record.outcome === 'ok') return;
      options.client.captureMessage(sentryMessageFor(record), sentryContextFor(record));
    },
  };
}
