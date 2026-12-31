/**
 * `@12-apps/tenant/manifest/web` on a device: `surface.create` is the device's
 * `createWebTenantNetwork`, whose surface is the switcher alone.
 */
import type { AnyWebManifest } from '@12-apps/wiring';

import { createWebTenantNetwork } from '../network/react.native';

export const tenantWebManifest = {
  name: '@12-apps/tenant',
  surface: { create: createWebTenantNetwork },
} as const satisfies AnyWebManifest;
