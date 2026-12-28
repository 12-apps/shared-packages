/**
 * FUT-8315: the store-chain port over the package's own routes. The read is
 * `GET /store-chain`; a store's own role is written through the `/roles` routes
 * at the `one_store` level; a refusal keeps the server's sentence.
 */
import { describe, expect, it, vi } from 'vitest';

import { RbacAnswerLostError } from '../network-team/write-result';
import { createStoreChainPort } from '../store-chain/http-port';
import { RbacHttpError, type RbacTransport } from '../transport';

function transport(overrides: Partial<RbacTransport> = {}): RbacTransport & { calls: unknown[][] } {
  const calls: unknown[][] = [];
  return {
    calls,
    get: vi.fn((path: string) => {
      calls.push(['GET', path]);
      return Promise.resolve({ data: null });
    }) as RbacTransport['get'],
    send: vi.fn((path: string, method: string, body?: unknown) => {
      calls.push([method, path, body]);
      return Promise.resolve({ ok: true as const, data: {} });
    }) as RbacTransport['send'],
    ...overrides,
  };
}

const ROLE = { name: 'Caixa', description: null, permissions: ['orders:read'], level: 'store' as const, storeId: 'S1' };

describe('createStoreChainPort', () => {
  it('reads the chain from GET /store-chain under the api base, null in no network', async () => {
    const t = transport();
    await expect(createStoreChainPort('/api/admin/loja/', t).load()).resolves.toBeNull();
    expect(t.calls).toEqual([['GET', '/api/admin/loja/store-chain']]);
  });

  it('carries the host’s reporter on the port, so a failed chain read reaches it (FUT-9325)', () => {
    const onError = vi.fn();
    expect(createStoreChainPort('/api/admin/loja', transport(), { onError }).onError).toBe(onError);
    expect(createStoreChainPort('/api/admin/loja', transport()).onError).toBeUndefined();
  });

  it('writes a store’s own role through the roles routes at the one_store level', async () => {
    const t = transport();
    const port = createStoreChainPort('/api/admin/loja', t);
    await expect(port.createRole(ROLE)).resolves.toEqual({ ok: true });
    await port.saveRole('r 1', ROLE);
    await port.deleteRole('r 1');
    const body = { name: 'Caixa', description: null, permissions: ['orders:read'], level: 'one_store' };
    expect(t.calls).toEqual([
      ['POST', '/api/admin/loja/roles', body],
      ['PATCH', '/api/admin/loja/roles/r%201', body],
      ['DELETE', '/api/admin/loja/roles/r%201', undefined],
    ]);
  });

  it('keeps the server’s sentence, on the name when the server put it there', async () => {
    const t = transport({
      send: () =>
        Promise.resolve({
          ok: false as const,
          error: 'Já existe',
          status: 422,
          body: { problems: [{ path: 'name', message: 'Já existe' }] },
        }),
    });
    const port = createStoreChainPort('/api', t);
    await expect(port.createRole(ROLE)).resolves.toEqual({ ok: false, message: 'Já existe', field: 'name' });
    const plain = createStoreChainPort(
      '/api',
      transport({ send: () => Promise.resolve({ ok: false as const, error: 'Não', status: 403, body: null }) }),
    );
    await expect(plain.deleteRole('r')).resolves.toEqual({ ok: false, message: 'Não' });
  });

  it('throws on a write whose answer never came back, so the screen reads again instead of showing a refusal', async () => {
    const lost = createStoreChainPort('/api', transport({ send: () => Promise.resolve({ ok: false as const, error: 'Não' }) }));
    await expect(lost.deleteRole('r')).rejects.toBeInstanceOf(RbacAnswerLostError);
    await expect(lost.createRole(ROLE)).rejects.toThrow('Não');
  });

  it('a refused read rejects with the status, so a host can offer its plan on 402', async () => {
    const t = transport({ get: () => Promise.reject(new RbacHttpError(402, '/api/store-chain')) });
    const error = await createStoreChainPort('/api', t).load().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(RbacHttpError);
    expect((error as RbacHttpError).status).toBe(402);
  });
});
