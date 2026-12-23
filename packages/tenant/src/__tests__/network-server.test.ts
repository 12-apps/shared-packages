/**
 * The network's HTTP routes WITHOUT a places port (FUT-8345, kept by
 * FUT-8347): the two 1.11 stub routes, each behind the host's closed flag and
 * its permission. Flag off answers 404 as if the route did not exist, a
 * missing permission 403, and the stub answers otherwise. The deprecated
 * `can` still drives them, so a 1.11 config keeps working unchanged; `access`
 * drives them too. The routes over places are in network-server-places.test.ts.
 */
import type { WireRequest, WireRoute } from '@12-apps/wiring';
import { describe, expect, it, vi } from 'vitest';

import {
  TENANT_NETWORK_MANAGE,
  TENANT_NETWORK_READ,
  createApiTenantNetwork,
  type TenantNetworkPermission,
  type TenantNetworkServerConfig,
} from '../network';
import { TenantConfigError } from '../validate';

interface Actor {
  holds: TenantNetworkPermission[];
}

function host(overrides: Partial<TenantNetworkServerConfig<Actor>> = {}): TenantNetworkServerConfig<Actor> {
  return {
    isEnabled: () => true,
    can: (actor, permission) => actor.holds.includes(permission),
    logger: { error: vi.fn() },
    ...overrides,
  };
}

const BOTH: Actor = { holds: [TENANT_NETWORK_READ, TENANT_NETWORK_MANAGE] };
const NONE: Actor = { holds: [] };

function routeOf(config: TenantNetworkServerConfig<Actor>, method: string, path: string): WireRoute<Actor> {
  const route = createApiTenantNetwork(config).routes.find((r) => r.method === method && r.path === path);
  if (!route) throw new Error(`no ${method} ${path}`);
  return route;
}

function call(route: WireRoute<Actor>, actor: Actor, body?: unknown) {
  const request: WireRequest<Actor> = { actor, params: {}, query: {}, body };
  return route.handle(request);
}

describe('createApiTenantNetwork with no places (the 1.11 config, `can` only)', () => {
  it('declares the two routes with their permissions', () => {
    const { routes } = createApiTenantNetwork(host());
    expect(routes.map((r) => [r.method, r.path, r.permission])).toEqual([
      ['GET', '/network/tree', TENANT_NETWORK_READ],
      ['POST', '/network/places/bulk', TENANT_NETWORK_MANAGE],
    ]);
  });

  it('answers the tree stub to a caller holding the read permission', async () => {
    const answer = await call(routeOf(host(), 'GET', '/network/tree'), {
      holds: [TENANT_NETWORK_READ],
    });
    expect(answer).toEqual({
      status: 200,
      body: { data: { places: [], truncated: false } },
    });
  });

  it('answers the bulk stub, carrying validateOnly, and writes nothing', async () => {
    const route = routeOf(host(), 'POST', '/network/places/bulk');
    await expect(call(route, BOTH, { rows: [], validateOnly: true })).resolves.toEqual({
      status: 200,
      body: { data: { validateOnly: true, results: [] } },
    });
    await expect(call(route, BOTH, { rows: [{ name: 'x' }] })).resolves.toEqual({
      status: 200,
      body: { data: { validateOnly: false, results: [] } },
    });
  });

  it('refuses a bulk body naming the field', async () => {
    const route = routeOf(host(), 'POST', '/network/places/bulk');
    await expect(call(route, BOTH, {})).resolves.toEqual({
      status: 422,
      body: {
        error: 'invalid-body',
        problems: [expect.objectContaining({ path: 'rows', code: 'invalid' })],
      },
    });
    await expect(call(route, BOTH, { rows: [], validateOnly: 'yes' })).resolves.toEqual({
      status: 422,
      body: {
        error: 'invalid-body',
        problems: [expect.objectContaining({ path: 'validateOnly', code: 'invalid' })],
      },
    });
  });

  it('refuses both routes without the permission', async () => {
    const config = host();
    await expect(call(routeOf(config, 'GET', '/network/tree'), NONE)).resolves.toMatchObject({ status: 403 });
    await expect(
      call(routeOf(config, 'POST', '/network/places/bulk'), { holds: [TENANT_NETWORK_READ] }, { rows: [] }),
    ).resolves.toMatchObject({ status: 403 });
  });

  it('hides both routes behind the closed flag, before the permission is asked', async () => {
    const can = vi.fn(() => true);
    const config = host({ isEnabled: () => false, can });
    await expect(call(routeOf(config, 'GET', '/network/tree'), BOTH)).resolves.toEqual({
      status: 404,
      body: { error: 'not-found' },
    });
    await expect(call(routeOf(config, 'POST', '/network/places/bulk'), BOTH, { rows: [] })).resolves.toMatchObject({
      status: 404,
    });
    expect(can).not.toHaveBeenCalled();
  });

  it('logs a failing host callback and answers 500', async () => {
    const error = vi.fn();
    const boom = new Error('flag service down');
    const config = host({
      isEnabled: () => Promise.reject(boom),
      logger: { error },
    });
    await expect(call(routeOf(config, 'GET', '/network/tree'), BOTH)).resolves.toEqual({
      status: 500,
      body: { error: 'internal' },
    });
    expect(error).toHaveBeenCalledWith('tenant: GET /network/tree failed', boom);
  });

  it('refuses to build without the flag, the permission check or the logger', () => {
    const base = host();
    expect(() => createApiTenantNetwork({ ...base, isEnabled: undefined } as never)).toThrow(TenantConfigError);
    expect(() => createApiTenantNetwork({ ...base, can: undefined } as never)).toThrow(/network\.access/);
    expect(() => createApiTenantNetwork({ ...base, logger: undefined } as never)).toThrow(/network\.logger/);
    expect(() => createApiTenantNetwork(undefined as never)).toThrow(TenantConfigError);
  });

  it('names the logger error key in full, as ADOPTING.md lists it', () => {
    expect(() => createApiTenantNetwork({ ...host(), logger: {} } as never)).toThrow(/network\.logger\.error/);
  });
});

describe('createApiTenantNetwork with no places, checked by `access`', () => {
  const READER = [{ placeId: 'net', permissions: [TENANT_NETWORK_READ] }];

  it('answers the stub to a caller holding the permission at some place, and 403 to one holding it nowhere', async () => {
    const access = vi.fn((actor: Actor) => (actor.holds.length > 0 ? READER : []));
    const config = host({ can: undefined, access });
    await expect(call(routeOf(config, 'GET', '/network/tree'), BOTH)).resolves.toMatchObject({ status: 200 });
    await expect(call(routeOf(config, 'GET', '/network/tree'), NONE)).resolves.toEqual({
      status: 403,
      body: { error: 'forbidden' },
    });
    await expect(call(routeOf(config, 'POST', '/network/places/bulk'), BOTH, { rows: [] })).resolves.toMatchObject({
      status: 403,
    });
  });

  it('prefers `access` when both are given: `can` is never asked', async () => {
    const can = vi.fn(() => true);
    const config = host({ can, access: () => [] });
    await expect(call(routeOf(config, 'GET', '/network/tree'), BOTH)).resolves.toMatchObject({ status: 403 });
    expect(can).not.toHaveBeenCalled();
  });
});
