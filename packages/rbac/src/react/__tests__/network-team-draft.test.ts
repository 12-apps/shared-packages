import { describe, expect, it } from 'vitest';

import {
  blocksOf,
  diffAccesses,
  draftIsComplete,
  mergeAccesses,
  moveBlock,
  newBlock,
  toggleRole,
} from '../network-team/access-draft';
import { createMemoryNetworkTeamPort } from '../network-team/memory-port';
import { buildPlaceTree } from '../network-team/tree';
import { networkTeamSeed } from './network-team-fixture';

const seed = networkTeamSeed();
const tree = buildPlaceTree(seed.places);
const grantable = seed.viewer.grantableRoles;

describe('Equipe da rede draft: a new access (C-Q5)', () => {
  it('ticks the default role where it exists and the viewer may give it', () => {
    expect(newBlock('savassi', 'waiter', seed.roles, grantable, tree).roles).toEqual(['waiter']);
    expect(newBlock('savassi', 'owner', seed.roles, grantable, tree).roles).toEqual([]);
    expect(newBlock('net', 'courier', seed.roles, grantable, tree).roles).toEqual([]);
    expect(newBlock('net', null, seed.roles, grantable, tree).roles).toEqual([]);
  });
});

describe('Equipe da rede draft: "Onde" moved (E-Q4)', () => {
  it('drops a management role at a store and says it does not exist at the stores', () => {
    const [block] = blocksOf([{ placeId: 'bh', roles: ['admin', 'manager'] }]);
    const moved = moveBlock(block!, 'savassi', seed.roles, tree);
    expect(moved.roles).toEqual(['manager']);
    expect(moved.dropped).toEqual([{ label: 'Administrador', where: 'stores' }]);
  });

  it('drops a store-only role at a group and says it does not exist here', () => {
    const [block] = blocksOf([{ placeId: 'savassi', roles: ['courier', 'sommelier'] }]);
    const moved = moveBlock(block!, 'bh', seed.roles, tree);
    expect(moved.roles).toEqual([]);
    expect(moved.dropped.map((d) => d.where)).toEqual(['here', 'here']);
    expect(draftIsComplete([moved])).toBe(false);
    expect(draftIsComplete([toggleRole(moved, 'waiter', true)])).toBe(true);
  });
});

describe('Equipe da rede draft: the save (R-Q6, ADR 0267)', () => {
  it('merges the same place twice into one access', () => {
    const blocks = blocksOf([
      { placeId: 'savassi', roles: ['waiter'] },
      { placeId: 'savassi', roles: ['manager', 'waiter'] },
    ]);
    expect(mergeAccesses(blocks)).toEqual([{ placeId: 'savassi', roles: ['waiter', 'manager'] }]);
  });

  it('turns the draft into grants and revokes per place, leaving unchanged places out', () => {
    const before = [
      { placeId: 'savassi', roles: ['waiter', 'sommelier'] },
      { placeId: 'pinheiros', roles: ['waiter'] },
    ];
    const after = [
      { placeId: 'savassi', roles: ['waiter', 'manager'] },
      { placeId: 'bh', roles: ['manager'] },
    ];
    expect(diffAccesses(before, after)).toEqual([
      { placeId: 'savassi', grant: ['manager'], revoke: ['sommelier'] },
      { placeId: 'pinheiros', grant: [], revoke: ['waiter'] },
      { placeId: 'bh', grant: ['manager'], revoke: [] },
    ]);
  });
});

describe('Equipe da rede memory port', () => {
  it('applies grants and revokes, refuses once and loses an answer once', async () => {
    const port = createMemoryNetworkTeamPort(seed, { now: () => new Date('2026-12-22T10:00:00Z') });
    await port.saveAccesses('u-ana', [{ placeId: 'net', grant: [], revoke: ['admin'] }, { placeId: 'bh', grant: ['manager'], revoke: [] }]);
    expect(port.current().people[0]?.accesses).toEqual([{ placeId: 'bh', roles: ['manager'] }]);
    port.refuseNext('Não pode.');
    expect(await port.cancelInvite('i-1')).toEqual({ ok: false, message: 'Não pode.' });
    port.failNext();
    await expect(port.resendInvite('i-1')).rejects.toThrow('network');
    expect(await port.resendInvite('i-2')).toEqual({ ok: true });
    expect(port.current().invites.find((i) => i.id === 'i-2')).toMatchObject({
      sentAt: '2026-12-22T10:00:00.000Z',
      expired: false,
    });
  });
});
