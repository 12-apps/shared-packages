import type { HarnessPage } from './registry';

import { TenantOverviewPage } from './tenant-overview';

/**
 * `@12-apps/tenant`'s network overview frame (FUT-8361), as one export the
 * registry spreads in: the move `marketplace-pages.ts` makes, because
 * `registry.ts` sits at the 400-line file cap.
 */
export const TENANT_OVERVIEW_PAGES: readonly HarnessPage[] = [
  // Backoffice: a network's owner reads the whole network's day there.
  {
    slug: 'tenant-overview',
    title: 'Network overview',
    pkg: '@12-apps/tenant',
    group: 'backoffice',
    Component: TenantOverviewPage,
  },
];
