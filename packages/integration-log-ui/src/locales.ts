import { EN_US_INTEGRATION_DIAGNOSTICS_MESSAGES } from './en-US';
import type { IntegrationDiagnosticsMessages } from './messages';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES } from './pt-BR';

/**
 * Both languages, keyed by tag: what a host hands to `@12-apps/i18n` when the
 * reader's language is a property of the request. `LocalePack` is mirrored
 * rather than imported so the package stays liftable into a repo that has
 * never heard of `@12-apps/i18n` (the product-research-ui convention).
 */
type LocalePack<T> = { readonly 'pt-BR': T; readonly 'en-US': T };

export const INTEGRATION_DIAGNOSTICS_MESSAGES = {
  'pt-BR': PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES,
  'en-US': EN_US_INTEGRATION_DIAGNOSTICS_MESSAGES,
} as const satisfies LocalePack<IntegrationDiagnosticsMessages>;
