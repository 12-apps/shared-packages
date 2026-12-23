/**
 * FUT-8305 integration contract (carried to FUT-8306): the network team read
 * and its one-act save, through the package's own routes, with the `network`
 * and `levels` ports bound over ONE database (./state-chain-db). Each case says
 * who saves what where, and what then holds.
 *
 * Tree: R (network) ⊃ { G (group) ⊃ {S1, S2}, S3 }.
 * People: `own` owns the network (DIRECTOR at org:R); `gm` manages G
 * (HEAD_LIBRARIAN at org:G); `sm` manages S1 (HEAD_LIBRARIAN linked at S1).
 */
import { describe, expect, it } from 'vitest';

import type { RbacRequest, RbacResponse } from '../../context';
import type { RbacNetworkPlace } from '../../network-team-port';
import * as ptBR from '../../pt-BR';
import { assignRole, enrolMember, seedRole } from '../fake-db';
import { createTestHost, memberActor, type TestHost } from '../server-fixtures';

import { scopeParent, stateChainDb, type StateChain } from './state-chain-db';

const COPY = ptBR as Record<string, unknown>;
const NETWORK = COPY.PT_BR_RBAC_NETWORK_MESSAGES as Record<string, unknown>;
const say = (key: string, arg?: string): string => {
  const value = NETWORK[key];
  return typeof value === 'function' ? (value as (a?: string) => string)(arg) : (value as string);
};

const TREE: RbacNetworkPlace[] = [
  { id: 'R', name: 'Rede', parentId: null, kind: 'network' },
  { id: 'G', name: 'Grupo Sul', parentId: 'R', kind: 'group' },
  { id: 'S1', name: 'Loja 1', parentId: 'G', kind: 'store' },
  { id: 'S2', name: 'Loja 2', parentId: 'G', kind: 'store' },
  { id: 'S3', name: 'Loja 3', parentId: 'R', kind: 'store' },
];

type Level = 'every_store' | 'management' | 'one_store';

interface World {
  h: TestHost;
  chain: StateChain;
  orgGrant(userId: string, roleName: string, place: string): void;
  holds(userId: string, scope: string, permission?: string): Promise<boolean>;
}

async function world(): Promise<World> {
  let chain: StateChain | null = null;
  const h = createTestHost({
    scopeParent,
    warmScope: () => Promise.resolve(),
    levels: { db: () => Promise.resolve(chain!.db), messages: COPY.PT_BR_RBAC_LEVEL_MESSAGES },
    network: { places: () => Promise.resolve(TREE), messages: NETWORK },
  } as never);
  chain = stateChainDb(h.state, h.db);
  const bound = chain;
  await h.api.seedTenantRoles('R');
  const role = (clientId: string, name: string, level: Level, permissions: string[]): void => {
    bound.levels.set(seedRole(h.state, { clientId, name, permissions }), level);
  };
  role('R', 'Sommelier', 'every_store', ['titles:write']);
  role('R', 'Gerente regional', 'management', ['titles:write']);
  role('R', 'Turnos', 'every_store', ['shift:end:any']);
  role('S1', 'Caixa da casa', 'one_store', ['titles:write']);
  const orgGrant = (userId: string, roleName: string, place: string): void => {
    assignRole(h.state, userId, roleName, `org:${place}`);
    bound.owners.set(`${userId}|${roleName}|org:${place}`, 'R');
  };
  orgGrant('own', 'DIRECTOR', 'R');
  orgGrant('gm', 'HEAD_LIBRARIAN', 'G');
  const head = h.state.roles.find((r) => r.clientId === 'R' && r.name === 'HEAD_LIBRARIAN')!;
  const sm = enrolMember(h.state, 'S1', 'sm', 'HEAD_LIBRARIAN');
  h.state.membershipRoles.push({ id: `mr-sm`, membershipId: sm, roleId: head.id });
  for (const [id, name] of [
    ['own', 'Olga Dona'],
    ['gm', 'Gil Grupo'],
    ['sm', 'Sara Loja'],
    ['ana', 'Ana Souza'],
    ['bia', 'Bia Lima'],
  ]) {
    h.directory.set(id!, { id: id!, email: `${id}@rede.test`, name: name!, image: null });
  }
  const holds = async (userId: string, scope: string, permission = 'titles:write') =>
    (await h.api.guards.getActorPermissions(memberActor('S1', userId), scope)).has(permission as never);
  return { h, chain, orgGrant, holds };
}

function call(h: TestHost, method: string, path: string, request: Partial<RbacRequest> & { actor: RbacRequest['actor'] }): Promise<RbacResponse> {
  const found = h.api.routes.find((r) => r.method === method && r.path === path);
  if (!found) throw new Error(`No route ${method} ${path}`);
  return found.handle({ params: {}, query: {}, ...request });
}

type Access = { place: string; role: string };
const save = (h: TestHost, by: string, people: { userId: string; grant?: Access[]; revoke?: Access[] }[], validateOnly?: boolean) =>
  call(h, 'POST', '/network-team/accesses', {
    actor: memberActor('S1', by),
    body: { ...(validateOnly === undefined ? {} : { validateOnly }), people },
  });
const problemsOf = (response: RbacResponse) => (response.body as { problems: { path: string; message: string }[] }).problems;
const dataOf = <T,>(response: RbacResponse): T => (response.body as { data: T }).data;

describe('NT1 an access covers its place and below, never above', () => {
  it('a root role given at a group reaches the group and its stores, not the sibling store nor the root', async () => {
    const w = await world();
    const response = await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'G', role: 'Sommelier' }] }]);
    expect(response.status).toBe(200);
    await expect(w.holds('ana', 'S1')).resolves.toBe(true);
    await expect(w.holds('ana', 'S2')).resolves.toBe(true);
    await expect(w.holds('ana', 'org:G')).resolves.toBe(true);
    await expect(w.holds('ana', 'S3')).resolves.toBe(false);
    await expect(w.holds('ana', 'org:R')).resolves.toBe(false);
    expect(w.chain.ownerOf({ userId: 'ana', roleName: 'Sommelier', scope: 'org:G' })).toBe('R');
  });
});

describe('NT2 item 11: a store access enrols the person at the store', () => {
  it('a person with no membership at S3 gets one, the link, and shows in S3’s Equipe', async () => {
    const w = await world();
    const response = await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }]);
    expect(response.status).toBe(200);
    const membership = w.h.state.memberships.find((m) => m.userId === 'ana' && m.clientId === 'S3');
    expect(membership).toMatchObject({ active: true, role: 'Sommelier' });
    await expect(w.holds('ana', 'S3')).resolves.toBe(true);
    await expect(w.holds('ana', 'S1')).resolves.toBe(false);
    const page = await w.h.api.team.listTeamPage('S3', { page: 1, pageSize: 20 });
    expect(page.data.map((member) => member.userId)).toContain('ana');
  });

  it('NT3 revoking the last store access keeps the membership; only the link goes', async () => {
    const w = await world();
    await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }]);
    const response = await save(w.h, 'own', [{ userId: 'ana', revoke: [{ place: 'S3', role: 'Sommelier' }] }]);
    expect(response.status).toBe(200);
    expect(w.h.state.memberships.some((m) => m.userId === 'ana' && m.clientId === 'S3')).toBe(true);
    await expect(w.holds('ana', 'S3')).resolves.toBe(false);
  });

  it('the enrolment and the links are one bulk statement each, in one transaction', async () => {
    const w = await world();
    const before = w.h.calls.length;
    await save(w.h, 'own', [
      { userId: 'ana', grant: [{ place: 'S2', role: 'Sommelier' }, { place: 'S3', role: 'Sommelier' }] },
      { userId: 'bia', grant: [{ place: 'S3', role: 'Sommelier' }] },
    ]);
    const writes = w.h.calls.slice(before).filter((c) => /create|delete|update/i.test(c.op));
    expect(writes.map((c) => c.op)).toEqual(['membership.createMany', 'membershipRole.createMany']);
    expect(new Set(writes.map((c) => c.txId)).size).toBe(1);
    expect(w.h.state.memberships.filter((m) => ['ana', 'bia'].includes(m.userId))).toHaveLength(3);
  });
});

describe('NT4 all or none', () => {
  it('one refused access writes nothing, and every problem has its path', async () => {
    const w = await world();
    const assignments = w.h.state.roleAssignments.length;
    const memberships = w.h.state.memberships.length;
    const response = await save(w.h, 'gm', [
      { userId: 'ana', grant: [{ place: 'S1', role: 'Sommelier' }, { place: 'X', role: 'Sommelier' }] },
      { userId: 'bia', grant: [{ place: 'R', role: 'Sommelier' }] },
    ]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([
      { path: 'people.0.grant.1.place', message: say('placeOutside') },
      { path: 'people.1.grant.0', message: say('placeNotReached') },
    ]);
    expect(w.h.state.roleAssignments).toHaveLength(assignments);
    expect(w.h.state.memberships).toHaveLength(memberships);
  });

  it('an unknown person is refused', async () => {
    const w = await world();
    const response = await save(w.h, 'own', [{ userId: 'ghost', grant: [{ place: 'G', role: 'Sommelier' }] }]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([{ path: 'people.0.userId', message: say('unknownPerson') }]);
  });
});

describe('NT5 the writer’s ceiling (R-Q5)', () => {
  it('a group manager cannot give a role with a permission they do not hold, nor an owner role', async () => {
    const w = await world();
    const response = await save(w.h, 'gm', [
      { userId: 'ana', grant: [{ place: 'G', role: 'Turnos' }, { place: 'S1', role: 'DIRECTOR' }] },
    ]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([
      { path: 'people.0.grant.0', message: say('roleNotHeld', 'Turnos') },
      { path: 'people.0.grant.1', message: say('ownerOnly', 'DIRECTOR') },
    ]);
  });

  it('a store manager cannot change a person who has an access above, at a place they do not manage', async () => {
    const w = await world();
    w.orgGrant('bia', 'Sommelier', 'G');
    const response = await save(w.h, 'sm', [{ userId: 'bia', grant: [{ place: 'S1', role: 'Sommelier' }] }]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([{ path: 'people.0.grant.0', message: say('fromAbove', 'Bia Lima') }]);
  });

  it('a store manager gives a root role at their own store', async () => {
    const w = await world();
    const response = await save(w.h, 'sm', [{ userId: 'ana', grant: [{ place: 'S1', role: 'Sommelier' }] }]);
    expect(response.status).toBe(200);
    await expect(w.holds('ana', 'S1')).resolves.toBe(true);
  });
});

describe('NT6 E-Q4: a role that is not at the place', () => {
  it('a management role at a store, and a store’s own role at a group, are refused with the contract copy', async () => {
    const w = await world();
    const response = await save(w.h, 'own', [
      { userId: 'ana', grant: [{ place: 'S1', role: 'Gerente regional' }, { place: 'G', role: 'Caixa da casa' }] },
    ]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([
      { path: 'people.0.grant.0', message: 'Gerente regional não existe nas lojas. Escolha outro papel.' },
      { path: 'people.0.grant.1', message: 'Caixa da casa não existe aqui. Escolha outro papel.' },
    ]);
  });

  it('a store’s own one_store role is given at that store', async () => {
    const w = await world();
    const response = await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S1', role: 'Caixa da casa' }] }]);
    expect(response.status).toBe(200);
    await expect(w.holds('ana', 'S1')).resolves.toBe(true);
  });
});

describe('NT7 R-Q6: the same access twice is one', () => {
  it('two entries for one place and role grant once and audit once', async () => {
    const w = await world();
    const response = await save(w.h, 'own', [
      { userId: 'ana', grant: [{ place: 'G', role: 'Sommelier' }, { place: 'G', role: 'Sommelier' }] },
    ]);
    expect(dataOf<{ results: unknown[] }>(response).results).toEqual([
      { userId: 'ana', granted: [{ place: 'G', role: 'Sommelier' }], revoked: [] },
    ]);
    expect(w.h.audits.filter((a) => a.action === 'team.role_grant')).toHaveLength(1);
  });

  it('one role given and taken at one place is refused', async () => {
    const w = await world();
    const response = await save(w.h, 'own', [
      { userId: 'ana', grant: [{ place: 'G', role: 'Sommelier' }], revoke: [{ place: 'G', role: 'Sommelier' }] },
    ]);
    expect(problemsOf(response)).toEqual([{ path: 'people.0.revoke.0', message: say('grantAndRevoke', 'Sommelier') }]);
  });
});

describe('NT8 R-Q7: the network keeps an owner', () => {
  it('the last owner of the network cannot be taken off (409), and nothing changes', async () => {
    const w = await world();
    const response = await save(w.h, 'own', [{ userId: 'own', revoke: [{ place: 'R', role: 'DIRECTOR' }] }]);
    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: say('lastNetworkOwner') });
    await expect(w.holds('own', 'org:R')).resolves.toBe(true);
  });

  it('with a second owner, the first may leave', async () => {
    const w = await world();
    w.orgGrant('bia', 'DIRECTOR', 'R');
    const response = await save(w.h, 'own', [{ userId: 'own', revoke: [{ place: 'R', role: 'DIRECTOR' }] }]);
    expect(response.status).toBe(200);
    await expect(w.holds('own', 'org:R')).resolves.toBe(false);
  });
});

describe('NT9 audit and validateOnly', () => {
  it('one event per access, at the place it was given at', async () => {
    const w = await world();
    await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'G', role: 'Sommelier' }, { place: 'S3', role: 'Sommelier' }] }]);
    expect(w.h.audits).toEqual([
      expect.objectContaining({ clientId: 'G', action: 'team.role_grant', resourceId: 'ana', after: { roleName: 'Sommelier', placeId: 'G', scope: 'org:G' } }),
      expect.objectContaining({ clientId: 'S3', action: 'team.role_grant', resourceId: 'ana', after: { roleName: 'Sommelier', placeId: 'S3', scope: 'S3' } }),
    ]);
  });

  it('validateOnly answers what would change and writes nothing', async () => {
    const w = await world();
    const memberships = w.h.state.memberships.length;
    const response = await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }], true);
    expect(dataOf(response)).toEqual({
      validateOnly: true,
      results: [{ userId: 'ana', granted: [{ place: 'S3', role: 'Sommelier' }], revoked: [] }],
    });
    expect(w.h.state.memberships).toHaveLength(memberships);
    expect(w.h.audits).toEqual([]);
  });
});

describe('NT10 the read', () => {
  it('by person, each access at its origin; by place, the people from above counted, two named', async () => {
    const w = await world();
    w.orgGrant('ana', 'Sommelier', 'G');
    const person = await call(w.h, 'GET', '/network-team', { actor: memberActor('S1', 'own'), query: { view: 'person' } });
    const snapshot = dataOf<{ people: { userId: string; accesses: unknown[] }[]; blocks?: unknown }>(person);
    expect(snapshot.people.find((p) => p.userId === 'ana')?.accesses).toEqual([{ placeId: 'G', roles: ['Sommelier'] }]);
    expect(snapshot.blocks).toBeUndefined();
    const place = await call(w.h, 'GET', '/network-team', { actor: memberActor('S1', 'own'), query: { view: 'place' } });
    const blocks = dataOf<{ blocks: { placeId: string; userIds: string[]; fromAbove: unknown }[] }>(place).blocks;
    expect(blocks.map((b) => b.placeId)).toEqual(['R', 'G', 'S1', 'S2', 'S3']);
    expect(blocks.find((b) => b.placeId === 'S1')).toEqual({
      placeId: 'S1',
      userIds: ['sm'],
      fromAbove: { count: 3, names: ['Ana', 'Gil'] },
    });
  });

  it('a store manager reads their store only, and manages only it', async () => {
    const w = await world();
    const response = await call(w.h, 'GET', '/network-team', { actor: memberActor('S1', 'sm'), query: {} });
    const snapshot = dataOf<{ places: { id: string }[]; people: { userId: string }[]; viewer: { managePlaceIds: string[]; grantableRoles: string[] } }>(response);
    expect(snapshot.places.map((p) => p.id)).toEqual(['R', 'G', 'S1']);
    expect(snapshot.people.map((p) => p.userId)).toEqual(['sm']);
    expect(snapshot.viewer.managePlaceIds).toEqual(['S1']);
    expect(snapshot.viewer.grantableRoles).toContain('Sommelier');
    expect(snapshot.viewer.grantableRoles).not.toContain('DIRECTOR');
    expect(snapshot.viewer.grantableRoles).not.toContain('Turnos');
  });

  it('nobody with no team access anywhere reads it (403)', async () => {
    const w = await world();
    const response = await call(w.h, 'GET', '/network-team', { actor: memberActor('S1', 'ana'), query: {} });
    expect(response.status).toBe(403);
  });
});

describe('NT11 R1-code-4: a store’s own grant route resolves the linked role along the chain', () => {
  it('a store grants its network’s every_store role through POST /team/:userId/roles', async () => {
    const w = await world();
    enrolMember(w.h.state, 'S1', 'ana', 'CLERK');
    const response = await call(w.h, 'POST', '/team/:userId/roles', {
      actor: memberActor('S1', 'own'),
      params: { userId: 'ana' },
      body: { role: 'Sommelier' },
    });
    expect(response.status).toBe(200);
    await expect(w.holds('ana', 'S1')).resolves.toBe(true);
    const revoke = await call(w.h, 'DELETE', '/team/:userId/roles/:role', {
      actor: memberActor('S1', 'own'),
      params: { userId: 'ana', role: 'Sommelier' },
    });
    expect(revoke.status).toBe(200);
    await expect(w.holds('ana', 'S1')).resolves.toBe(false);
  });

  it('a management role is not a store’s to link (404)', async () => {
    const w = await world();
    enrolMember(w.h.state, 'S1', 'ana', 'CLERK');
    const response = await call(w.h, 'POST', '/team/:userId/roles', {
      actor: memberActor('S1', 'own'),
      params: { userId: 'ana' },
      body: { role: 'Gerente regional' },
    });
    expect(response.status).toBe(404);
  });
});
