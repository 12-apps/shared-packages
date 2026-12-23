/**
 * `@12-apps/tenant/manifest/server` — `http.create` IS `createApiTenantNetwork`.
 */
import type { AnyServerManifest } from '@12-apps/wiring';

import { createApiTenantNetwork } from '../network/server';

export const tenantServerManifest = {
  name: '@12-apps/tenant',
  http: { create: createApiTenantNetwork },
} as const satisfies AnyServerManifest;
