/**
 * FUT-8315: the react Papéis port and the server's `/network-roles` routes
 * agree. The wire types are one shape (a type test), and the port's calls go
 * through the package's own routes and back (a round trip): what the server
 * answers is what the panel reads, and a refusal on the name lands on the name.
 */
import { describe, expect, expectTypeOf, it } from 'vitest';

import { createNetworkRolesPort } from '../../../react/network-team/roles-http-port';
import type { NetworkRoleInput, NetworkRolesSnapshot } from '../../../react/network-team/roles-types';
import type { RbacResult, RbacTransport } from '../../../react/transport';
import type { NetworkRolesRead, NetworkRoleWrite } from '../../network-roles';
import { memberActor } from '../server-fixtures';

import { call, world, type World } from './network-team-world';

/** A transport that runs each call through the package's own routes, as `own`. */
function routed(w: World, userId = 'own'): RbacTransport {
  const route = (url: string) => {
    const [, rest = ''] = url.split('/network-roles');
    const id = rest.replace(/^\//, '');
    return { path: id ? '/network-roles/:id' : '/network-roles', params: id ? { id: decodeURIComponent(id) } : {} };
  };
  return {
    async get<T>(path: string): Promise<T> {
      const response = await call(w.h, 'GET', route(path).path, { actor: memberActor('S1', userId) });
      if (response.status !== 200) throw new Error(`GET ${path} answered ${response.status}`);
      return response.body as T;
    },
    async send<T>(path: string, method: string, body?: unknown): Promise<RbacResult<T>> {
      const { path: at, params } = route(path);
      const response = await call(w.h, method, at, { actor: memberActor('S1', userId), params, body });
      if (response.status === 200) return { ok: true, data: (response.body as { data: T }).data };
      const error = (response.body as { error: string }).error;
      return { ok: false, error, status: response.status, body: response.body };
    },
  } as RbacTransport;
}

describe('the wire types', () => {
  it("the server's read is the panel's snapshot, and the panel's input is the server's write", () => {
    expectTypeOf<NetworkRolesRead>().toMatchTypeOf<NetworkRolesSnapshot>();
    expectTypeOf<NetworkRoleInput>().toMatchTypeOf<Omit<NetworkRoleWrite, 'validateOnly' | 'permissions'>>();
  });
});

describe('the port through the routes', () => {
  it('reads the snapshot the server builds', async () => {
    const w = await world();
    const port = createNetworkRolesPort('/api/admin', routed(w));
    const snapshot = await port.load();
    expect(snapshot.places.map((place) => place.id)).toEqual(['R', 'G', 'S1', 'S2', 'S3']);
    expect(snapshot.roles.find((role) => role.name === 'Caixa da casa')).toMatchObject({ level: 'store', storeId: 'S1' });
    expect(snapshot.viewer.permissions).toBe('*');
  });

  it("creates, edits and deletes a role, a store's own one with its store", async () => {
    const w = await world();
    const port = createNetworkRolesPort('/api/admin', routed(w));
    const input: NetworkRoleInput = { name: 'Caixa noturno', description: null, permissions: ['titles:read:all'], level: 'store', storeId: 'S2' };
    await expect(port.createRole(input)).resolves.toEqual({ ok: true });
    const created = (await port.load()).roles.find((role) => role.name === 'Caixa noturno')!;
    expect(created).toMatchObject({ level: 'store', storeId: 'S2' });
    await expect(port.saveRole(created.id, { ...input, description: 'Só à noite' })).resolves.toEqual({ ok: true });
    expect((await port.load()).roles.find((role) => role.id === created.id)?.description).toBe('Só à noite');
    await expect(port.deleteRole(created.id)).resolves.toEqual({ ok: true });
    expect((await port.load()).roles.some((role) => role.id === created.id)).toBe(false);
  });

  it('a taken name is refused on the name; a held role is refused above the buttons', async () => {
    const w = await world();
    const port = createNetworkRolesPort('/api/admin', routed(w));
    const taken = await port.createRole({ name: 'sommelier', description: null, permissions: [], level: 'stores' });
    expect(taken).toMatchObject({ ok: false, field: 'name' });
    await call(w.h, 'POST', '/network-team/accesses', {
      actor: memberActor('S1', 'own'),
      body: { people: [{ userId: 'ana', grant: [{ place: 'S3', role: 'Turnos' }] }] },
    });
    const turnos = (await port.load()).roles.find((role) => role.name === 'Turnos')!;
    const held = await port.deleteRole(turnos.id);
    expect(held.ok).toBe(false);
    expect(held).not.toHaveProperty('field');
  });

  it('a failed read rejects', async () => {
    const w = await world();
    await expect(createNetworkRolesPort('/api/admin', routed(w, 'ana')).load()).rejects.toThrow('403');
  });
});
