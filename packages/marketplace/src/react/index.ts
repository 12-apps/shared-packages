/**
 * `@12-apps/marketplace/react`: the marketplace web half, through one factory,
 * {@link createWebMarketplace}. The copy packs are `./react/pt-BR` and
 * `./react/en-US`, both re-exported here.
 */
export { createWebMarketplace, type WebMarketplace } from './create-web-marketplace';
export type { ConnectionsCardProps } from './connections-card';
export type {
  MarketplaceConnectionView,
  MarketplaceFrameProps,
  MarketplaceProviderState,
  MarketplaceToast,
  MarketplaceWebApi,
  MarketplaceWebConfig,
  MarketplaceWebProvider,
} from './web-config';
export type { MarketplaceConnectionsCopy, MarketplaceMoment, MarketplaceWebCopy } from './copy';
export { awaitsMerchant, isLive } from './connection-state';
export { PT_BR_MARKETPLACE_WEB_COPY } from './pt-BR';
export { EN_US_MARKETPLACE_WEB_COPY } from './en-US';
export { MARKETPLACE_WEB_COPY } from './locales';
