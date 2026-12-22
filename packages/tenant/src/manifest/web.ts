/**
 * `@12-apps/tenant/manifest/web` — `surface.create` IS `createWebTenantNetwork`.
 * No `areas`: where the network screen sits in a host's navigation is the
 * host's to say.
 */
import type { AnyWebManifest } from '@12-apps/wiring';

import { createWebTenantNetwork } from '../network/react';

export const tenantWebManifest = {
  name: '@12-apps/tenant',
  surface: { create: createWebTenantNetwork },
} as const satisfies AnyWebManifest;
