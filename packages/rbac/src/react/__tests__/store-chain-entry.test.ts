/**
 * FUT-8315: what a host imports from `@12-apps/rbac/react` to bind the store
 * chain. The port factory and the read's error class are reached through the
 * package's entry, the way a consumer reaches them, so a dropped export line
 * turns this red even though the modules behind it still exist.
 */
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import * as entry from '../index';

describe('the store-chain surface of @12-apps/rbac/react', () => {
  it('exports createStoreChainPort, and its load reads GET /store-chain', async () => {
    const get = vi.fn(() => Promise.resolve({ data: null }));
    const port = entry.createStoreChainPort('/api/admin/loja', {
      get: get as entry.RbacTransport['get'],
      send: vi.fn() as entry.RbacTransport['send'],
    });

    await expect(port.load()).resolves.toBeNull();
    expect(get).toHaveBeenCalledWith('/api/admin/loja/store-chain');
  });

  it('exports RbacHttpError, which the entry transport rejects a refused read with', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 402 })),
    );
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });

    const read = entry.httpRbacTransport('Falhou.').get('/api/admin/loja/store-chain');

    await expect(read).rejects.toBeInstanceOf(entry.RbacHttpError);
    await expect(read).rejects.toMatchObject({ status: 402 });
  });
});
