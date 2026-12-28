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

import { DEMO_CATALOG } from '../../../__tests__/demo-catalog';
import type { GovernanceCatalog } from '../../../governance';
import type { RbacAuditEntry } from '../../context';
import { memberActor } from '../server-fixtures';

import * as ptBR from '../../pt-BR';
import { enrolMember, seedRole } from '../fake-db';
import { call, dataOf, problemsOf, save, say, world, type World } from './network-team-world';
import { foreignKeyViolation } from './state-chain-db';

describe('NT1 an access covers its place and below, never above', () => {
  it('a seeded template on the panel is SYSTEM, with its catalog label; a tenant role keeps its name (FUT-9012)', async () => {
    const w = await world();
    const read = await call(w.h, 'GET', '/network-team', { actor: memberActor('S1', 'own'), query: { view: 'person' } });
    const roles = dataOf<{ roles: { name: string; label: string }[] }>(read).roles;
    expect(roles.find((role) => role.name === 'HEAD_LIBRARIAN')?.label).toBe('Bibliotecário-chefe');
    expect(roles.find((role) => role.name === 'Sommelier')?.label).toBe('Sommelier');
  });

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

  it('R1-code-1 a grant on a disabled membership is refused whole: nothing written, nothing audited', async () => {
    const w = await world();
    enrolMember(w.h.state, 'S2', 'bia', 'HEAD_LIBRARIAN', { active: false });
    const counts = () => ({ links: w.h.state.membershipRoles.length, memberships: w.h.state.memberships.length });
    const before = counts();
    const response = await save(w.h, 'own', [
      { userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] },
      { userId: 'bia', grant: [{ place: 'S2', role: 'Sommelier' }] },
    ]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([{ path: 'people.1.grant.0', message: say('memberDisabled', 'Bia Lima') }]);
    expect(counts()).toEqual(before);
    expect(w.h.state.memberships.find((m) => m.userId === 'bia' && m.clientId === 'S2')).toMatchObject({ active: false });
    expect(w.h.audits).toEqual([]);
  });

  it('the enrolment and the links are one bulk statement each, in one transaction', async () => {
    const w = await world();
    const before = w.h.calls.length;
    await save(w.h, 'own', [
      { userId: 'ana', grant: [{ place: 'S2', role: 'Sommelier' }, { place: 'S3', role: 'Sommelier' }] },
      { userId: 'bia', grant: [{ place: 'S3', role: 'Sommelier' }] },
    ]);
    const writes = w.h.calls.slice(before).filter((c) => /create|delete|update/i.test(c.op));
    expect(writes.map((c) => c.op)).toEqual(['membership.createManyAndReturn', 'membershipRole.createMany']);
    expect(new Set(writes.map((c) => c.txId)).size).toBe(1);
    // The enrolment answers its rows: nothing reads the memberships back in the transaction (FUT-8306).
    expect(w.h.calls.slice(before).filter((c) => c.txId !== null && c.op === 'membership.findMany')).toEqual([]);
    expect(w.h.state.memberships.filter((m) => ['ana', 'bia'].includes(m.userId))).toHaveLength(3);
  });

  it('a member whose only link is to an archived role leaves the list, and a later grant reuses their one membership', async () => {
    const w = await world();
    const gone = seedRole(w.h.state, { clientId: 'R', name: 'Antigo', permissions: ['titles:write'], archivedAt: new Date(0) });
    const membershipId = enrolMember(w.h.state, 'S2', 'bia', 'Antigo');
    w.h.state.membershipRoles.push({ id: 'mr-bia-antigo', membershipId, roleId: gone });
    const read = await call(w.h, 'GET', '/network-team', { actor: memberActor('S1', 'own'), query: { view: 'person' } });
    expect(dataOf<{ people: { userId: string }[] }>(read).people.map((p) => p.userId)).not.toContain('bia');
    const before = w.h.calls.length;
    const response = await save(w.h, 'own', [{ userId: 'bia', grant: [{ place: 'S2', role: 'Sommelier' }] }]);
    expect(response.status).toBe(200);
    // Still a member: the plan links the membership it read, and enrols nobody.
    expect(w.h.calls.slice(before).map((c) => c.op)).not.toContain('membership.createManyAndReturn');
    expect(w.h.state.memberships.filter((m) => m.userId === 'bia' && m.clientId === 'S2').map((m) => m.id)).toEqual([membershipId]);
    await expect(w.holds('bia', 'S2')).resolves.toBe(true);
  });

  it('a pair enrolled by another save after the plan read is linked on that one membership, never a second', async () => {
    const w = await world();
    const open = w.chain.db.$transaction.bind(w.chain.db);
    const race: { id: string | null } = { id: null };
    // The write opens after the plan read the memberships: a concurrent save enrols ana at S3 then.
    w.chain.db.$transaction = ((fn: Parameters<typeof open>[0]) => {
      race.id ??= enrolMember(w.h.state, 'S3', 'ana', 'Sommelier');
      return open(fn);
    }) as typeof open;
    const before = w.h.calls.length;
    const response = await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }]);
    expect(response.status).toBe(200);
    const ops = w.h.calls.slice(before).filter((c) => c.txId !== null).map((c) => c.op);
    expect(ops).toEqual(expect.arrayContaining(['membership.createManyAndReturn', 'membership.findMany']));
    const rows = w.h.state.memberships.filter((m) => m.userId === 'ana' && m.clientId === 'S3');
    expect(rows.map((m) => m.id)).toEqual([race.id]);
    expect(w.h.state.membershipRoles.filter((link) => link.membershipId === race.id)).toHaveLength(1);
    await expect(w.holds('ana', 'S3')).resolves.toBe(true);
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

describe('NT4b the write is the check that a newcomer exists (FUT-8306)', () => {
  /** Every row a save could write, to prove a refused one wrote none. */
  const rowsOf = (w: World) => ({
    memberships: w.h.state.memberships.length,
    links: w.h.state.membershipRoles.length,
    assignments: w.h.state.roleAssignments.length,
  });

  it('an unknown person given a store access: 422 on their user, nothing written', async () => {
    const w = await world();
    const before = rowsOf(w);
    const response = await save(w.h, 'own', [{ userId: 'ghost', grant: [{ place: 'S3', role: 'Sommelier' }] }]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([{ path: 'people.0.userId', message: say('unknownPerson') }]);
    expect(rowsOf(w)).toEqual(before);
    expect(w.h.audits).toEqual([]);
  });

  it('a batch of a known newcomer and an unknown one: 422 on the unknown alone, the known one not written either', async () => {
    const w = await world();
    const before = rowsOf(w);
    const response = await save(w.h, 'own', [
      { userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }, { place: 'G', role: 'Gerente regional' }] },
      { userId: 'ghost', grant: [{ place: 'S2', role: 'Sommelier' }] },
    ]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([{ path: 'people.1.userId', message: say('unknownPerson') }]);
    expect(rowsOf(w)).toEqual(before);
    expect(w.h.state.memberships.some((m) => m.userId === 'ana')).toBe(false);
  });

  it('a check (validateOnly) of an unknown person is refused the same way, and writes nothing', async () => {
    const w = await world();
    const before = rowsOf(w);
    const response = await save(w.h, 'own', [{ userId: 'ghost', grant: [{ place: 'S3', role: 'Sommelier' }] }], true);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([{ path: 'people.0.userId', message: say('unknownPerson') }]);
    expect(rowsOf(w)).toEqual(before);
  });

  it('an unknown person the save only takes an access from is refused before any write', async () => {
    const w = await world();
    const opened: unknown[] = [];
    const open = w.chain.db.$transaction.bind(w.chain.db);
    w.chain.db.$transaction = ((fn: Parameters<typeof open>[0]) => {
      opened.push(fn);
      return open(fn);
    }) as typeof open;
    const response = await save(w.h, 'own', [{ userId: 'ghost', revoke: [{ place: 'S3', role: 'Sommelier' }] }]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([{ path: 'people.0.userId', message: say('unknownPerson') }]);
    expect(opened).toEqual([]);
  });

  it('an unknown person in a save refused for another reason is named among its problems', async () => {
    const w = await world();
    const response = await save(w.h, 'own', [
      { userId: 'ana', grant: [{ place: 'X', role: 'Sommelier' }] },
      { userId: 'ghost', grant: [{ place: 'S2', role: 'Sommelier' }] },
    ]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([
      { path: 'people.1.userId', message: say('unknownPerson') },
      { path: 'people.0.grant.0.place', message: say('placeOutside') },
    ]);
  });

  /** A save of the newcomer ana whose write ends in `violation`, and what the host is answered. */
  /** A save whose transaction fails with `failure`: after its writes, or (`userId` given) as its first statement. */
  async function failingWith(failure: string | Error, userId?: string): Promise<{ outcome: unknown; written: boolean }> {
    const failing = await world();
    const rowsAtStart = rowsOf(failing);
    const open = failing.chain.db.$transaction.bind(failing.chain.db);
    failing.chain.db.$transaction = ((fn: Parameters<typeof open>[0]) =>
      open(async (tx) => {
        // A newcomer who does not exist would fail their own key first: the other error comes before it.
        if (userId === undefined) await fn(tx);
        throw typeof failure === 'string' ? foreignKeyViolation(failure) : failure;
      })) as typeof open;
    const outcome = await save(failing.h, 'own', [{ userId: userId ?? 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }]).then(
      (response) => response.status,
      (error: unknown) => (error as { code?: string }).code,
    );
    return { outcome, written: JSON.stringify(rowsOf(failing)) !== JSON.stringify(rowsAtStart) };
  }

  it('a key violation on anything but the user is no 422: it reaches the host as the error it is', async () => {
    const { outcome, written } = await failingWith('role_assignments_role_client_id_fkey');
    expect(outcome).not.toBe(422);
    expect([500, 'P2003']).toContain(outcome);
    expect(written).toBe(false);
  });

  it('a user key violation when every newcomer exists is no 422 either', async () => {
    const { outcome, written } = await failingWith('memberships_user_id_fkey');
    expect(outcome).not.toBe(422);
    expect([500, 'P2003']).toContain(outcome);
    expect(written).toBe(false);
  });

  it('another key, with a newcomer who does not exist, still reaches the host as is', async () => {
    const { outcome, written } = await failingWith('role_assignments_role_client_id_fkey', 'ghost');
    expect(outcome).toBe('P2003');
    expect(written).toBe(false);
  });

  it('an error naming the user key that is no foreign-key violation (not P2003) is no 422', async () => {
    const other = Object.assign(foreignKeyViolation('memberships_user_id_fkey'), { code: 'P2002' });
    const { outcome, written } = await failingWith(other, 'ghost');
    expect(outcome).toBe('P2002');
    expect(written).toBe(false);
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
      { path: 'people.0.grant.1', message: ptBR.PT_BR_RBAC_MESSAGES.governance.ownerProtected },
    ]);
  });

  it('FUT-8612 a group manager gives a root role at their group, without its root-only permission', async () => {
    const governance = (DEMO_CATALOG as unknown as { governance: GovernanceCatalog }).governance;
    const catalog = { ...DEMO_CATALOG, governance: { ...governance, rootGrantOnlyPermissions: ['shift:end:any'] } };
    const w = await world({ catalog } as never);
    const response = await save(w.h, 'gm', [{ userId: 'ana', grant: [{ place: 'G', role: 'Turnos' }] }]);
    expect(response.status).toBe(200);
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

  it('a store’s locked owner role, kept at every_store, is on the panel as that store’s own role', async () => {
    const w = await world();
    const locked = seedRole(w.h.state, { clientId: 'S3', name: 'Dono da loja', permissions: '*', locked: true });
    w.chain.levels.set(locked, 'every_store');
    const read = await call(w.h, 'GET', '/network-team', { actor: memberActor('S1', 'own'), query: { view: 'person' } });
    const roles = dataOf<{ roles: { name: string; level: string; storeId?: string }[] }>(read).roles;
    expect(roles.filter((role) => role.name === 'Dono da loja')).toEqual([
      expect.objectContaining({ name: 'Dono da loja', level: 'store', storeId: 'S3' }),
    ]);
    expect(roles.find((role) => role.name === 'Caixa da casa')).toMatchObject({ level: 'store', storeId: 'S1' });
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

describe('NT2b a store disabling or removing a person while a save for them runs (R1 F1)', () => {
  /** The world with `change` run on sm's S1 membership after the plan read it, just before the write opens. */
  async function racing(change: (w: World, membershipId: string) => void) {
    const raced = await world();
    const membershipId = raced.h.state.memberships.find((m) => m.userId === 'sm' && m.clientId === 'S1')!.id;
    const open = raced.chain.db.$transaction.bind(raced.chain.db);
    raced.chain.db.$transaction = ((fn: Parameters<typeof open>[0]) => {
      change(raced, membershipId);
      return open(fn);
    }) as typeof open;
    return { w: raced, membershipId };
  }

  it('a disable: the link is written as if the save committed first, and grants nothing while disabled', async () => {
    const { w, membershipId } = await racing((world, id) => {
      world.h.state.memberships.find((m) => m.id === id)!.active = false;
    });
    const response = await save(w.h, 'own', [{ userId: 'sm', grant: [{ place: 'S1', role: 'Sommelier' }] }]);
    expect(response.status).toBe(200);
    const sommelier = w.h.state.roles.find((r) => r.clientId === 'R' && r.name === 'Sommelier')!;
    expect(w.h.state.membershipRoles.filter((link) => link.membershipId === membershipId).map((link) => link.roleId)).toContain(sommelier.id);
    expect(w.h.state.memberships.find((m) => m.id === membershipId)!.active).toBe(false);
    await expect(w.holds('sm', 'S1')).resolves.toBe(false);
  });

  it('a removal: the link has no membership to go on, so the save answers 409 and writes nothing', async () => {
    const { w } = await racing((world, id) => {
      world.h.state.membershipRoles = world.h.state.membershipRoles.filter((link) => link.membershipId !== id);
      world.h.state.memberships = world.h.state.memberships.filter((m) => m.id !== id);
    });
    const atOpen: { rows: { memberships: number; links: number; assignments: number } | null } = { rows: null };
    const open = w.chain.db.$transaction.bind(w.chain.db);
    w.chain.db.$transaction = ((fn: Parameters<typeof open>[0]) =>
      open((tx) => {
        atOpen.rows ??= { memberships: w.h.state.memberships.length, links: w.h.state.membershipRoles.length, assignments: w.h.state.roleAssignments.length };
        return fn(tx);
      })) as typeof open;
    const response = await save(w.h, 'own', [
      { userId: 'sm', grant: [{ place: 'S1', role: 'Sommelier' }] },
      { userId: 'ana', grant: [{ place: 'G', role: 'Sommelier' }] },
    ]);
    expect(response.status).toBe(409);
    expect((response.body as { error?: string }).error ?? JSON.stringify(response.body)).toContain(say('staleTeam'));
    expect({ memberships: w.h.state.memberships.length, links: w.h.state.membershipRoles.length, assignments: w.h.state.roleAssignments.length }).toEqual(atOpen.rows);
    expect(w.h.audits).toEqual([]);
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

describe('NT9b the events in the save\'s own transaction (auditBatch, R1)', () => {
  /** A bulk sink like a host's: every event of the save, one call, inside its transaction. */
  const batchWorld = async (fail = false) => {
    const received: { inTransaction: boolean; entries: readonly RbacAuditEntry[] }[] = [];
    const depth = { open: 0 };
    const batched = await world({
      auditBatch: async (_tx, entries) => {
        received.push({ inTransaction: depth.open > 0, entries });
        if (fail) throw new Error('audit write failed');
      },
    });
    const run = batched.chain.db.$transaction.bind(batched.chain.db);
    batched.chain.db.$transaction = async (fn) => {
      depth.open += 1;
      try {
        return await run(fn);
      } finally {
        depth.open -= 1;
      }
    };
    return { w: batched, batches: received };
  };

  it('one call for every access given and taken, inside the transaction, and none through the one-by-one sink', async () => {
    const { w, batches } = await batchWorld();
    await save(w.h, 'own', [{ userId: 'sm', grant: [{ place: 'S2', role: 'Sommelier' }] }]);
    const earlier = batches.length;
    const response = await save(w.h, 'own', [
      { userId: 'ana', grant: [{ place: 'G', role: 'Sommelier' }, { place: 'S3', role: 'Sommelier' }] },
      { userId: 'sm', revoke: [{ place: 'S2', role: 'Sommelier' }] },
    ]);
    expect(response.status).toBe(200);
    expect(batches.slice(earlier)).toEqual([
      {
        inTransaction: true,
        entries: [
          expect.objectContaining({ clientId: 'G', action: 'team.role_grant', resourceId: 'ana', after: { roleName: 'Sommelier', placeId: 'G', scope: 'org:G' } }),
          expect.objectContaining({ clientId: 'S3', action: 'team.role_grant', resourceId: 'ana', after: { roleName: 'Sommelier', placeId: 'S3', scope: 'S3' } }),
          expect.objectContaining({ clientId: 'S2', action: 'team.role_revoke', resourceId: 'sm', before: { roleName: 'Sommelier', placeId: 'S2', scope: 'S2' } }),
        ],
      },
    ]);
    expect(w.h.audits).toEqual([]);
  });

  it('a failed audit write rolls the save back: the trail never lacks an access the store kept', async () => {
    const { w } = await batchWorld(true);
    const before = { memberships: w.h.state.memberships.length, links: w.h.state.membershipRoles.length, assignments: w.h.state.roleAssignments.length };
    // The error reaches the host as is (a 500 there, and Sentry's).
    await expect(save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'G', role: 'Sommelier' }, { place: 'S3', role: 'Sommelier' }] }])).rejects.toThrow('audit write failed');
    expect({ memberships: w.h.state.memberships.length, links: w.h.state.membershipRoles.length, assignments: w.h.state.roleAssignments.length }).toEqual(before);
    expect(await w.holds('ana', 'S3')).toBe(false);
  });

  it('a check (validateOnly) and a save that changes nothing write no event', async () => {
    const { w, batches } = await batchWorld();
    expect((await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }], true)).status).toBe(200);
    expect(batches).toEqual([]);
    const access = [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }];
    expect((await save(w.h, 'own', access)).status).toBe(200);
    batches.length = 0;
    expect((await save(w.h, 'own', access)).status).toBe(200);
    expect(batches).toEqual([]);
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

  it('a store link to a role owned outside the tree still shows as that access', async () => {
    const w = await world();
    const outside = seedRole(w.h.state, { clientId: 'X', name: 'Visitante', permissions: ['titles:write'] });
    const membershipId = enrolMember(w.h.state, 'S2', 'bia', 'Visitante');
    w.h.state.membershipRoles.push({ id: 'mr-bia-x', membershipId, roleId: outside });
    const read = await call(w.h, 'GET', '/network-team', { actor: memberActor('S1', 'own'), query: { view: 'person' } });
    const people = dataOf<{ people: { userId: string; accesses: unknown[] }[] }>(read).people;
    expect(people.find((p) => p.userId === 'bia')?.accesses).toEqual([{ placeId: 'S2', roles: ['Visitante'] }]);
  });

  it('a root role stored at a level the panels do not know is left out of the roles', async () => {
    const w = await world();
    w.role('R', 'Legado', 'regional' as never, ['titles:write']);
    const read = await call(w.h, 'GET', '/network-team', { actor: memberActor('S1', 'own'), query: {} });
    const names = dataOf<{ roles: { name: string }[] }>(read).roles.map((role) => role.name);
    expect(names).toContain('Sommelier');
    expect(names).not.toContain('Legado');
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
