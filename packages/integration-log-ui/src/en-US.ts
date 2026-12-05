import type { IntegrationDiagnosticsMessages } from './messages';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

function ago(elapsedMs: number): string {
  if (elapsedMs < MINUTE) return 'just now';
  if (elapsedMs < HOUR) return `${Math.floor(elapsedMs / MINUTE)} min ago`;
  return `${Math.floor(elapsedMs / HOUR)} h ago`;
}

const ERROR_CLASSES: Readonly<Record<string, string>> = {
  http_4xx_auth: 'HTTP 4xx · authentication',
  http_4xx: 'HTTP 4xx',
  http_5xx: 'HTTP 5xx',
  timeout: 'Timeout',
  network: 'Network error',
};

/** The en-US pack, key for key with the pt-BR one. */
export const EN_US_INTEGRATION_DIAGNOSTICS_MESSAGES: IntegrationDiagnosticsMessages = {
  title: 'Integrations · failures',
  copyForSupport: 'Copy for support',
  copied: 'Copied',
  copyFailed: 'Could not copy',

  windowLabel: 'Time window',
  windowOption: (hours) => `${hours} h`,
  tenantFilterLabel: 'Store',
  allTenants: 'All stores',
  integrationFilterLabel: 'Integration',
  allIntegrations: 'All integrations',

  loading: 'Loading…',
  loadFailed: 'Could not load the failures.',
  retry: 'Try again',
  loadMore: 'Load more',
  empty: (hours) => `No failures in the last ${hours} h`,
  widenWindow: (hours) => `See ${hours} h`,

  failureCount: (count) => `${count}×`,
  ago,
  errorClass: (errorClass) =>
    errorClass === null ? 'No structured error' : (ERROR_CLASSES[errorClass] ?? errorClass),

  back: '‹ Failures',
  tabsLabel: 'Attempt detail',
  tabExchange: 'Request and response',
  tabTimeline: 'Timeline',
  requestSent: 'Request sent (redacted)',
  responseReceived: 'Response received',
  requestReceived: 'Request received (redacted)',
  responseSent: 'Response sent',
  noBody: 'No body recorded (metadata only)',
  noResponse: 'No response',
  httpStatus: (status) => `HTTP ${status}`,
  durationMs: (ms) => `${ms} ms`,
  time: (at) => at.toLocaleTimeString('en-US', { hour12: false }),
  attemptNumber: (attempt) => `attempt ${attempt}`,
  outcome: { ok: 'ok', failure: 'failure', timeout: 'timeout', refused: 'refused' },
  refusedInbound:
    'Webhook refused by us: the delivery failed verification. It is not a call from the provider.',
  attemptLoadFailed: 'Could not load the attempt.',
  attemptMissing: 'The attempts of this group are no longer available.',
  groupAttempts: (listed, total) => (listed === total ? `${listed} attempts` : `${listed} of ${total} attempts`),
  groupAttemptsLabel: 'Attempts of this group',
  groupAttemptsTruncated: (listed) => `Showing the ${listed} most recent.`,
  groupAttemptsUnread: 'The attempts of this group are past the 500 most recent of this operation. Choose a shorter window.',

  correlationLabel: 'Correlation',
  noCorrelation: 'This attempt has no correlation ids.',
  timelineLoadFailed: 'Could not load the timeline.',
  timelineEmpty: 'No attempts for this id.',
};
