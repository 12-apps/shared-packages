/**
 * `@12-apps/integration-log-ui` on a phone (FUT-7303, ADR 0459).
 *
 * The same public names as the web entry, listed here rather than re-exported
 * from it. Every screen is the shared file; what differs is the browser-only
 * services (`./platform`, `./escape-back`, `./scroll-parent`), which Metro
 * resolves to their `.native` twin.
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
