/**
 * FUT-8315: the one accesses engine both network team ports apply. The order
 * is pinned (revokes first, grants after), so the memory port the screen is
 * tested on and the HTTP port's `edit` body never disagree.
 */
import { describe, expect, it } from 'vitest';

import { applyAccessChanges } from '../network-team/accesses';
import { createNetworkTeamPort } from '../network-team/http-port';
import { createMemoryNetworkTeamPort } from '../network-team/memory-port';
import type { NetworkTeamSnapshot } from '../network-team/types';
import type { RbacTransport } from '../transport';

const CURRENT = [{ placeId: 'S1', roles: ['WAITER', 'CASHIER'] }];

describe('applyAccessChanges', () => {
  it('keeps a role one change names in both grant and revoke: revokes go first', () => {
    expect(applyAccessChanges(CURRENT, [{ placeId: 'S1', grant: ['CASHIER'], revoke: ['CASHIER'] }])).toEqual([
      { placeId: 'S1', roles: ['WAITER', 'CASHIER'] },
    ]);
  });

  it('adds a new place, and drops a place left with no role', () => {
    expect(
      applyAccessChanges(CURRENT, [
        { placeId: 'S1', grant: [], revoke: ['WAITER', 'CASHIER'] },
        { placeId: 'S2', grant: ['WAITER'], revoke: [] },
      ]),
    ).toEqual([{ placeId: 'S2', roles: ['WAITER'] }]);
  });

  it('is what both ports apply to an invite edit', async () => {
    const seed = {
      invites: [{ id: 'i1', email: 'ana@example.com', accesses: CURRENT }],
      people: [],
    } as unknown as NetworkTeamSnapshot;
    const change = [{ placeId: 'S1', grant: ['CASHIER'], revoke: ['CASHIER', 'WAITER'] }];
    const memory = createMemoryNetworkTeamPort(seed);
    await memory.saveInvite('i1', change);
    const sent: unknown[] = [];
    const transport: RbacTransport = {
      get: <T,>() => Promise.resolve({ data: seed } as T),
      send: (_path, _method, body) => {
        sent.push(body);
        return Promise.resolve({ ok: true as const, data: undefined as never });
      },
    };
    const http = createNetworkTeamPort('/api', transport);
    await http.load();
    await http.saveInvite('i1', change);
    const memoryAccesses = memory.current().invites[0]?.accesses;
    expect(memoryAccesses).toEqual([{ placeId: 'S1', roles: ['CASHIER'] }]);
    expect(sent).toEqual([{ invites: [{ op: 'edit', inviteId: 'i1', accesses: [{ place: 'S1', role: 'CASHIER' }] }] }]);
  });
});
