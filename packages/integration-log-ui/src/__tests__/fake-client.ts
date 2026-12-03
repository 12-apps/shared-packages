/**
 * Hand-written client fake (the payments-frontend doctrine, no msw): every
 * method rejects loudly unless a test scripts it, so a view reaching for data
 * a test did not expect fails with a readable message.
 */
import type { IntegrationAttempt } from '@12-apps/integration-log';
import type { FailureGroup } from '@12-apps/integration-log/query';

import type { IntegrationDiagnosticsClient } from '../client';

export function fakeClient(overrides: Partial<IntegrationDiagnosticsClient> = {}): IntegrationDiagnosticsClient {
  const unexpected = (name: string) => () => Promise.reject(new Error(`unexpected ${name} call in test`));
  return {
    failureSummary: unexpected('failureSummary'),
    list: unexpected('list'),
    timeline: unexpected('timeline'),
    ...overrides,
  };
}

/** The fixed clock every case reads: 07:44 UTC on the day of the prototype's data. */
export const NOW = new Date('2026-12-03T07:44:00.000Z');
export const now = (): Date => NOW;

export function minutesAgo(minutes: number): Date {
  return new Date(NOW.getTime() - minutes * 60_000);
}

export function group(overrides: Partial<FailureGroup> = {}): FailureGroup {
  return {
    integration: 'pagbank',
    operation: 'charge.create',
    errorClass: 'http_4xx_auth',
    outcome: 'refused',
    count: 14,
    lastSeen: minutesAgo(3),
    ...overrides,
  };
}

export function attempt(overrides: Partial<IntegrationAttempt> = {}): IntegrationAttempt {
  return {
    id: 'att_1',
    integration: 'pagbank',
    operation: 'charge.create',
    correlation: { order: '1841', payment: 'pay_7Hq1' },
    tenantId: 't_entrega',
    attempt: 1,
    direction: 'outbound',
    startedAt: minutesAgo(3),
    durationMs: 298,
    outcome: 'refused',
    request: {
      method: 'POST',
      url: 'https://api.provider.test/charges',
      headers: { authorization: '[redacted:bearer]' },
      body: { reference_id: 'pay_7Hq1', card: { number: '[redacted:card:len=16:last4=4242]' } },
    },
    response: { status: 401, body: { error_messages: [{ code: 'UNAUTHORIZED' }] } },
    error: { class: 'http_4xx_auth', message: 'invalid token', code: 'UNAUTHORIZED' },
    expiresAt: new Date(NOW.getTime() + 48 * 3_600_000),
    ...overrides,
  };
}

/** A promise the test settles by hand: holds a view in its loading state. */
export function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (error: Error) => void } {
  const handles: { resolve?: (value: T) => void; reject?: (error: Error) => void } = {};
  const promise = new Promise<T>((resolve, reject) => {
    handles.resolve = resolve;
    handles.reject = reject;
  });
  return {
    promise,
    resolve: (value) => handles.resolve?.(value),
    reject: (error) => handles.reject?.(error),
  };
}
