/**
 * `@12-apps/integration-log-ui` — the operator's diagnostics screen for
 * `@12-apps/integration-log` (FUT-571).
 *
 * Everything renders through two injections: an {@link IntegrationDiagnosticsClient}
 * the host implements over its own API and scope, and a required messages
 * pack. No fetch, no router and no tenancy assumption live here.
 */
export type { IntegrationDiagnosticsClient, TenantOption } from './client';
export type { IntegrationDiagnosticsMessages } from './messages';
export { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES } from './pt-BR';
export { EN_US_INTEGRATION_DIAGNOSTICS_MESSAGES } from './en-US';
export { INTEGRATION_DIAGNOSTICS_MESSAGES } from './locales';
export { WINDOW_HOURS, supportText } from './format';
export type { WindowHours } from './format';
export { IntegrationDiagnosticsScreen } from './diagnostics-screen';
export type { IntegrationDiagnosticsScreenProps } from './diagnostics-screen';
export { createWebIntegrationDiagnostics } from './create-web-integration-diagnostics';
export type {
  BoundIntegrationDiagnosticsProps,
  IntegrationDiagnosticsSurface,
  IntegrationDiagnosticsWebConfig,
} from './create-web-integration-diagnostics';
