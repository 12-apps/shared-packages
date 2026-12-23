import { describe, expect, it, vi } from 'vitest';

import { MEMBERSHIP_ROLE_SELECT, type RbacDbClient } from '../db';
import type { RbacResponse } from '../context';
import { lockTenantOwnership } from '../owner-guard';
import { PT_BR_RBAC_MESSAGES } from '../pt-BR';
import type { RbacRoleGrantCheckOption } from '../role-grant-check';
import { enrolMember, type FakeRbacDbOptions } from './fake-db';
import { createTestHost, memberActor, type TestHost } from './server-fixtures';

/**
 * A host's own condition on a role grant (FUT-2434): it runs inside the
 * grant's transaction, before the link is written, and what it throws is what
 * the host's own handler receives.
 */

const TENANT = 'tenant-a';

/** A host's error class: the package knows neither it nor its status. */
class HostRefusal extends Error {
  readonly status = 402;
}

type Check = NonNullable<RbacRoleGrantCheckOption['roleGrantCheck']>;

async function host(roleGrantCheck?: Check, fake: FakeRbacDbOptions = {}): Promise<TestHost> {
  const h = createTestHost(roleGrantCheck ? { roleGrantCheck } : {}, fake);
  await h.api.seedTenantRoles(TENANT);
  enrolMember(h.state, TENANT, 'owner-1', 'DIRECTOR');
  enrolMember(h.state, TENANT, 'clerk-1', 'CLERK');
  enrolMember(h.state, TENANT, 'clerk-2', 'CLERK');
  h.calls.length = 0;
  return h;
}

function grant(h: TestHost, userId: string, role: string): Promise<RbacResponse> {
  const route = h.api.routes.find((r) => r.method === 'POST' && r.path === '/team/:userId/roles');
  if (!route) throw new Error('No grant route');
  return route.handle({
    actor: memberActor(TENANT, 'owner-1'),
    params: { userId },
    query: {},
    body: { role },
  });
}

function rolesOf(h: TestHost, userId: string): string[] {
  const member = h.state.memberships.find((m) => m.clientId === TENANT && m.userId === userId);
  return h.state.membershipRoles
    .filter((link) => link.membershipId === member?.id)
    .map((link) => h.state.roles.find((role) => role.id === link.roleId)?.name ?? '?')
    .sort();
}

const writes = (h: TestHost) => h.calls.filter((c) => c.op === 'membershipRole.createMany');

describe('roleGrantCheck', () => {
  it('runs before the write, on the client of the transaction that writes', async () => {
    const seen: unknown[] = [];
    const h = await host((asked) => {
      seen.push(asked, h.calls.filter((c) => c.txId !== null).length);
      return {
        beforeWrite: async (tx, member) => {
          seen.push(member.role, member.active, writes(h).length);
          await tx.membership.count({ where: { clientId: TENANT } });
        },
      };
    });

    expect((await grant(h, 'clerk-1', 'TREASURER')).status).toBe(200);

    // Asked first, with no transaction open; then once inside, before the link.
    expect(seen).toEqual([
      { tenantId: TENANT, userId: 'clerk-1', roleName: 'TREASURER' },
      0,
      'CLERK',
      true,
      0,
    ]);
    const [write] = writes(h);
    const counted = h.calls.find((c) => c.op === 'membership.count');
    expect(write?.txId).not.toBeNull();
    expect(counted?.txId).toBe(write?.txId);
    expect(rolesOf(h, 'clerk-1')).toEqual(['CLERK', 'TREASURER']);
  });

  it("a throw leaves no link and no audit entry, and reaches the caller as the host's own error", async () => {
    const refusal = new HostRefusal('no room');
    const h = await host(() => ({ beforeWrite: () => Promise.reject(refusal) }));

    // Not folded into a response: the host's handler reads its own status.
    await expect(grant(h, 'clerk-1', 'TREASURER')).rejects.toBe(refusal);

    expect(writes(h)).toEqual([]);
    expect(rolesOf(h, 'clerk-1')).toEqual(['CLERK']);
    expect(h.audits.filter((entry) => entry.action === 'team.role_grant')).toEqual([]);
  });

  it.each([
    ['no check bound', undefined],
    ['a check with nothing to say about this grant', () => undefined],
  ])('writes as before with %s, at the default isolation', async (_name, check) => {
    const h = await host(check);
    const transaction = vi.spyOn(h.db, '$transaction');

    expect((await grant(h, 'clerk-1', 'TREASURER')).body).toEqual({
      data: { status: 'granted', role: 'TREASURER' },
    });

    expect(transaction.mock.calls.map((args) => args.length)).toEqual([1]);
    const inside = h.calls.filter((c) => c.txId !== null).map((c) => c.op);
    expect(inside).toEqual(['membership.findUnique', 'role.findFirst', 'membershipRole.createMany']);
    expect(h.audits.filter((entry) => entry.action === 'team.role_grant')).toHaveLength(1);
  });

  it('opens the transaction at the isolation level the check asks for', async () => {
    const h = await host(() => ({
      isolationLevel: 'Serializable',
      beforeWrite: () => Promise.resolve(),
    }));
    const transaction = vi.spyOn(h.db, '$transaction');

    expect((await grant(h, 'clerk-1', 'TREASURER')).status).toBe(200);

    expect(transaction.mock.calls.map(([, options]) => options)).toEqual([
      { isolationLevel: 'Serializable' },
    ]);
  });

  it('answers 404 for an unknown member or role without running the check', async () => {
    const beforeWrite = vi.fn(() => Promise.reject(new HostRefusal('no room')));
    const h = await host(() => ({ beforeWrite }));

    const stranger = await grant(h, 'stranger', 'TREASURER');
    expect(stranger).toEqual({ status: 404, body: { error: PT_BR_RBAC_MESSAGES.notAMember } });
    await expect(
      h.api.team.grantCustomRoleToMember(TENANT, 'clerk-1', 'Fantasma'),
    ).rejects.toMatchObject({ status: 404, message: PT_BR_RBAC_MESSAGES.roleNotFound });

    expect(beforeWrite).not.toHaveBeenCalled();
  });

  it('a check that locks and counts lets one of two simultaneous grants through', async () => {
    /** One holder of the role at most, counted after locking the role's row. */
    const onlyOne = async (tx: RbacDbClient): Promise<void> => {
      const [row] = await lockTenantOwnership(tx, TENANT, ['TREASURER']);
      if (!row) throw new Error('No live TREASURER row');
      const holders = await tx.membershipRole.findMany({
        where: { roleId: row.id, membership: { clientId: TENANT } },
        select: MEMBERSHIP_ROLE_SELECT,
      });
      if (holders.length > 0) throw new HostRefusal('no room');
    };
    const waited: number[] = [];
    const h = await host(() => ({ beforeWrite: onlyOne }), {
      onLockWait: (txId) => waited.push(txId),
    });

    const settled = await Promise.allSettled([
      grant(h, 'clerk-1', 'TREASURER'),
      grant(h, 'clerk-2', 'TREASURER'),
    ]);

    expect(waited).toHaveLength(1);
    expect(settled.map((s) => s.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect([...rolesOf(h, 'clerk-1'), ...rolesOf(h, 'clerk-2')].sort()).toEqual([
      'CLERK',
      'CLERK',
      'TREASURER',
    ]);
  });
});
