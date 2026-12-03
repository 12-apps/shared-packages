/**
 * Pure helpers: the window, the group key, the request/response text and the
 * support block. No React, no copy: what a person reads comes from the
 * messages pack, and these only arrange record data.
 */
import type {
  AttemptOutcome,
  AttemptRequest,
  AttemptResponse,
  CorrelationRef,
  HeaderMap,
  IntegrationAttempt,
} from '@12-apps/integration-log';
import type { FailureGroup, SummaryWindow } from '@12-apps/integration-log/query';

/** The windows the screen offers. Failures are kept 48 h, so 48 is the widest that can hold rows. */
export const WINDOW_HOURS = [1, 24, 48] as const;
export type WindowHours = (typeof WINDOW_HOURS)[number];

/** The outcomes a failure group is made of: every one but `ok`. */
export const FAILURE_OUTCOMES: readonly AttemptOutcome[] = ['failure', 'timeout', 'refused'];

const HOUR_MS = 60 * 60 * 1000;

export function windowRange(hours: WindowHours, now: Date): SummaryWindow {
  return { from: new Date(now.getTime() - hours * HOUR_MS), to: now };
}

/** A stable key for one failure group: integration + operation + error class. */
export function groupKey(group: Pick<FailureGroup, 'integration' | 'operation' | 'errorClass'>): string {
  return JSON.stringify([group.integration, group.operation, group.errorClass]);
}

/** True when an attempt belongs to the group (the reader groups by these three). */
export function belongsToGroup(attempt: IntegrationAttempt, group: FailureGroup): boolean {
  return (
    attempt.integration === group.integration &&
    attempt.operation === group.operation &&
    (attempt.error?.class ?? null) === group.errorClass
  );
}

/** The attempt's correlation ids as timeline refs, in the order they were recorded. */
export function correlationRefs(attempt: IntegrationAttempt): CorrelationRef[] {
  return Object.entries(attempt.correlation).map(([kind, value]) => ({ kind, value }));
}

/** A body as the operator reads it: JSON pretty-printed, text as is, absent as null. */
export function bodyText(body: unknown): string | null {
  if (body === undefined || body === null || body === '') return null;
  if (typeof body === 'string') {
    try {
      return JSON.stringify(JSON.parse(body), null, 2);
    } catch {
      return body;
    }
  }
  return JSON.stringify(body, null, 2);
}

function headerLines(headers: HeaderMap | undefined): string[] {
  return Object.entries(headers ?? {}).map(([name, value]) => `${name}: ${value}`);
}

/** The request head (method, URL, headers), or null when nothing was recorded. */
export function requestHead(request: AttemptRequest | undefined): string | null {
  if (!request) return null;
  const start = [request.method, request.url].filter(Boolean).join(' ');
  const lines = [start, ...headerLines(request.headers)].filter((line) => line !== '');
  return lines.length > 0 ? lines.join('\n') : null;
}

/** The response headers, or null. The status line is copy and is drawn by the view. */
export function responseHead(response: AttemptResponse | undefined): string | null {
  const lines = headerLines(response?.headers);
  return lines.length > 0 ? lines.join('\n') : null;
}

function supportLines(attempt: IntegrationAttempt, tenantName: string | undefined): string[] {
  const lines = [
    `integration: ${attempt.integration}`,
    `operation: ${attempt.operation}`,
    `direction: ${attempt.direction}`,
    `outcome: ${attempt.outcome}`,
    `attempt: ${attempt.attempt}`,
    `id: ${attempt.id}`,
    `startedAt: ${attempt.startedAt.toISOString()}`,
    `durationMs: ${attempt.durationMs}`,
  ];
  if (attempt.tenantId) lines.push(`tenant: ${attempt.tenantId}${tenantName ? ` (${tenantName})` : ''}`);
  for (const ref of correlationRefs(attempt)) lines.push(`correlation.${ref.kind}: ${ref.value}`);
  if (attempt.error) {
    const code = attempt.error.code ? ` [${attempt.error.code}]` : '';
    lines.push(`error: ${attempt.error.class}${code} ${attempt.error.message}`);
  }
  for (const [key, value] of Object.entries(attempt.meta ?? {})) lines.push(`meta.${key}: ${String(value)}`);
  return lines;
}

/**
 * What "copy for support" puts on the clipboard: the attempt's identity, its
 * correlation ids and its REDACTED exchange (the record is redacted before any
 * sink sees it, so nothing here can leak more than the screen shows).
 */
export function supportText(attempt: IntegrationAttempt, tenantName?: string): string {
  const sections = [supportLines(attempt, tenantName).join('\n')];
  const request = [requestHead(attempt.request), bodyText(attempt.request?.body)].filter(Boolean);
  if (request.length > 0) sections.push(`--- request\n${request.join('\n\n')}`);
  const status = attempt.response?.status;
  const response = [
    status === undefined ? null : `status: ${status}`,
    responseHead(attempt.response),
    bodyText(attempt.response?.body),
  ].filter(Boolean);
  if (response.length > 0) sections.push(`--- response\n${response.join('\n\n')}`);
  return sections.join('\n\n');
}
