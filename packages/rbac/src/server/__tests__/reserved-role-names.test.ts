import { describe, expect, it } from 'vitest';

import type { RbacServerConfig, RbacRequest, RbacResponse } from '../context';
import type { MembershipRoleRow, RbacDbClient } from '../db';
import { PT_BR_RBAC_MESSAGES } from '../pt-BR';
import { extraRolesOf } from '../team-roster-read';
import type { DemoPermission } from '../../__tests__/demo-catalog';
import { enrolMember, seedRole } from './fake-db';
import { createTestHost, memberActor, type TestHost } from './server-fixtures';

/**
 * A membership tier and a tenant's own role can carry the same name (FUT-2436).
 * The two are told apart by the role's `kind`, never by the name, and no NEW
 * role may take a tier's name.
 *
 * `HELPER` is this host's tier for a member who holds only custom roles, stated
 * in `reservedRoleNames`; `PATRON` is its `customerRole`. Neither is a template.
 */

const TENANT = 'tenant-a';
const ACTOR = memberActor(TENANT, 'owner-1');
const TIER_NAMES = ['HELPER', 'PATRON'];

async function host(
  overrides: Partial<RbacServerConfig<DemoPermission>> = { reservedRoleNames: ['HELPER'] },
): Promise<TestHost> {
  const h = createTestHost(overrides);
  await h.api.seedTenantRoles(TENANT);
  enrolMember(h.state, TENANT, 'owner-1', 'DIRECTOR');
  return h;
}

function call(
  h: TestHost,
  method: string,
  path: string,
  request: Partial<RbacRequest> = {},
): Promise<RbacResponse> {
  const route = h.api.routes.find((r) => r.method === method && r.path === path);
  if (!route) throw new Error(`No route ${method} ${path}`);
  return route.handle({ params: {}, query: {}, actor: ACTOR, ...request });
}

const create = (h: TestHost, name: string) =>
  call(h, 'POST', '/roles', { body: { name, permissions: ['titles:read:all'] } });

const update = (h: TestHost, id: string, name: string) =>
  call(h, 'PATCH', '/roles/:id', {
    params: { id },
    body: { name, description: 'Nova descrição', permissions: ['copies:read'] },
  });

const seedCustom = (h: TestHost, name: string) =>
  seedRole(h.state, { clientId: TENANT, name, permissions: ['titles:read:all'] });

const storedName = (h: TestHost, id: string) => h.state.roles.find((row) => row.id === id)?.name;

const REFUSAL = { status: 409, body: { error: PT_BR_RBAC_MESSAGES.reservedRoleName } };

describe('a custom role named like the member tier', () => {
  it('is listed by the roster read and by the member detail', async () => {
    const h = await host();
    seedCustom(h, 'HELPER');
    enrolMember(h.state, TENANT, 'helper-1', 'HELPER');

    const extras = await h.api.team.listTenantMemberExtraRoles(TENANT);
    expect(extras).toEqual(new Map([['helper-1', ['HELPER']]]));

    const detail = await call(h, 'GET', '/team/:userId', { params: { userId: 'helper-1' } });
    expect(detail.body).toMatchObject({ data: { role: 'HELPER', customRoles: ['HELPER'] } });
  });

  it('is told apart in the member detail from a system role held beside it', async () => {
    const h = await host();
    const membershipId = enrolMember(h.state, TENANT, 'clerk-1', 'CLERK');
    const own = seedCustom(h, 'HELPER');
    const system = h.state.roles.find((r) => r.clientId === TENANT && r.name === 'DIRECTOR')!;
    h.state.membershipRoles.push({ id: 'link-1', membershipId, roleId: own });
    h.state.membershipRoles.push({ id: 'link-2', membershipId, roleId: system.id });

    const detail = await call(h, 'GET', '/team/:userId', { params: { userId: 'clerk-1' } });
    expect(detail.body).toMatchObject({
      data: { customRoles: ['HELPER', 'DIRECTOR'], customRoleNames: ['HELPER'] },
    });
  });

  it('is not named by the member detail when the rows answer no kind', async () => {
    const h = await host();
    const membershipId = enrolMember(h.state, TENANT, 'clerk-1', 'CLERK');
    h.state.membershipRoles.push({
      id: 'link-1',
      membershipId,
      roleId: seedCustom(h, 'HELPER'),
    });
    dropKind(h, 'membershipRole');

    const detail = await call(h, 'GET', '/team/:userId', { params: { userId: 'clerk-1' } });
    const { data } = detail.body as { data: Record<string, unknown> };
    expect(data.customRoles).toEqual(['HELPER']);
    expect(data).not.toHaveProperty('customRoleNames');
  });

  it('leaves the SYSTEM role of the tier out, and lists what is held beside it', async () => {
    const h = await host();
    const membershipId = enrolMember(h.state, TENANT, 'clerk-1', 'CLERK');
    const roleId = seedCustom(h, 'Voluntário');
    h.state.membershipRoles.push({ id: 'link-1', membershipId, roleId });

    const extras = await h.api.team.listTenantMemberExtraRoles(TENANT);
    expect(extras).toEqual(new Map([['clerk-1', ['Voluntário']]]));
  });

  it('reads a binding that answers no kind as it always did', async () => {
    const row: MembershipRoleRow = {
      membership: { userId: 'clerk-1', clientId: TENANT, role: 'CLERK' },
      role: { id: 'role-1', name: 'CLERK' },
    };
    const db = { membershipRole: { findMany: async () => [row] } } as unknown as RbacDbClient;
    expect(await extraRolesOf(db, TENANT)).toEqual(new Map());
  });
});

/** Makes a table's rows answer no `kind`, as a binding older than the column does. */
function dropKind(h: TestHost, table: 'role' | 'membershipRole'): void {
  const delegate = h.db[table] as unknown as {
    findMany: (args: unknown) => Promise<object[]>;
  };
  const read = delegate.findMany.bind(delegate);
  delegate.findMany = async (args) =>
    (await read(args)).map((row) => {
      const copy = structuredClone(row) as {
        kind?: string;
        role?: { kind?: string };
      };
      delete copy.kind;
      delete copy.role?.kind;
      return copy;
    });
}

describe('the context read says which roles are the tenant own', () => {
  async function contextOf(h: TestHost): Promise<Record<string, unknown>> {
    const response = await call(h, 'GET', '/team/context');
    expect(response.status).toBe(200);
    return (response.body as { data: Record<string, unknown> }).data;
  }

  async function hostWithOwnRole(): Promise<TestHost> {
    const h = await host();
    seedCustom(h, 'HELPER');
    enrolMember(h.state, TENANT, 'helper-1', 'HELPER');
    return h;
  }

  it('names them, and no system role', async () => {
    const context = await contextOf(await hostWithOwnRole());
    expect(context.customRoleNames).toEqual(['HELPER']);
    expect(context.customRolesByMember).toEqual([
      { userId: 'helper-1', roles: ['HELPER'], customRoleNames: ['HELPER'] },
    ]);
    expect(context.assignableRoles).toEqual(expect.arrayContaining(['CLERK', 'HELPER']));
  });

  it('states for each member the own roles held, an archived one too', async () => {
    const h = await host();
    const membershipId = enrolMember(h.state, TENANT, 'helper-1', 'HELPER');
    const archived = seedRole(h.state, {
      clientId: TENANT,
      name: 'CLERK',
      permissions: ['titles:read:all'],
      archivedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const system = h.state.roles.find((r) => r.clientId === TENANT && r.name === 'DIRECTOR')!;
    h.state.membershipRoles.push({ id: 'link-1', membershipId, roleId: archived });
    h.state.membershipRoles.push({ id: 'link-2', membershipId, roleId: system.id });
    const systemOnly = enrolMember(h.state, TENANT, 'helper-2', 'HELPER');
    h.state.membershipRoles.push({ id: 'link-3', membershipId: systemOnly, roleId: system.id });

    const context = await contextOf(h);
    expect(context.customRolesByMember).toEqual([
      { userId: 'helper-1', roles: ['CLERK', 'DIRECTOR'], customRoleNames: ['CLERK'] },
      { userId: 'helper-2', roles: ['DIRECTOR'], customRoleNames: [] },
    ]);
    // The role dialog reads this one, and an archived role cannot be granted.
    expect(context.customRoleNames).toEqual([]);
  });

  it('states no member own roles when the held rows answer no kind', async () => {
    const h = await hostWithOwnRole();
    const membershipId = enrolMember(h.state, TENANT, 'clerk-1', 'CLERK');
    h.state.membershipRoles.push({
      id: 'link-1',
      membershipId,
      roleId: seedCustom(h, 'Voluntário'),
    });
    dropKind(h, 'membershipRole');

    const { customRolesByMember } = await contextOf(h);
    expect(customRolesByMember).toEqual([{ userId: 'clerk-1', roles: ['Voluntário'] }]);
  });

  it('leaves out a held system role whose template is gone', async () => {
    const h = await host();
    h.state.roles.find((row) => row.clientId === TENANT && row.name === 'CLERK')!.name = 'GONE';
    enrolMember(h.state, TENANT, 'gone-1', 'GONE');

    const context = await contextOf(h);
    expect(context.customRolesByMember).toEqual([]);
    expect(context.assignableRoles).toEqual(expect.arrayContaining(['GONE']));
    expect(context.customRoleNames).toEqual([]);
  });

  it.each(['role', 'membershipRole'] as const)(
    'says nothing when the %s rows answer no kind',
    async (table) => {
      const h = await hostWithOwnRole();
      dropKind(h, table);
      const context = await contextOf(h);
      expect(context.assignableRoles).toEqual(expect.arrayContaining(['CLERK', 'HELPER']));
      expect(context).not.toHaveProperty('customRoleNames');
    },
  );
});

describe('a tier name is reserved', () => {
  it.each(TIER_NAMES)('refuses to create a role named %s', async (name) => {
    const h = await host();
    expect(await create(h, name)).toMatchObject(REFUSAL);
    expect(h.state.roles.some((row) => row.name === name)).toBe(false);
  });

  it.each(TIER_NAMES)('refuses to rename a role to %s, and writes nothing', async (name) => {
    const h = await host();
    const id = seedCustom(h, 'Voluntário');
    expect(await update(h, id, name)).toMatchObject(REFUSAL);
    expect(h.state.roles.find((row) => row.id === id)).toMatchObject({
      name: 'Voluntário',
      description: null,
    });
    expect(h.audits).toEqual([]);
  });

  it('refuses one tier name for another', async () => {
    const h = await host();
    const id = seedCustom(h, 'HELPER');
    expect(await update(h, id, 'PATRON')).toMatchObject(REFUSAL);
    expect(storedName(h, id)).toBe('HELPER');
  });

  it.each(TIER_NAMES)('edits an existing role named %s while it keeps the name', async (name) => {
    const h = await host();
    const id = seedCustom(h, name);
    const updated = await update(h, id, name);
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      data: { name, description: 'Nova descrição', permissions: ['copies:read'] },
    });
  });

  it('lets an existing role leave the name, and never take it back', async () => {
    const h = await host();
    const id = seedCustom(h, 'HELPER');
    expect((await update(h, id, 'Ajudante')).status).toBe(200);
    expect(await update(h, id, 'HELPER')).toMatchObject(REFUSAL);
  });

  it("answers 404 for an unknown role and another tenant's, whatever the name", async () => {
    const h = await host();
    const foreign = seedRole(h.state, { clientId: 'tenant-b', name: 'HELPER', permissions: [] });
    expect((await update(h, 'no-such-role', 'HELPER')).status).toBe(404);
    expect((await update(h, foreign, 'HELPER')).status).toBe(404);
  });

  it('keeps a template name refused even for the row that has it', async () => {
    // Editing a system role goes through the template override, which has its
    // own governance; the keep-your-name rule must not open a way around it.
    const h = await host();
    const clerk = h.state.roles.find((row) => row.clientId === TENANT && row.name === 'CLERK')!;
    expect(await update(h, clerk.id, 'CLERK')).toMatchObject(REFUSAL);
  });

  it('reserves nothing for a host with no such tier', async () => {
    const h = await host({ customerRole: null });
    expect((await create(h, 'HELPER')).status).toBe(200);
    expect((await create(h, 'PATRON')).status).toBe(200);
  });
});
