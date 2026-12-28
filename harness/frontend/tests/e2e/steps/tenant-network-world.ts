import { expect, type Page } from '@playwright/test';
import { defineTenantNetworkWorld } from '@12-apps/tenant/e2e';

import { HARNESS_SPA_ORIGIN } from '../../../../backend/src/port';

/**
 * THIS APP'S half of the packaged network journeys: the screen with the HTTP
 * client over `harness/backend` (`?state=api`), signed in as the seeded
 * owner of `net-a`, and the ids of the seed (`tenant-network-db.ts`).
 */
let next = 0;

defineTenantNetworkWorld({
  signInAsManager: async (page: Page) => {
    const response = await page.request.post('/__harness/reset');
    expect(response.status()).toBe(204);
    await page.context().addCookies([{ name: 'harness_tenant_network_person', value: 'owner', url: HARNESS_SPA_ORIGIN }]);
  },

  openNetworkScreen: async (page: Page) => {
    await page.goto('#/tenant-network?state=api');
    await expect(page.getByTestId('tenant-network-tree')).toBeVisible();
  },

  fixtures: {
    newName: (prefix: string) => `${prefix} ${Date.now()}-${++next}`,
    move: { unitId: 'shop-1', groupId: 'spare' },
    emptyGroup: { id: 'south', innerIds: ['inner'] },
    groupWithUnitId: 'north',
  },
});
