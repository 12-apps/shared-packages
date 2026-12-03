import type { JSX } from 'react';

import type { IntegrationAttempt } from '@12-apps/integration-log';
import type { FailureGroup } from '@12-apps/integration-log/query';
import {
  EN_US_INTEGRATION_DIAGNOSTICS_MESSAGES,
  type IntegrationDiagnosticsClient,
} from '@12-apps/integration-log-ui';
import { integrationLogUiManifest } from '@12-apps/integration-log-ui/manifest';
import { integrationLogUiWebManifest } from '@12-apps/integration-log-ui/manifest/web';

import { webWiringHost } from '../wiring-web';

/**
 * `@12-apps/integration-log-ui` (FUT-571), adopted through the wiring
 * consumer's WEB half: the platform operator's failures list and the latest
 * attempt beside it.
 *
 * The client is IN MEMORY on purpose. The package ships no HTTP half (the
 * reader belongs to `@12-apps/integration-log`, served by the host behind its
 * own platform permission), so the only thing a host binds is a reader, and a
 * fixed one keeps this page about the wiring rather than a database.
 */

const NOW = Date.now();
const minutesAgo = (minutes: number): Date => new Date(NOW - minutes * 60_000);

const ATTEMPT: IntegrationAttempt = {
  id: 'att_1',
  integration: 'acme-pay',
  operation: 'charge.create',
  correlation: { order: '1841' },
  tenantId: null,
  attempt: 1,
  direction: 'outbound',
  startedAt: minutesAgo(3),
  durationMs: 298,
  outcome: 'refused',
  request: {
    method: 'POST',
    url: 'https://api.provider.test/charges',
    headers: { authorization: '[redacted:bearer]' },
    body: { reference_id: 'pay_1', card: { number: '[redacted:card:len=16:last4=4242]' } },
  },
  response: { status: 401, body: { error: 'UNAUTHORIZED' } },
  error: { class: 'http_4xx_auth', message: 'invalid token', code: 'UNAUTHORIZED' },
  expiresAt: new Date(NOW + 48 * 3_600_000),
};

const GROUP: FailureGroup = {
  integration: ATTEMPT.integration,
  operation: ATTEMPT.operation,
  errorClass: 'http_4xx_auth',
  outcome: 'refused',
  count: 3,
  lastSeen: ATTEMPT.startedAt,
};

const client: IntegrationDiagnosticsClient = {
  failureSummary: async () => [GROUP],
  list: async () => ({ items: [ATTEMPT], nextCursor: null }),
  timeline: async (correlation) => ({ correlation, attempts: [ATTEMPT], truncated: false, nextCursor: null }),
};

/** Assembled at module scope: surface members are component TYPES. */
const { surface } = webWiringHost.adoptWeb({
  manifest: integrationLogUiManifest,
  web: integrationLogUiWebManifest,
  bindings: { surface: { config: { client } } },
});

const { diagnostics: Diagnostics } = surface as {
  diagnostics: (props: { messages: typeof EN_US_INTEGRATION_DIAGNOSTICS_MESSAGES }) => JSX.Element;
};

export function IntegrationDiagnosticsPage(): JSX.Element {
  return <Diagnostics messages={EN_US_INTEGRATION_DIAGNOSTICS_MESSAGES} />;
}
