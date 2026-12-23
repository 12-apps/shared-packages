/**
 * `@12-apps/tenant/manifest` — the SHARED wiring manifest.
 *
 * The package-owned tables (`db`), and the network half's capabilities: its
 * permission ids, its logging namespace, one HTTP route set for a server host
 * (`./manifest/server`) and one screen for a web host (`./manifest/web`).
 * `@12-apps/wiring` is a TYPE-ONLY devDependency; the producer assertions run
 * in this package's own suite.
 *
 * Not declared, each argued in the root `.wiring-conformance.json`: the
 * lifecycle's own routes keep their `createApiTenant` and `mountTenant` seam,
 * and invites (`notifications`, `email`) come with a later slice.
 */
import type { PackageManifest } from '@12-apps/wiring';

import { TENANT_NETWORK_PERMISSIONS } from '../network/permissions';

export const tenantManifest = {
  name: '@12-apps/tenant',
  contract: 1,
  db: { partial: 'prisma/tenant.prisma', migrations: 'prisma/migrations' },
  permissions: TENANT_NETWORK_PERMISSIONS,
  observability: { namespace: 'tenant' },
  /** The network journeys (`../e2e`) and the world port a host implements to run them. */
  e2e: { entry: '@12-apps/tenant/e2e', world: { factory: 'defineTenantNetworkWorld' } },
  server: ['http'],
  web: ['surface'],
} as const satisfies PackageManifest;
