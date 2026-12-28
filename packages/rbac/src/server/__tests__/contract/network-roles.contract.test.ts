/**
 * FUT-8315 integration contract: the network's Papéis, read and written
 * through the package's own `/network-roles` routes, with the `network` and
 * `levels` ports bound over ONE database (./state-chain-db). Each case names
 * a row of the contract: who writes what where, what it answers, and what
 * then holds.
 *
 * Tree: R (network) ⊃ { G (group) ⊃ {S1, S2}, S3 }; Z is a store in no network.
 * People: `own` owns the network (DIRECTOR at org:R); `gm` manages G
 * (HEAD_LIBRARIAN at org:G); `sm` manages S1 (HEAD_LIBRARIAN linked at S1);
 * `hl` (added here) manages the network without owning it (HEAD_LIBRARIAN at org:R).
 */
import { describe, expect, it } from 'vitest';

import type { RbacResponse } from '../../context';
import type { RbacNetworkInvite } from '../../network-team-port';
import * as ptBR from '../../pt-BR';
import type { NetworkRolesRead } from '../../network-roles';
import { enrolMember } from '../fake-db';
import { memberActor } from '../server-fixtures';

import { NO_NETWORK, call, dataOf, problemsOf, world, type World } from './network-team-world';

const RBAC = ptBR.PT_BR_RBAC_MESSAGES;
const LEVELS = ptBR.PT_BR_RBAC_LEVEL_MESSAGES;
const inUse = (name: string): string => ptBR.PT_BR_RBAC_LEVEL_MESSAGES.roleInUse([name]);
const heldOutside = (name: string): string => ptBR.PT_BR_RBAC_LEVEL_MESSAGES.heldOutside([name]);

const INVITE: RbacNetworkInvite = {
  id: 'inv-1',
  email: 'novo@rede.test',
  sentAt: '2026-12-20T10:00:00.000Z',
  expiresAt: '2026-12-27T10:00:00.000Z',
  expired: false,
  accesses: [{ placeId: 'S2', roles: ['Sommelier'] }],
};

type Body = {
  validateOnly?: boolean;
  name: string;
  description: string | null;
  permissions: string[];
  level: 'stores' | 'management' | 'store';
  storeId?: string;
};

const role = (name: string, overrides: Partial<Body> = {}): Body => ({
  name,
  description: null,
  permissions: ['titles:read:all'],
  level: 'stores',
  ...overrides,
});

const actor = (userId: string, tenantId = 'S1') => memberActor(tenantId, userId);
const read = (w: World, by: string, tenantId = 'S1') => call(w.h, 'GET', '/network-roles', { actor: actor(by, tenantId) });
const create = (w: World, by: string, body: Body) => call(w.h, 'POST', '/network-roles', { actor: actor(by), body });
const patch = (w: World, by: string, id: string, body: Body) =>
  call(w.h, 'PATCH', '/network-roles/:id', { actor: actor(by), params: { id }, body });
const remove = (w: World, by: string, id: string, validateOnly = false) =>
  call(w.h, 'DELETE', '/network-roles/:id', { actor: actor(by), params: { id }, query: validateOnly ? { validateOnly: '1' } : {} });

const errorOf = (response: RbacResponse) => (response.body as { error: string }).error;
const idOf = (w: World, clientId: string, name: string): string => {
  const found = w.h.state.roles.find((r) => r.clientId === clientId && r.name === name && !r.archivedAt);
  if (!found) throw new Error(`no role ${name} at ${clientId}`);
  return found.id;
};
/** What a write may change: every role row, every grant, every link, and the audit. */
const snapshot = (w: World) =>
  JSON.stringify({
    roles: w.h.state.roles,
    assignments: w.h.state.roleAssignments,
    links: w.h.state.membershipRoles,
    audits: w.h.audits,
  });

/** The world with `hl`, who manages the network's roles without owning it. */
async function networkWorld(options: Parameters<typeof world>[1] = {}): Promise<World> {
  const w = await world({}, options);
  w.orgGrant('hl', 'HEAD_LIBRARIAN', 'R');
  w.h.directory.set('hl', { id: 'hl', email: 'hl@rede.test', name: 'Hugo Rede', image: null });
  return w;
}

describe('NR1 the read', () => {
  it('answers every place, the root roles and each store role, with people and invites holding them', async () => {
    const w = await networkWorld({ invites: [INVITE] });
    await call(w.h, 'POST', '/network-team/accesses', {
      actor: actor('own'),
      body: { people: [{ userId: 'ana', grant: [{ place: 'G', role: 'Sommelier' }] }] },
    });
    const response = await read(w, 'own');
    expect(response.status).toBe(200);
    const data = dataOf<NetworkRolesRead>(response);
    expect(data.places.map((place) => place.id)).toEqual(['R', 'G', 'S1', 'S2', 'S3']);
    const sommelier = data.roles.find((r) => r.name === 'Sommelier');
    expect(sommelier).toMatchObject({ level: 'stores', system: false, owner: false });
    expect(sommelier?.storeId).toBeUndefined();
    expect(sommelier?.holders).toEqual(
      expect.arrayContaining([
        { key: 'ana', label: 'Ana Souza', placeId: 'G', invite: false },
        { key: 'inv-1', label: 'novo@rede.test', placeId: 'S2', invite: true },
      ]),
    );
    expect(data.roles.find((r) => r.name === 'Gerente regional')).toMatchObject({ level: 'management' });
    expect(data.roles.find((r) => r.name === 'Caixa da casa')).toMatchObject({ level: 'store', storeId: 'S1' });
    expect(data.roles.find((r) => r.name === 'DIRECTOR')).toMatchObject({ system: true, owner: true });
  });

  it('marks a role of every store given only at a store itself', async () => {
    const w = await networkWorld();
    const data = dataOf<NetworkRolesRead>(await read(w, 'own'));
    expect(data.roles.find((r) => r.name === 'BRANCH_LEAD')?.onlyAtStore).toBe(true);
    expect(data.roles.find((r) => r.name === 'Sommelier')?.onlyAtStore).toBeUndefined();
  });

  it("the owner's permissions are every one; a manager's are the union where they manage", async () => {
    const w = await networkWorld();
    const owner = dataOf<NetworkRolesRead>(await read(w, 'own')).viewer;
    expect(owner.managePlaceIds).toEqual(['R', 'G', 'S1', 'S2', 'S3']);
    expect(owner.permissions).toBe('*');
    const group = dataOf<NetworkRolesRead>(await read(w, 'gm')).viewer;
    expect(group.managePlaceIds).toEqual(['G', 'S1', 'S2']);
    expect(group.permissions).toContain('roles:manage');
    expect(group.permissions).not.toContain('shift:end:any');
  });

  it('a team reader who manages no roles reads them, and manages none', async () => {
    const w = await networkWorld();
    const lead = w.h.state.roles.find((r) => r.clientId === 'R' && r.name === 'BRANCH_LEAD')!;
    const membershipId = enrolMember(w.h.state, 'S3', 'bia', 'BRANCH_LEAD');
    w.h.state.membershipRoles.push({ id: 'mr-bia', membershipId, roleId: lead.id });
    const response = await read(w, 'bia', 'S3');
    expect(response.status).toBe(200);
    expect(dataOf<NetworkRolesRead>(response).viewer).toEqual({ managePlaceIds: [], permissions: [] });
  });

  it('a store-only reader sees its store and the root above it, and nobody held or invited elsewhere', async () => {
    const w = await networkWorld({ invites: [INVITE] });
    await call(w.h, 'POST', '/network-team/accesses', {
      actor: actor('own'),
      body: { people: [{ userId: 'ana', grant: [{ place: 'G', role: 'Sommelier' }] }] },
    });
    const lead = w.h.state.roles.find((r) => r.clientId === 'R' && r.name === 'BRANCH_LEAD')!;
    const membershipId = enrolMember(w.h.state, 'S3', 'bia', 'BRANCH_LEAD');
    w.h.state.membershipRoles.push({ id: 'mr-bia', membershipId, roleId: lead.id });
    const data = dataOf<NetworkRolesRead>(await read(w, 'bia', 'S3'));
    expect(data.places.map((place) => place.id)).toEqual(['R', 'S3']);
    expect(data.roles.find((r) => r.name === 'Caixa da casa')).toBeUndefined();
    const holders = data.roles.flatMap((r) => r.holders);
    expect(holders).toEqual([{ key: 'bia', label: 'Bia Lima', placeId: 'S3', invite: false }]);
  });

  it("a group's manager sees the people and invites of its stores, and none at the root above it", async () => {
    const w = await networkWorld({ invites: [INVITE] });
    const data = dataOf<NetworkRolesRead>(await read(w, 'gm'));
    expect(data.places.map((place) => place.id)).toEqual(['R', 'G', 'S1', 'S2']);
    const holders = data.roles.flatMap((r) => r.holders.map((holder) => `${holder.label}@${holder.placeId}`));
    expect(holders.sort()).toEqual(['Gil Grupo@G', 'Sara Loja@S1', 'novo@rede.test@S2']);
  });

  it('403 for a viewer who neither manages roles nor reads the team anywhere', async () => {
    const w = await networkWorld();
    const response = await read(w, 'ana');
    expect(response.status).toBe(403);
    expect(errorOf(response)).toBe(RBAC.forbidden);
  });

  it('404 for a tenant in no network', async () => {
    const w = await networkWorld();
    const response = await read(w, 'own', NO_NETWORK);
    expect(response.status).toBe(404);
  });
});

describe('NR2 a create', () => {
  it('a root role of every store, by the owner: written at the root, audited as a role create', async () => {
    const w = await networkWorld();
    const response = await create(w, 'own', role('Bibliotecário volante', { description: 'Cobre as lojas' }));
    expect(response.status).toBe(200);
    const { id, validateOnly } = dataOf<{ id: string; validateOnly: boolean }>(response);
    expect(validateOnly).toBe(false);
    expect(w.h.state.roles.find((r) => r.id === id)).toMatchObject({ clientId: 'R', name: 'Bibliotecário volante' });
    expect(w.chain.levels.get(id)).toBe('every_store');
    expect(w.h.audits.map((a) => a.action)).toContain('role.create');
  });

  it("a store's own role, by its store's manager: written at that store", async () => {
    const w = await networkWorld();
    const response = await create(w, 'sm', role('Caixa noturno', { level: 'store', storeId: 'S1' }));
    expect(response.status).toBe(200);
    const { id } = dataOf<{ id: string }>(response);
    expect(w.h.state.roles.find((r) => r.id === id)).toMatchObject({ clientId: 'S1' });
    expect(w.chain.levels.get(id)).toBe('one_store');
  });

  it('a check writes nothing and answers no id', async () => {
    const w = await networkWorld();
    const before = snapshot(w);
    const response = await create(w, 'own', role('Bibliotecário volante', { validateOnly: true }));
    expect(response.status).toBe(200);
    expect(dataOf(response)).toEqual({ id: null, validateOnly: true });
    expect(snapshot(w)).toBe(before);
  });

  it('403 networkRole: a store manager writing a role of the network', async () => {
    const w = await networkWorld();
    const before = snapshot(w);
    const response = await create(w, 'sm', role('Do sm'));
    expect(response.status).toBe(403);
    expect(errorOf(response)).toBe(LEVELS.networkRole);
    expect(snapshot(w)).toBe(before);
  });

  it('403 forbidden: a viewer who manages roles nowhere', async () => {
    const w = await networkWorld();
    const response = await create(w, 'ana', role('Da ana'));
    expect(response.status).toBe(403);
    expect(errorOf(response)).toBe(RBAC.forbidden);
  });

  it('404 for a store the network lacks, and for a tenant in no network', async () => {
    const w = await networkWorld();
    expect((await create(w, 'own', role('Fora', { level: 'store', storeId: 'T1' }))).status).toBe(404);
    const away = await call(w.h, 'POST', '/network-roles', { actor: actor('own', NO_NETWORK), body: role('Fora') });
    expect(away.status).toBe(404);
  });

  it('409 on the name for a name taken, in any capitals, checked or written', async () => {
    const w = await networkWorld();
    for (const validateOnly of [true, false]) {
      const before = snapshot(w);
      const response = await create(w, 'own', role('sOMMELIER', { validateOnly }));
      expect(response.status).toBe(409);
      expect(problemsOf(response)).toEqual([{ path: 'name', message: RBAC.duplicateRoleName }]);
      expect(snapshot(w)).toBe(before);
    }
  });

  it("409 E-P1: a store's own role may not take a name of its network", async () => {
    const w = await networkWorld();
    const response = await create(w, 'sm', role('Turnos', { level: 'store', storeId: 'S1' }));
    expect(response.status).toBe(409);
    expect(problemsOf(response)[0]?.path).toBe('name');
  });

  it("409 on the name for a template's name", async () => {
    const w = await networkWorld();
    const response = await create(w, 'own', role('TREASURER'));
    expect(response.status).toBe(409);
    expect(problemsOf(response)).toEqual([{ path: 'name', message: RBAC.reservedRoleName }]);
  });

  it('400 for a permission the writer lacks there (escalation), with the governance audit', async () => {
    const w = await networkWorld();
    const before = w.h.state.roles.length;
    const response = await create(w, 'hl', role('Turno da noite', { permissions: ['shift:end:any'] }));
    expect(response.status).toBe(400);
    expect(w.h.state.roles.length).toBe(before);
    expect(w.h.audits.map((a) => a.action)).toEqual(['governance.reject']);
  });

  it('400 for two duties kept apart (SoD), with the governance audit, even by the owner', async () => {
    const w = await networkWorld();
    const response = await create(w, 'own', role('Aprova e escreve', { permissions: ['titles:approve', 'titles:write'] }));
    expect(response.status).toBe(400);
    expect(w.h.audits.map((a) => a.action)).toEqual(['governance.reject']);
  });

  it('422 for a body off the schema', async () => {
    const w = await networkWorld();
    const off: unknown[] = [
      { name: 'Sem descrição', permissions: [], level: 'stores' },
      { ...role('Loja sem loja'), level: 'store' },
      { ...role('Rede com loja'), storeId: 'S1' },
      { ...role('Nível novo'), level: 'every_store' },
      { ...role('A mais'), extra: true },
      role(''),
    ];
    for (const body of off) {
      const response = await call(w.h, 'POST', '/network-roles', { actor: actor('own'), body });
      expect(response.status).toBe(422);
    }
  });
});

describe('NR3 an edit', () => {
  it('a rename by the owner: written, and a check of it writes nothing', async () => {
    const w = await networkWorld();
    const id = idOf(w, 'R', 'Sommelier');
    const before = snapshot(w);
    const checked = await patch(w, 'own', id, role('Sommelier-mor', { validateOnly: true, permissions: ['titles:write'] }));
    expect(dataOf(checked)).toEqual({ id, validateOnly: true });
    expect(snapshot(w)).toBe(before);
    const written = await patch(w, 'own', id, role('Sommelier-mor', { permissions: ['titles:write'] }));
    expect(dataOf(written)).toEqual({ id, validateOnly: false });
    expect(w.h.state.roles.find((r) => r.id === id)).toMatchObject({ name: 'Sommelier-mor' });
    expect(w.h.audits.map((a) => a.action)).toContain('role.update');
  });

  it('a failed settle puts the role row back as it was, and writes nothing else', async () => {
    const w = await networkWorld();
    const id = idOf(w, 'R', 'Sommelier');
    w.h.state.roleAssignments.push({ id: 'ra-held', userId: 'bia', roleName: 'Sommelier-mor', scope: 'org:G' });
    const fields = () => {
      const { name, description, permissions, level, archivedAt } = w.h.state.roles.find((r) => r.id === id)!;
      return { name, description, permissions, level, archivedAt, chainLevel: w.chain.levels.get(id) };
    };
    const row = fields();
    const assignments = JSON.stringify(w.h.state.roleAssignments);
    w.chain.db.roleAssignment.updateMany = () => Promise.reject(new Error('connection lost'));
    const failure = await patch(w, 'own', id, role('Sommelier-mor', { permissions: ['titles:write'] })).then(
      () => null,
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(Error);
    expect(fields()).toEqual(row);
    expect(JSON.stringify(w.h.state.roleAssignments)).toBe(assignments);
  });

  it('a failed settle of a create takes the new row away', async () => {
    const w = await networkWorld();
    w.h.state.roleAssignments.push({ id: 'ra-held', userId: 'bia', roleName: 'Volante', scope: 'org:G' });
    const before = w.h.state.roles.filter((r) => !r.archivedAt).length;
    w.chain.db.roleAssignment.updateMany = () => Promise.reject(new Error('connection lost'));
    await create(w, 'own', role('Volante')).catch(() => null);
    expect(w.h.state.roles.filter((r) => !r.archivedAt && r.name === 'Volante')).toEqual([]);
    expect(w.h.state.roles.filter((r) => !r.archivedAt).length).toBe(before);
  });

  it('404 for an id that is no live role of the network', async () => {
    const w = await networkWorld();
    expect((await patch(w, 'own', 'no-such-role', role('X'))).status).toBe(404);
    const away = w.h.state.roles.find((r) => r.clientId === 'Z');
    const elsewhere = away?.id ?? 'role-of-Z';
    expect((await patch(w, 'own', elsewhere, role('X'))).status).toBe(404);
  });

  it('403 networkRole: a group manager editing a root role', async () => {
    const w = await networkWorld();
    const response = await patch(w, 'gm', idOf(w, 'R', 'Sommelier'), role('Sommelier'));
    expect(response.status).toBe(403);
    expect(errorOf(response)).toBe(LEVELS.networkRole);
  });

  it("a manager above a store edits its own role (R-P3)", async () => {
    const w = await networkWorld();
    const id = idOf(w, 'S1', 'Caixa da casa');
    const response = await patch(w, 'gm', id, role('Caixa da casa', { level: 'store', storeId: 'S1', permissions: ['titles:write'] }));
    expect(response.status).toBe(200);
  });

  it("400 levelOwner: a role never moves between its store and the network", async () => {
    const w = await networkWorld();
    const response = await patch(w, 'own', idOf(w, 'S1', 'Caixa da casa'), role('Caixa da casa'));
    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe(LEVELS.levelOwner);
  });

  it('409 on the name: a rename onto a name taken, in any capitals', async () => {
    const w = await networkWorld();
    const response = await patch(w, 'own', idOf(w, 'R', 'Sommelier'), role('TURNOS'));
    expect(response.status).toBe(409);
    expect(problemsOf(response)[0]?.path).toBe('name');
  });

  it('409 heldOutside: a role held at a store may not narrow to the management', async () => {
    const w = await networkWorld();
    await call(w.h, 'POST', '/network-team/accesses', {
      actor: actor('own'),
      body: { people: [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }] },
    });
    const before = snapshot(w);
    const response = await patch(w, 'own', idOf(w, 'R', 'Sommelier'), role('Sommelier', { level: 'management' }));
    expect(response.status).toBe(409);
    expect(snapshot(w)).toBe(before);
  });

  it('409 heldOutside: a role a pending invite holds at a store may not narrow to the management', async () => {
    const w = await networkWorld({ invites: [INVITE] });
    for (const validateOnly of [true, false]) {
      const before = snapshot(w);
      const body = role('Sommelier', { level: 'management', validateOnly });
      const response = await patch(w, 'own', idOf(w, 'R', 'Sommelier'), body);
      expect(response.status).toBe(409);
      expect(errorOf(response)).toBe(heldOutside('novo@rede.test'));
      expect(snapshot(w)).toBe(before);
    }
  });

  it('400 for an escalation, with the governance audit', async () => {
    const w = await networkWorld();
    const response = await patch(w, 'hl', idOf(w, 'R', 'Sommelier'), role('Sommelier', { permissions: ['shift:end:any'] }));
    expect(response.status).toBe(400);
    expect(w.h.audits.map((a) => a.action)).toEqual(['governance.reject']);
  });
});

describe('NR4 a system role', () => {
  it('its description and permissions are the root’s override of the template', async () => {
    const w = await networkWorld();
    const id = idOf(w, 'R', 'TREASURER');
    const response = await patch(w, 'own', id, role('TREASURER', { description: 'Só o caixa', permissions: ['budget:manage'] }));
    expect(response.status).toBe(200);
    expect(dataOf(response)).toEqual({ id, validateOnly: false });
    expect(w.h.state.roles.find((r) => r.clientId === 'R' && r.name === 'TREASURER' && !r.archivedAt)).toMatchObject({
      description: 'Só o caixa',
      permissions: '["budget:manage"]',
    });
  });

  it('a check of the override writes nothing', async () => {
    const w = await networkWorld();
    const before = snapshot(w);
    const id = idOf(w, 'R', 'TREASURER');
    const response = await patch(w, 'own', id, role('TREASURER', { validateOnly: true, permissions: ['budget:manage'] }));
    expect(dataOf(response)).toEqual({ id, validateOnly: true });
    expect(snapshot(w)).toBe(before);
  });

  it('409 reservedRoleName on the name: its name never changes', async () => {
    const w = await networkWorld();
    const response = await patch(w, 'own', idOf(w, 'R', 'TREASURER'), role('Tesouraria da rede'));
    expect(response.status).toBe(409);
    expect(problemsOf(response)).toEqual([{ path: 'name', message: RBAC.reservedRoleName }]);
  });

  it('400 templateNotEditable: its level never changes', async () => {
    const w = await networkWorld();
    const response = await patch(w, 'own', idOf(w, 'R', 'TREASURER'), role('TREASURER', { level: 'management' }));
    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe(RBAC.templateNotEditable);
  });

  it('400 templateNotEditable: it is never deleted', async () => {
    const w = await networkWorld();
    const before = snapshot(w);
    const response = await remove(w, 'own', idOf(w, 'R', 'TREASURER'));
    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe(RBAC.templateNotEditable);
    expect(snapshot(w)).toBe(before);
  });

  it('403: the owner role is read-only, to its edit and to its delete', async () => {
    const w = await networkWorld();
    const before = snapshot(w);
    const id = idOf(w, 'R', 'DIRECTOR');
    const edited = await patch(w, 'own', id, role('DIRECTOR', { permissions: ['titles:read:all'] }));
    expect(edited.status).toBe(403);
    expect((await remove(w, 'own', id)).status).toBe(403);
    expect(snapshot(w)).toBe(before);
  });
});

describe('NR5 a delete', () => {
  it('archives a role nobody holds; a check of it writes nothing', async () => {
    const w = await networkWorld();
    const id = idOf(w, 'R', 'Turnos');
    const before = snapshot(w);
    const checked = await remove(w, 'own', id, true);
    expect(dataOf(checked)).toEqual({ id, validateOnly: true });
    expect(snapshot(w)).toBe(before);
    const removed = await remove(w, 'own', id);
    expect(dataOf(removed)).toEqual({ id, validateOnly: false });
    expect(w.h.state.roles.find((r) => r.id === id)?.archivedAt).toBeTruthy();
    expect(w.h.audits.map((a) => a.action)).toContain('role.delete');
  });

  it('409 C-P5 roleInUse: a role held anywhere stays, checked or not', async () => {
    const w = await networkWorld();
    await call(w.h, 'POST', '/network-team/accesses', {
      actor: actor('own'),
      body: { people: [{ userId: 'ana', grant: [{ place: 'S3', role: 'Turnos' }] }] },
    });
    const id = idOf(w, 'R', 'Turnos');
    for (const validateOnly of [true, false]) {
      const before = snapshot(w);
      const response = await remove(w, 'own', id, validateOnly);
      expect(response.status).toBe(409);
      expect(errorOf(response)).toBe(inUse('Ana Souza'));
      expect(snapshot(w)).toBe(before);
    }
  });

  it('409 C-P5 roleInUse: a role held only by a pending invite stays, checked or not', async () => {
    const w = await networkWorld({ invites: [{ ...INVITE, accesses: [{ placeId: 'S3', roles: ['Turnos'] }] }] });
    const id = idOf(w, 'R', 'Turnos');
    for (const validateOnly of [true, false]) {
      const before = snapshot(w);
      const response = await remove(w, 'own', id, validateOnly);
      expect(response.status).toBe(409);
      expect(errorOf(response)).toBe(inUse('novo@rede.test'));
      expect(snapshot(w)).toBe(before);
    }
  });

  it('404 for an id that is no live role of the network', async () => {
    const w = await networkWorld();
    const id = idOf(w, 'R', 'Turnos');
    await remove(w, 'own', id);
    expect((await remove(w, 'own', id)).status).toBe(404);
  });

  it('403 networkRole: a store manager deleting a root role', async () => {
    const w = await networkWorld();
    const response = await remove(w, 'sm', idOf(w, 'R', 'Turnos'));
    expect(response.status).toBe(403);
    expect(errorOf(response)).toBe(LEVELS.networkRole);
  });
});

describe('NR6 a root role change reaches every store of the network', () => {
  it('a permission added at the root is held at a store below the group and at the one beside it', async () => {
    const net = await networkWorld();
    await call(net.h, 'POST', '/network-team/accesses', {
      actor: actor('own'),
      body: {
        people: [
          { userId: 'ana', grant: [{ place: 'S2', role: 'Sommelier' }] },
          { userId: 'bia', grant: [{ place: 'S3', role: 'Sommelier' }] },
        ],
      },
    });
    const before = await net.holds('ana', 'S2', 'copies:read');
    expect(before).toBe(false);
    const response = await patch(net, 'own', idOf(net, 'R', 'Sommelier'), role('Sommelier', { permissions: ['titles:write', 'copies:read'] }));
    expect(response.status).toBe(200);
    await expect(net.holds('ana', 'S2', 'copies:read')).resolves.toBe(true);
    await expect(net.holds('bia', 'S3', 'copies:read')).resolves.toBe(true);
  });
});
