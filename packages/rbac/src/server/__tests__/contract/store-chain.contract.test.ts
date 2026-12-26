/**
 * FUT-8315 integration contract: a store's read of the chain above it
 * (`GET /store-chain`), what its Equipe and Papéis show under "Da rede", through
 * the package's own route with the `network` and `levels` ports bound over ONE
 * database (./state-chain-db).
 *
 * Tree: R (network) ⊃ { G (group) ⊃ {S1, S2}, S3 }.
 * People: `own` owns the network (DIRECTOR at org:R); `gm` manages G
 * (HEAD_LIBRARIAN at org:G); `sm` manages S1 (HEAD_LIBRARIAN linked at S1).
 */
import { describe, expect, it } from 'vitest';

import type { RbacNetworkPlace } from '../../network-team-port';
import { assignRole, enrolMember } from '../fake-db';
import { memberActor } from '../server-fixtures';

import { call, dataOf, save, world } from './network-team-world';

interface ChainRole {
  id: string;
  name: string;
  level: string;
  storeId?: string;
  system: boolean;
  owner: boolean;
  permissions: readonly string[] | '*';
  holders: { key: string; placeId: string; invite: boolean }[];
}

interface Chain {
  storeId: string;
  places: RbacNetworkPlace[];
  roles: ChainRole[];
  viewer: { permissions: readonly string[] | '*' };
  people: { userId: string; name: string; accesses: { placeId: string; roles: string[] }[] }[];
  elsewhere: string[];
  rolesContact: string;
}

const read = (w: { h: Parameters<typeof call>[0] }, userId: string, store = 'S1') =>
  call(w.h, 'GET', '/store-chain', { actor: memberActor(store, userId) });

describe('SC1 a store in no network reads nothing', () => {
  it('answers null when the store belongs to no network, so both screens stay as today', async () => {
    const w = await world({ network: { places: () => Promise.resolve([]), messages: {} } } as never);
    const response = await read(w, 'sm');
    expect(response.status).toBe(200);
    expect(dataOf<Chain | null>(response)).toBeNull();
  });
});

describe('SC2 the store and every place above it', () => {
  it('lists S1, G and R in the tree order, never the sibling store nor S3', async () => {
    const w = await world();
    const chain = dataOf<Chain>(await read(w, 'sm'));
    expect(chain.storeId).toBe('S1');
    expect(chain.places.map((place) => place.id)).toEqual(['R', 'G', 'S1']);
  });
});

describe('SC3 "Da rede": who works here through an access above the store', () => {
  it('shows the network owner and the group manager with their accesses above, not the store’s own manager', async () => {
    const w = await world();
    await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }]);
    const chain = dataOf<Chain>(await read(w, 'sm'));
    expect(chain.people.map((person) => person.userId).sort()).toEqual(['gm', 'own']);
    expect(chain.people.find((person) => person.userId === 'gm')?.accesses).toEqual([
      { placeId: 'G', roles: ['HEAD_LIBRARIAN'] },
    ]);
    expect(chain.people.find((person) => person.userId === 'own')).toMatchObject({ name: 'Olga Dona' });
  });

  it('a store manager reads the accesses above the store although they cannot read the group', async () => {
    const w = await world();
    await expect(w.holds('sm', 'org:G', 'team:read')).resolves.toBe(false);
    const chain = dataOf<Chain>(await read(w, 'sm'));
    expect(chain.people.some((person) => person.accesses.some((access) => access.placeId === 'G'))).toBe(true);
  });
});

describe('SC4 who also works at another store', () => {
  it('names a person of this store who has an access at another store, and nobody whose accesses all reach here', async () => {
    const w = await world();
    const bia = enrolMember(w.h.state, 'S1', 'bia', 'Sommelier');
    const sommelier = w.h.state.roles.find((role) => role.clientId === 'R' && role.name === 'Sommelier')!;
    w.h.state.membershipRoles.push({ id: 'mr-bia', membershipId: bia, roleId: sommelier.id });
    await save(w.h, 'own', [{ userId: 'bia', grant: [{ place: 'S3', role: 'Sommelier' }] }]);
    const chain = dataOf<Chain>(await read(w, 'sm'));
    expect(chain.elsewhere).toEqual(['bia']);
  });
});

describe('SC5 the roles this store may see by name', () => {
  it('has the network’s roles and S1’s own, never another store’s own role', async () => {
    const w = await world();
    w.role('S2', 'Caixa da S2', 'one_store', ['titles:write']);
    const chain = dataOf<Chain>(await read(w, 'sm'));
    const names = chain.roles.map((role) => role.name);
    expect(names).toEqual(expect.arrayContaining(['Sommelier', 'Gerente regional', 'Caixa da casa', 'DIRECTOR']));
    expect(names).not.toContain('Caixa da S2');
    expect(chain.roles.find((role) => role.name === 'Caixa da casa')).toMatchObject({ level: 'store', storeId: 'S1' });
    expect(chain.roles.find((role) => role.name === 'Sommelier')).toMatchObject({
      level: 'stores',
      system: false,
      permissions: ['titles:write'],
    });
    expect(chain.roles.find((role) => role.name === 'Sommelier')?.storeId).toBeUndefined();
    // A seeded template is SYSTEM by the catalogue's one predicate (FUT-9012).
    expect(chain.roles.find((role) => role.name === 'DIRECTOR')).toMatchObject({ system: true });
  });

  it('carries every role S1 owns at any level as S1’s, read from the owner (FUT-8315 F1)', async () => {
    const w = await world();
    w.role('S1', 'Caixa da loja', 'every_store', ['titles:write']);
    w.role('S2', 'Caixa da S2 inteira', 'every_store', ['titles:write']);
    const chain = dataOf<Chain>(await read(w, 'sm'));
    // sp#1645 (panelRowLevel): a store's own role kept at every_store reads at the panel's store level.
    expect(chain.roles.find((role) => role.name === 'Caixa da loja')).toMatchObject({ level: 'store', storeId: 'S1' });
    expect(chain.roles.map((role) => role.name)).not.toContain('Caixa da S2 inteira');
    expect(chain.roles.find((role) => role.name === 'Sommelier')?.storeId).toBeUndefined();
  });

  it('a role’s holders are only the people who reach this store', async () => {
    const w = await world();
    await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }]);
    await save(w.h, 'own', [{ userId: 'bia', grant: [{ place: 'G', role: 'Sommelier' }] }]);
    const chain = dataOf<Chain>(await read(w, 'sm'));
    expect(chain.roles.find((role) => role.name === 'Sommelier')?.holders).toEqual([
      { key: 'bia', label: 'Bia Lima', placeId: 'G', invite: false },
    ]);
  });

  it('marks the owner role, read only', async () => {
    const w = await world();
    const chain = dataOf<Chain>(await read(w, 'sm'));
    const owners = chain.roles.filter((role) => role.owner).map((role) => role.name);
    expect(owners.length).toBeGreaterThan(0);
    expect(owners).not.toContain('Sommelier');
  });
});

describe('SC6 the viewer and whom to ask', () => {
  it('carries what the viewer holds at the store, and the root’s roles manager as the contact', async () => {
    const w = await world();
    const chain = dataOf<Chain>(await read(w, 'sm'));
    expect(chain.viewer.permissions).toContain('team:read');
    expect(chain.rolesContact).toBe('Olga Dona');
  });
});

describe('SC7 who may read it', () => {
  it('refuses 403 a person with no team:read at the store', async () => {
    const w = await world();
    enrolMember(w.h.state, 'S1', 'bia', 'Sommelier');
    assignRole(w.h.state, 'bia', 'Sommelier', 'S1');
    const response = await read(w, 'bia');
    expect(response.status).toBe(403);
  });
});
