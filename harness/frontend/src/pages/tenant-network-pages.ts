import type { HarnessPage } from './registry';

import { TenantNetworkPage } from './tenant-network';
import { TenantSwitcherPage } from './tenant-switcher';

/**
 * `@12-apps/tenant/network/react`'s pages, as one export the registry spreads
 * in: the network screen and the top bar's store switcher, both from one
 * `createWebTenantNetwork`. The same move `marketplace-pages.ts` makes, for
 * the same reason: the entries pushed `registry.ts` past the 400-line cap.
 */
export const TENANT_NETWORK_PAGES: readonly HarnessPage[] = [
  {
    slug: 'tenant-network',
    title: 'Network',
    pkg: '@12-apps/tenant',
    group: 'backoffice',
    Component: TenantNetworkPage,
  },
  // The switcher over a demo network: `?state=`, `?trigger=`, `?name=long`.
  {
    slug: 'tenant-switcher',
    title: 'Store switcher',
    pkg: '@12-apps/tenant',
    group: 'backoffice',
    Component: TenantSwitcherPage,
  },
];
