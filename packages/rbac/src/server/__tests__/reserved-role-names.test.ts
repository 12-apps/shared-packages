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
