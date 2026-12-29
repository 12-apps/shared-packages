/**
 * `@12-apps/tenant/network` restates the wiring contract's shapes in
 * `network/wire.ts` instead of importing the optional peer (FUT-9282). These
 * cases hold the twins in step with wiring, both ways, so a host mounting the
 * routes through wiring keeps the types it had and a wiring change that the
 * twins miss fails `check-types` here.
 *
 * The other half, that the `./network` entry reaches no wiring type at all, is
 * `tsconfig.network-peerless.json` in `check-types`.
 */
import type {
  WirePermissionsContribution,
  WireRequest,
  WireResponse,
  WireRoute,
} from '@12-apps/wiring';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { TENANT_NETWORK_PERMISSIONS, createApiTenantNetwork, type TenantNetworkApi } from '../network';
import type {
  TenantNetworkPermissionsContribution,
  TenantNetworkRequest,
  TenantNetworkResponse,
  TenantNetworkRoute,
} from '../network/wire';

interface Actor {
  id: string;
}

describe('the network wire twins (FUT-9282)', () => {
  it('are the wiring request and response, both ways', () => {
    expectTypeOf<TenantNetworkRequest<Actor>>().toEqualTypeOf<WireRequest<Actor>>();
    expectTypeOf<TenantNetworkResponse>().toEqualTypeOf<WireResponse>();
  });

  it('are wiring routes, both ways', () => {
    expectTypeOf<TenantNetworkRoute<Actor>>().toEqualTypeOf<WireRoute<Actor>>();
    expectTypeOf<TenantNetworkApi<Actor>['routes']>().toEqualTypeOf<WireRoute<Actor>[]>();
  });

  it('give a host a route set it mounts through wiring unchanged', () => {
    const api = createApiTenantNetwork<Actor>({
      isEnabled: () => true,
      can: () => true,
      logger: { error: () => undefined },
    });
    const mounted: WireRoute<Actor>[] = api.routes;
    expect(mounted.map((route) => `${route.method} ${route.path}`)).toContain('GET /network/tree');
  });

  it('declare permission ids a wiring permissions contribution accepts', () => {
    const contribution: WirePermissionsContribution = TENANT_NETWORK_PERMISSIONS;
    expectTypeOf<TenantNetworkPermissionsContribution>().toExtend<WirePermissionsContribution>();
    expect(contribution.source).toBe('@12-apps/tenant');
  });
});
