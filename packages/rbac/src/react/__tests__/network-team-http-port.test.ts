/**
 * FUT-8315: the network team port over the package's own routes. The read is
 * `GET /network-team`; a person's accesses go to `/network-team/accesses` and
 * every invite act to `/network-team/invites`, one act per call; a refusal
 * keeps the server's sentence, and a refused read keeps its status, so a host
 * tells the root plan's 402 (an upsell) from a failure.
 */
import { describe, expect, it, vi } from 'vitest';

import { createNetworkTeamPort } from '../network-team/http-port';
import type { NetworkTeamSnapshot } from '../network-team/types';
import { RbacAnswerLostError } from '../network-team/write-result';
import { RbacHttpError, type RbacTransport } from '../transport';

const SNAPSHOT = {
  invites: [{ id: 'i1', email: 'ana@example.com', accesses: [{ placeId: 'S1', roles: ['WAITER', 'CASHIER'] }] }],
} as unknown as NetworkTeamSnapshot;

function transport(overrides: Partial<RbacTransport> = {}): RbacTransport & { calls: unknown[][] } {
  const calls: unknown[][] = [];
  return {
    calls,
    get: vi.fn((path: string) => {
      calls.push(['GET', path]);
      return Promise.resolve({ data: SNAPSHOT });
    }) as RbacTransport['get'],
    send: vi.fn((path: string, method: string, body?: unknown) => {
      calls.push([method, path, body]);
      return Promise.resolve({ ok: true as const, data: {} });
    }) as RbacTransport['send'],
    ...overrides,
  };
}

describe('createNetworkTeamPort', () => {
  it('reads the network team from GET /network-team under the api base', async () => {
    const t = transport();
    await expect(createNetworkTeamPort('/api/admin/loja/', t).load()).resolves.toBe(SNAPSHOT);
    expect(t.calls).toEqual([['GET', '/api/admin/loja/network-team']]);
  });

  it('keeps a refused read as it came, so the host reads its 402', async () => {
    const refused = new RbacHttpError(402, '/api/admin/loja/network-team');
    const t = transport({ get: vi.fn(() => Promise.reject(refused)) as RbacTransport['get'] });
    await expect(createNetworkTeamPort('/api/admin/loja', t).load()).rejects.toBe(refused);
  });

  it('answers null for a place in no network (the read\'s 404), and still rejects a failure (FUT-8315)', async () => {
    const none = transport({
      get: vi.fn(() => Promise.reject(new RbacHttpError(404, '/api/admin/loja/network-team'))) as RbacTransport['get'],
    });
    await expect(createNetworkTeamPort('/api/admin/loja', none).load()).resolves.toBeNull();
    const failed = new RbacHttpError(500, '/api/admin/loja/network-team');
    const broken = transport({ get: vi.fn(() => Promise.reject(failed)) as RbacTransport['get'] });
    await expect(createNetworkTeamPort('/api/admin/loja', broken).load()).rejects.toBe(failed);
  });

  it("answers null for a host transport's own 404, not only an RbacHttpError's (FUT-8315)", async () => {
    // A host whose transport rejects with its own error (admin's ApiError) carries the status too.
    const hostError = Object.assign(new Error('Not found'), { status: 404 });
    const none = transport({ get: vi.fn(() => Promise.reject(hostError)) as RbacTransport['get'] });
    await expect(createNetworkTeamPort('/api/admin/loja', none).load()).resolves.toBeNull();
    const failed = Object.assign(new Error('Server error'), { status: 500 });
    const broken = transport({ get: vi.fn(() => Promise.reject(failed)) as RbacTransport['get'] });
    await expect(createNetworkTeamPort('/api/admin/loja', broken).load()).rejects.toBe(failed);
    const stringly = Object.assign(new Error('Not found'), { status: '404' });
    const odd = transport({ get: vi.fn(() => Promise.reject(stringly)) as RbacTransport['get'] });
    await expect(createNetworkTeamPort('/api/admin/loja', odd).load()).rejects.toBe(stringly);
  });

  it('sends one person’s grants and revokes at every place in one act', async () => {
    const t = transport();
    const port = createNetworkTeamPort('/api/admin/loja', t);
    await expect(
      port.saveAccesses('u1', [
        { placeId: 'S1', grant: ['WAITER'], revoke: ['CASHIER'] },
        { placeId: 'G1', grant: ['MANAGER'], revoke: [] },
      ]),
    ).resolves.toEqual({ ok: true });
    expect(t.calls).toEqual([
      [
        'POST',
        '/api/admin/loja/network-team/accesses',
        {
          people: [
            {
              userId: 'u1',
              grant: [
                { place: 'S1', role: 'WAITER' },
                { place: 'G1', role: 'MANAGER' },
              ],
              revoke: [{ place: 'S1', role: 'CASHIER' }],
            },
          ],
        },
      ],
    ]);
  });

  it('sends, resends and cancels an invite as one row of /network-team/invites', async () => {
    const t = transport();
    const port = createNetworkTeamPort('/api/admin/loja', t);
    await port.invite('bia@example.com', [{ placeId: 'S1', roles: ['WAITER'] }]);
    await port.resendInvite('i1');
    await port.cancelInvite('i1');
    const at = '/api/admin/loja/network-team/invites';
    expect(t.calls).toEqual([
      ['POST', at, { invites: [{ op: 'send', email: 'bia@example.com', accesses: [{ place: 'S1', role: 'WAITER' }] }] }],
      ['POST', at, { invites: [{ op: 'resend', inviteId: 'i1' }] }],
      ['POST', at, { invites: [{ op: 'cancel', inviteId: 'i1' }] }],
    ]);
  });

  it('edits an invite with its whole new set, read from the last load', async () => {
    const t = transport();
    const port = createNetworkTeamPort('/api/admin/loja', t);
    await port.load();
    await port.saveInvite('i1', [
      { placeId: 'S1', grant: [], revoke: ['CASHIER'] },
      { placeId: 'S2', grant: ['WAITER'], revoke: [] },
    ]);
    expect(t.calls.at(-1)).toEqual([
      'POST',
      '/api/admin/loja/network-team/invites',
      {
        invites: [
          {
            op: 'edit',
            inviteId: 'i1',
            accesses: [
              { place: 'S1', role: 'WAITER' },
              { place: 'S2', role: 'WAITER' },
            ],
          },
        ],
      },
    ]);
  });

  it('drops a place whose last role the edit revokes', async () => {
    const t = transport();
    const port = createNetworkTeamPort('/api/admin/loja', t);
    await port.load();
    await port.saveInvite('i1', [{ placeId: 'S1', grant: [], revoke: ['WAITER', 'CASHIER'] }]);
    expect(t.calls.at(-1)).toEqual([
      'POST',
      '/api/admin/loja/network-team/invites',
      { invites: [{ op: 'edit', inviteId: 'i1', accesses: [] }] },
    ]);
  });

  it('keeps the server’s sentence on a refused write', async () => {
    const t = transport({
      send: vi.fn(() =>
        Promise.resolve({ ok: false as const, error: 'Sem permissão nesta loja.', status: 403, body: null }),
      ) as RbacTransport['send'],
    });
    await expect(createNetworkTeamPort('/api/admin/loja', t).cancelInvite('i1')).resolves.toEqual({
      ok: false,
      message: 'Sem permissão nesta loja.',
    });
  });

  it('throws on a write whose answer never came back, so the screen reads again instead of showing a refusal', async () => {
    const t = transport({
      send: vi.fn(() => Promise.resolve({ ok: false as const, error: 'Não foi possível salvar.' })) as RbacTransport['send'],
    });
    const port = createNetworkTeamPort('/api/admin/loja', t);
    await expect(port.saveAccesses('u1', [{ placeId: 'S1', grant: ['WAITER'], revoke: [] }])).rejects.toBeInstanceOf(
      RbacAnswerLostError,
    );
    await expect(port.invite('ana@example.com', [{ placeId: 'S1', roles: ['WAITER'] }])).rejects.toThrow(
      'Não foi possível salvar.',
    );
  });

  it('never edits an invite the last read did not hold: it throws, and sends nothing', async () => {
    const t = transport();
    const port = createNetworkTeamPort('/api/admin/loja', t);
    await expect(port.saveInvite('i1', [{ placeId: 'S1', grant: ['WAITER'], revoke: [] }])).rejects.toThrow('i1');
    await port.load();
    await expect(port.saveInvite('i9', [{ placeId: 'S1', grant: ['WAITER'], revoke: [] }])).rejects.toThrow('i9');
    expect(t.calls).toEqual([['GET', '/api/admin/loja/network-team']]);
  });
});
