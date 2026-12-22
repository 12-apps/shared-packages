import type { HarnessPage } from './registry';

import { MarketplaceConnectionsPage } from './marketplace-connections';
import { MarketplaceOrderPage } from './marketplace-order';

/**
 * `@12-apps/marketplace`'s pages, as one export the registry spreads in.
 *
 * The same move `auth-pages.ts` and `payments-pages.ts` make, for the same
 * boring reason: the entries pushed `registry.ts` past the 400-line file cap.
 */
export const MARKETPLACE_PAGES: readonly HarnessPage[] = [
  // @12-apps/marketplace's web half: the store's marketplace connections card.
  // Backoffice: a store's staff connect and disconnect marketplaces there.
  {
    slug: 'marketplace-connections',
    title: 'Marketplace connections',
    pkg: '@12-apps/marketplace',
    group: 'backoffice',
    Component: MarketplaceConnectionsPage,
  },
  // The same factory's `order`: what a store's order screen shows of a marketplace order.
  {
    slug: 'marketplace-order',
    title: 'Marketplace order',
    pkg: '@12-apps/marketplace',
    group: 'backoffice',
    Component: MarketplaceOrderPage,
  },
];
