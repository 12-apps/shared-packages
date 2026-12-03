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
 * - The redacted exchange is attached as the `integration_attempt` context,
 *   flat, with bodies and headers as strings (Sentry flattens past depth 3).
 * - Tag keys are cut to Sentry's 32 characters.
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

/** Sentry refuses tag values over 200 characters and tag keys over 32. */
const MAX_TAG = 200;
const MAX_TAG_KEY = 32;
/** One body, as a string in the context: Sentry flattens objects past depth 3. */
const MAX_CONTEXT_BODY = 8 * 1024;

function tag(value: string): string {
  return value.length > MAX_TAG ? value.slice(0, MAX_TAG) : value;
}

function tagKey(key: string): string {
  return key.slice(0, MAX_TAG_KEY);
}

function asText(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > MAX_CONTEXT_BODY ? `${text.slice(0, MAX_CONTEXT_BODY)}…[truncated]` : text;
}

function defined(entries: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(entries).filter(([, value]) => value !== undefined));
}

/** A flat context (depth 1): bodies and headers as strings, so Sentry keeps them whole. */
function attemptContext(record: IntegrationAttempt): Record<string, unknown> {
  const request = record.request ?? {};
  const response = record.response ?? {};
  const error: Partial<NonNullable<IntegrationAttempt['error']>> = record.error ?? {};
  return defined({
    id: record.id,
    startedAt: record.startedAt.toISOString(),
    durationMs: record.durationMs,
    method: request.method,
    url: request.url,
    status: response.status,
    errorClass: error.class,
    errorMessage: error.message,
    errorCode: error.code,
    requestHeaders: asText(request.headers),
    requestBody: asText(request.body),
    responseHeaders: asText(response.headers),
    responseBody: asText(response.body),
    meta: asText(record.meta),
  });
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
  for (const [kind, value] of Object.entries(record.correlation)) tags[tagKey(`correlation.${kind}`)] = tag(value);
  return {
    level: record.outcome === 'ok' ? 'info' : 'error',
    tags,
    contexts: { integration_attempt: attemptContext(record) },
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
    // Awaited, so a client that rejects (an async or throttled wrapper) is
    // counted as a failed write — never as written, never left unhandled.
    async write(record) {
      if (include === 'failures' && record.outcome === 'ok') return;
      await options.client.captureMessage(sentryMessageFor(record), sentryContextFor(record));
    },
  };
}
