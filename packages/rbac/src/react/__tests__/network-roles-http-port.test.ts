/**
 * FUT-8315: the network-roles port over the package's own routes. Each call is
 * its route under the api base; a store's own role names its store; a refusal
 * keeps the server's sentence; a failed read, or a write with no answer, rejects.
 */
import { describe, expect, it, vi } from 'vitest';

import { createNetworkRolesPort } from '../network-team/roles-http-port';
import { RbacHttpError, type RbacTransport } from '../transport';

function transport(overrides: Partial<RbacTransport> = {}): RbacTransport & { calls: unknown[][] } {
  const calls: unknown[][] = [];
  return {
    calls,
    get: vi.fn((path: string) => {
      calls.push(['GET', path]);
      return Promise.resolve({ data: { places: [], roles: [], viewer: { managePlaceIds: [], permissions: [] } } });
    }) as RbacTransport['get'],
    send: vi.fn((path: string, method: string, body?: unknown) => {
      calls.push([method, path, body]);
      return Promise.resolve({ ok: true as const, data: {} });
    }) as RbacTransport['send'],
    ...overrides,
  };
}

const STORE = { name: 'Caixa', description: null, permissions: ['titles:read:all'], level: 'store' as const, storeId: 'S1' };
const NETWORK = { name: 'Volante', description: 'Cobre', permissions: [], level: 'stores' as const, storeId: 'S1' };

describe('createNetworkRolesPort', () => {
  it('reads GET /network-roles under the api base', async () => {
    const t = transport();
    await expect(createNetworkRolesPort('/api/admin/', t).load()).resolves.toMatchObject({ places: [] });
    expect(t.calls).toEqual([['GET', '/api/admin/network-roles']]);
  });

  it("writes each role at its route; only a store's own role names its store", async () => {
    const t = transport();
    const port = createNetworkRolesPort('/api/admin', t);
    await expect(port.createRole(STORE)).resolves.toEqual({ ok: true });
    await port.saveRole('r 1', NETWORK);
    await port.deleteRole('r 1');
    expect(t.calls).toEqual([
      ['POST', '/api/admin/network-roles', { name: 'Caixa', description: null, permissions: ['titles:read:all'], level: 'store', storeId: 'S1' }],
      ['PATCH', '/api/admin/network-roles/r%201', { name: 'Volante', description: 'Cobre', permissions: [], level: 'stores' }],
      ['DELETE', '/api/admin/network-roles/r%201', undefined],
    ]);
  });

  it('keeps the server’s sentence, on the name only when the server put it there', async () => {
    const refuse = (body: unknown) =>
      transport({ send: () => Promise.resolve({ ok: false as const, error: 'Recusado', status: 409, body }) });
    const onName = createNetworkRolesPort('/api', refuse({ problems: [{ path: 'name', message: 'Recusado' }] }));
    await expect(onName.createRole(NETWORK)).resolves.toEqual({ ok: false, message: 'Recusado', field: 'name' });
    const above = createNetworkRolesPort('/api', refuse({ error: 'Recusado' }));
    await expect(above.deleteRole('r')).resolves.toEqual({ ok: false, message: 'Recusado' });
  });

  it('a write with no answer (a dropped connection, no status) rejects, never a refusal', async () => {
    const dropped = transport({ send: () => Promise.resolve({ ok: false as const, error: 'Sem conexão' }) });
    const port = createNetworkRolesPort('/api', dropped);
    await expect(port.createRole(NETWORK)).rejects.toThrow('Sem conexão');
    await expect(port.saveRole('r', NETWORK)).rejects.toThrow('Sem conexão');
    await expect(port.deleteRole('r')).rejects.toThrow('Sem conexão');
  });

  it('a failed read rejects with the transport’s error', async () => {
    const failure = new RbacHttpError(403, 'Proibido');
    const t = transport({ get: () => Promise.reject(failure) });
    await expect(createNetworkRolesPort('/api', t).load()).rejects.toBe(failure);
  });
});
