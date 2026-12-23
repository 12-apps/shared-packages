import {
  EN_US_INTEGRATION_DIAGNOSTICS_MESSAGES,
  type IntegrationDiagnosticsClient,
} from '@12-apps/integration-log-ui';
import { integrationLogUiWebManifest } from '@12-apps/integration-log-ui/manifest/web';
import * as React from 'react';

/**
 * The diagnostics screen of `@12-apps/integration-log-ui` as Metro resolves it
 * from the PUBLISHED tarball (FUT-7303): both entries through their
 * `react-native` condition. The android export bundling it is the proof that
 * no MUI, emotion or react-dom comes along, and it takes the `.native` twin of
 * each browser-only service. The spec walks the same screen on the web export,
 * where Metro picks the browser's own services. The client answers by the
 * store, the integration and the correlation id asked for, so a pick shows.
 */
type Attempt = Awaited<ReturnType<IntegrationDiagnosticsClient['list']>>['items'][number];

const NOW = new Date('2026-12-03T07:44:00.000Z');
const minutesAgo = (minutes: number): Date => new Date(NOW.getTime() - minutes * 60_000);

const REFUSED: Attempt = {
  id: 'att_1',
  integration: 'acme-pay',
  operation: 'charge.create',
  correlation: { order: '1841', payment: 'pay_7Hq1' },
  tenantId: null,
  attempt: 1,
  direction: 'outbound',
  startedAt: minutesAgo(3),
  durationMs: 298,
  outcome: 'refused',
  request: { method: 'POST', url: 'https://api.provider.test/charges', body: { reference_id: 'pay_7Hq1' } },
  response: { status: 401, body: { code: 'UNAUTHORIZED' } },
  error: { class: 'http_4xx_auth', message: 'invalid token', code: 'UNAUTHORIZED' },
  expiresAt: new Date(NOW.getTime() + 48 * 3_600_000),
};
const RETRIED: Attempt = { ...REFUSED, id: 'att_2', attempt: 2, startedAt: minutesAgo(2), outcome: 'ok', error: undefined };

type Failure = Awaited<ReturnType<IntegrationDiagnosticsClient['failureSummary']>>[number];

const CHARGE: Failure = {
  integration: 'acme-pay',
  operation: 'charge.create',
  errorClass: 'http_4xx_auth',
  outcome: 'refused',
  count: 1,
  lastSeen: minutesAgo(3),
};
const INVOICE: Failure = { ...CHARGE, integration: 'acme-fiscal', operation: 'invoice.issue' };
const FAILURES = [
  { tenantId: 't_1', failure: CHARGE },
  { tenantId: 't_1', failure: INVOICE },
  { tenantId: 't_2', failure: INVOICE },
];

const client: IntegrationDiagnosticsClient = {
  failureSummary: (_range, filters) => {
    const asked = FAILURES.filter(
      ({ tenantId, failure }) =>
        tenantId === (filters?.tenantId ?? 't_1') && failure.integration === (filters?.integration ?? failure.integration),
    );
    return Promise.resolve(asked.map(({ failure }) => failure));
  },
  list: () => Promise.resolve({ items: [REFUSED], nextCursor: null }),
  timeline: (correlation) =>
    Promise.resolve({
      correlation,
      attempts: correlation.kind === 'order' ? [REFUSED, RETRIED] : [REFUSED],
      truncated: false,
      nextCursor: null,
    }),
  listTenants: () => Promise.resolve([{ id: 't_1', name: 'North store' }, { id: 't_2', name: 'South store' }]),
};

const { diagnostics: Diagnostics } = integrationLogUiWebManifest.surface.create({ client });
const now = (): Date => NOW;

export function IntegrationLogView(): React.JSX.Element {
  return <Diagnostics messages={EN_US_INTEGRATION_DIAGNOSTICS_MESSAGES} now={now} />;
}
