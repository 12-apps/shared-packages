import { describe, expect, it } from 'vitest';

import { PT_BR_NETWORK_TEAM_COPY } from '../network-team/pt-BR';
import { blockCount } from '../network-team/people-rows';
import { cutInvites, inviteRows, personRows, unitBlocks } from '../network-team/roster';
import { buildPlaceTree, offeredPlaces, roleGroupsAt } from '../network-team/tree';
import { networkTeamSeed } from './network-team-fixture';

const seed = networkTeamSeed();
const tree = buildPlaceTree(seed.places);
const all = { search: '', placeId: null };

describe('Equipe da rede roster: the filters (C-Q1, C-Q2)', () => {
  it('lists people A to Z and finds a name with or without its accents', () => {
    expect(personRows(seed.people, tree, all).map((row) => row.person.name)).toEqual([
      'Ana Lima',
      'Bruno Costa',
      'Marina Duarte',
      'Tomás Reis',
    ]);
    expect(personRows(seed.people, tree, { search: 'TOMAS', placeId: null })).toHaveLength(1);
    expect(personRows(seed.people, tree, { search: 'bruno@', placeId: null })[0]?.person.userId).toBe('u-bruno');
  });

  it('keeps, for a place, the accesses at it, above it and below it, and only those', () => {
    const rows = personRows(seed.people, tree, { search: '', placeId: 'savassi' });
    expect(rows.map((row) => row.person.userId)).toEqual(['u-ana', 'u-marina', 'u-tomas']);
    expect(rows.find((row) => row.person.userId === 'u-tomas')?.accesses).toEqual([
      { placeId: 'savassi', roles: ['waiter', 'sommelier'] },
    ]);
  });

  it('shows by place the filter place and what is below it, in the tree order', () => {
    const blocks = unitBlocks(seed.people, seed.invites, tree, { search: '', placeId: 'bh' });
    expect(blocks.map((block) => block.place.id)).toEqual(['bh', 'savassi', 'lourdes']);
  });

  it('hides a place with no match only while searching (R-Q2)', () => {
    const idle = unitBlocks(seed.people, [], tree, all);
    expect(idle.map((block) => block.place.id)).toContain('sp');
    const searching = unitBlocks(seed.people, [], tree, { search: 'marina', placeId: null });
    expect(searching.map((block) => block.place.id)).toEqual(['bh']);
  });
});

describe('Equipe da rede roster: the block count (T-Q2, R-Q12)', () => {
  const copy = PT_BR_NETWORK_TEAM_COPY;
  const blockAt = (id: string) => unitBlocks(seed.people, seed.invites, tree, all).find((b) => b.place.id === id);

  it('counts the people here and names who reaches it from above, invites never', () => {
    const savassi = blockAt('savassi');
    expect(savassi?.invites).toHaveLength(2);
    expect(blockCount(copy, savassi!)).toBe('1 pessoa · mais 2 de cima: Ana, Marina');
    expect(blockCount(copy, blockAt('net')!)).toBe('1 pessoa');
    expect(blockCount(copy, blockAt('sp')!)).toBe('Ninguém só daqui · mais 1 de cima: Ana');
  });
});

describe('Equipe da rede roster: the invites (E-Q3, C-Q11)', () => {
  it('puts the expired first, then the newest, then by e-mail', () => {
    expect(inviteRows(seed.invites, tree, all).map((row) => row.invite.id)).toEqual([
      'i-2',
      'i-3',
      'i-4',
      'i-5',
      'i-1',
    ]);
  });

  it('shows 3 and hides the rest behind the button, opened shows all, searching has no button', () => {
    const rows = inviteRows(seed.invites, tree, all);
    expect(cutInvites(rows, false, false)).toMatchObject({ hidden: 2, toggle: true });
    expect(cutInvites(rows, false, false).shown).toHaveLength(3);
    expect(cutInvites(rows, true, false)).toMatchObject({ hidden: 0, toggle: true });
    expect(cutInvites(rows, true, false).shown).toHaveLength(5);
    expect(cutInvites(rows, false, true)).toMatchObject({ hidden: 0, toggle: false });
    expect(cutInvites(rows.slice(0, 3), false, false).toggle).toBe(false);
  });

  it('counts only the invites the place filter keeps', () => {
    const rows = inviteRows(seed.invites, tree, { search: '', placeId: 'savassi' });
    expect(rows.map((row) => row.invite.id)).toEqual(['i-4', 'i-5', 'i-1']);
    expect(cutInvites(rows, false, false).toggle).toBe(false);
  });

  it('words the button for one and for many', () => {
    expect(PT_BR_NETWORK_TEAM_COPY.invite.showMore(1)).toBe('Ver mais 1 convite');
    expect(PT_BR_NETWORK_TEAM_COPY.invite.showMore(8)).toBe('Ver mais 8 convites');
  });
});

describe('Equipe da rede tree: what a place offers (R-Q3, R-Q5)', () => {
  it('offers management then stores roles at a group, and stores then its own at a store', () => {
    const group = roleGroupsAt(seed.roles, tree.byId.get('bh')!);
    expect(group.map((g) => [g.kind, g.roles.map((r) => r.name)])).toEqual([
      ['management', ['owner', 'admin']],
      ['stores', ['manager', 'waiter']],
    ]);
    const store = roleGroupsAt(seed.roles, tree.byId.get('savassi')!);
    expect(store.map((g) => [g.kind, g.roles.map((r) => r.name)])).toEqual([
      ['stores', ['manager', 'waiter', 'courier']],
      ['store', ['sommelier']],
    ]);
  });

  it('offers only the places at or below the viewer', () => {
    const viewer = { managePlaceIds: ['sp'], grantableRoles: [] };
    expect(offeredPlaces(tree, viewer).map((place) => place.id)).toEqual(['sp', 'pinheiros']);
  });
});
