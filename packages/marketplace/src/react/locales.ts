import type { MarketplaceWebCopy } from './copy';
import { EN_US_MARKETPLACE_WEB_COPY } from './en-US';
import { PT_BR_MARKETPLACE_WEB_COPY } from './pt-BR';

/**
 * Both languages, keyed by tag: what a host hands to its locale reader when the
 * reader's language is a property of the request. `LocalePack` is mirrored
 * rather than imported, so the package needs no i18n library.
 */
type LocalePack<T> = { readonly 'pt-BR': T; readonly 'en-US': T };

export const MARKETPLACE_WEB_COPY = {
  'pt-BR': PT_BR_MARKETPLACE_WEB_COPY,
  'en-US': EN_US_MARKETPLACE_WEB_COPY,
} as const satisfies LocalePack<MarketplaceWebCopy>;
