import { describe, expect, it } from 'vitest';
import { assertDbMirror, assertEnvMirror, assertExportsMirror, defineManifest } from '@12-apps/wiring/producer';

import packageJson from '../../package.json';
import { tenantManifest } from '../manifest';
import { tenantServerManifest } from '../manifest/server';
import { tenantWebManifest } from '../manifest/web';
import { createApiTenantNetwork } from '../network';
import { createWebTenantNetwork } from '../network/react';

/**
 * The wiring contract is a type-only dependency, so the producer's assertions
 * run here: the manifest, and its mirrors into package.json.
 */
describe('the manifest', () => {
  it('passes the producer assertions and declares the db and the network capabilities', () => {
    expect(defineManifest(tenantManifest)).toBe(tenantManifest);
    expect(tenantManifest).toEqual({
      name: '@12-apps/tenant',
      contract: 1,
      db: { partial: 'prisma/tenant.prisma', migrations: 'prisma/migrations' },
      permissions: {
        source: '@12-apps/tenant',
        ids: ['tenant:network:read', 'tenant:network:places:manage'],
        permissions: { 'tenant:network:read': { kind: 'class' }, 'tenant:network:places:manage': { kind: 'class' } },
      },
      observability: { namespace: 'tenant' },
      e2e: { entry: '@12-apps/tenant/e2e', world: { factory: 'defineTenantNetworkWorld' } },
      server: ['http'],
      web: ['surface'],
    });
  });

  it('binds http to createApiTenantNetwork and surface to createWebTenantNetwork', () => {
    expect(tenantServerManifest).toEqual({ name: tenantManifest.name, http: { create: createApiTenantNetwork } });
    expect(tenantWebManifest).toEqual({ name: tenantManifest.name, surface: { create: createWebTenantNetwork } });
  });

  it('mirrors the db, the env absence and the exports into package.json', () => {
    expect(() => assertDbMirror(tenantManifest, packageJson)).not.toThrow();
    expect(() => assertEnvMirror(tenantManifest, packageJson)).not.toThrow();
    expect(() => assertExportsMirror(tenantManifest, packageJson)).not.toThrow();
    expect(packageJson.files).toEqual(expect.arrayContaining(['src', 'dist', 'features', 'prisma', 'scripts']));
    expect(Object.keys(packageJson.exports)).toEqual(
      expect.arrayContaining(['.', './server', './hono', './react', './inherit', './network', './network/react', './manifest', './manifest/server', './manifest/web', './e2e']),
    );
  });
});
