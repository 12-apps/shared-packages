/**
 * FUT-8307 integration contract: invites over places, carried to FUT-8306.
 * The roles live in ONE in-memory database seen through the chain seam (as in
 * the FUT-8301 contract); the invites live in an in-memory port that keeps the
 * host's promises (one read, one act). Each case names who, the place, the
 * role's level and owner, and the verdict.
 *
 * Tree (./state-chain-db): R ⊃ { G ⊃ {S1, S2}, S3 }; Q ⊃ {T1} another network;
 * Z standalone.
 */
import { describe, expect, it, vi } from 'vitest';

import { DEMO_CATALOG } from '../../../__tests__/demo-catalog';
import type { GovernanceCatalog } from '../../../governance';
import type { RbacAuditEntry } from '../../audit';
import { acceptNetworkInvite, upsertNetworkInvites, type NetworkInviteDeps, type NetworkInviteRowInput } from '../../network-invite-writes';
import {
  networkInviteHolders,
  readNetworkInvites,
  type NetworkInviteAcceptWrite,
  type NetworkInvitePlan,
  type NetworkInviteRecord,
  type RbacNetworkInvitesPort,
} from '../../network-invites';
import type { ChainGranter } from '../../role-chain';
import type { RbacRoleGrant, RbacRoleGrantsCheck } from '../../role-grant-check';
import { createFakeRbacDb, seedRole } from '../fake-db';

import { scopeParent, stateChainDb } from './state-chain-db';

type Level = 'every_store' | 'management' | 'one_store';

const CATALOG = (DEMO_CATALOG as unknown as { governance: GovernanceCatalog }).governance;
const ADMIN: ChainGranter = {
  permissions: ['*', 'titles:write', 'titles:read:all', 'loans:void'],
  reaches: true,
  isOwner: true,
};
const NOW_MS = Date.parse('2026-12-23T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const ACTOR = { tenantId: 'R', userId: 'boss' };

/** The host's invite store, in memory, keeping the port's promises. */
function memoryInvites() {
  const rows = new Map<string, NetworkInviteRecord & { acceptedAt: Date | null }>();
  const calls = { pending: 0, apply: 0, accept: 0 };
  const plans: NetworkInvitePlan[] = [];
  const accepted: NetworkInviteAcceptWrite[] = [];
  let next = 1;
  const port: RbacNetworkInvitesPort = {
    pending(ids) {
      calls.pending += 1;
      return Promise.resolve(
        ids.flatMap((id) => {
          const row = rows.get(id);
          return row && row.acceptedAt === null ? [row] : [];
        }),
      );
    },
    apply(plan) {
      calls.apply += 1;
      plans.push(plan);
      const sent = plan.send.map((send) => {
        const id = `inv-${next++}`;
        rows.set(id, {
          id,
          clientId: plan.actor.tenantId,
          email: send.email,
          sentAt: new Date(NOW_MS),
          expiresAt: new Date(NOW_MS + 7 * DAY),
          invitedBy: plan.actor.userId,
          role: null,
          customRoles: [],
          accesses: send.accesses,
          acceptedAt: null,
        });
        return id;
      });
      for (const edit of plan.edit) {
        const row = rows.get(edit.inviteId);
        if (row) rows.set(edit.inviteId, { ...row, accesses: edit.accesses });
      }
      for (const resend of plan.resend) {
        const row = rows.get(resend.inviteId);
        if (row) rows.set(resend.inviteId, { ...row, sentAt: new Date(NOW_MS), expiresAt: new Date(NOW_MS + 7 * DAY) });
      }
      for (const cancel of plan.cancel) rows.delete(cancel.inviteId);
      return Promise.resolve({ sent });
    },
    accept(write) {
      calls.accept += 1;
      accepted.push(write);
      const row = rows.get(write.inviteId);
      if (row) row.acceptedAt = new Date(NOW_MS);
      return Promise.resolve();
    },
  };
  /** An invite as a host release before FUT-8307 wrote it: no access row. */
  const legacy = (id: string, clientId: string, role: string | null, customRoles: string[], sentAt = new Date(NOW_MS)): void => {
    rows.set(id, {
      id,
      clientId,
      email: `${id}@example.com`,
      sentAt,
      expiresAt: new Date(sentAt.getTime() + 7 * DAY),
      invitedBy: 'boss',
      role,
      customRoles,
      accesses: [],
      acceptedAt: null,
    });
  };
  return { port, rows, calls, plans, accepted, legacy };
}

function world(catalog: GovernanceCatalog = CATALOG, extra: Pick<NetworkInviteDeps, 'roleGrantsCheck'> = {}) {
  const fake = createFakeRbacDb();
  const chain = stateChainDb(fake.state);
  const invites = memoryInvites();
  const audit: RbacAuditEntry[] = [];
  const reads = { role: 0 };
  const deps = {
    chainDb: () => {
      const db = chain.db;
      return Promise.resolve({
        ...db,
        role: {
          ...db.role,
          findMany: (args: Parameters<typeof db.role.findMany>[0]) => {
            reads.role += 1;
            return db.role.findMany(args);
          },
        },
      } as typeof db);
    },
    scopeParent,
    warmScope: () => Promise.resolve(),
    invites: invites.port,
    catalog,
    audit: (entry: RbacAuditEntry) => {
      audit.push(entry);
    },
    now: () => new Date(NOW_MS),
    ...extra,
  };
  const role = (clientId: string, name: string, level: Level, permissions: readonly string[] = ['titles:write']) => {
    const id = seedRole(fake.state, { clientId, name, permissions });
    chain.levels.set(id, level);
    return id;
  };
  /** The actor holds the team gate at these places (or everywhere). */
  const granterAt =
    (reach: readonly string[] | 'all', granter: ChainGranter = ADMIN) =>
    (scopes: readonly string[]) =>
      Promise.resolve(
        new Map(scopes.map((scope) => [scope, { ...granter, reaches: reach === 'all' || reach.includes(scope) }])),
      );
  const upsert = (rows: NetworkInviteRowInput[], options: { validateOnly?: boolean; reach?: readonly string[] | 'all'; granter?: ChainGranter } = {}) =>
    upsertNetworkInvites(deps, {
      actor: ACTOR,
      granterAt: granterAt(options.reach ?? 'all', options.granter),
      rows,
      validateOnly: options.validateOnly,
    });
  const accept = (inviteId: string, granter: ChainGranter = ADMIN, reach: readonly string[] | 'all' = 'all') =>
    acceptNetworkInvite(deps, { inviteId, userId: 'nina', granterAt: granterAt(reach, granter) });
  /** A role that exists at the place but is archived: the chain never resolves it. */
  const archivedRole = (clientId: string, name: string) => {
    const id = seedRole(fake.state, { clientId, name, permissions: ['titles:write'], archivedAt: new Date(0) });
    chain.levels.set(id, 'every_store');
    return id;
  };
  return { fake, invites, audit, role, archivedRole, upsert, accept, roleReads: () => reads.role };
}

describe('send — an invite over several places', () => {
  it('sends one invite carrying a group access and a store access, in one act, audited at its place', async () => {
    const w = world();
    w.role('R', 'Gerente', 'every_store');
    w.role('R', 'Gerente regional', 'management');
    const result = await w.upsert([
      {
        op: 'send',
        email: ' Nina@Example.com ',
        accesses: [
          { scope: 'org:G', role: 'Gerente regional' },
          { scope: 'S3', role: 'Gerente' },
        ],
      },
    ]);
    expect(result).toMatchObject({ ok: true, validateOnly: false, results: [{ index: 0, op: 'send', inviteId: 'inv-1' }] });
    expect(w.invites.calls.apply).toBe(1);
    expect(w.invites.plans[0]?.send).toEqual([
      {
        email: 'nina@example.com',
        accesses: [
          { scope: 'org:G', roles: ['Gerente regional'] },
          { scope: 'S3', roles: ['Gerente'] },
        ],
      },
    ]);
    expect(w.audit).toEqual([
      {
        clientId: 'R',
        action: 'team.invite',
        resourceType: 'membership',
        resourceId: 'inv-1',
        after: {
          email: 'nina@example.com',
          accesses: [
            { scope: 'org:G', roles: ['Gerente regional'] },
            { scope: 'S3', roles: ['Gerente'] },
          ],
        },
      },
    ]);
  });

  it('validateOnly judges every row and writes nothing, audits nothing', async () => {
    const w = world();
    w.role('R', 'Gerente', 'every_store');
    const result = await w.upsert([{ op: 'send', email: 'nina@example.com', accesses: [{ scope: 'S1', role: 'Gerente' }] }], {
      validateOnly: true,
    });
    expect(result).toMatchObject({ ok: true, validateOnly: true, results: [{ index: 0, op: 'send', inviteId: null }] });
    expect(w.invites.calls.apply).toBe(0);
    expect(w.audit).toEqual([]);
  });

  it('the place ceiling: an access where the actor holds no team access is refused, and the whole batch with it', async () => {
    const w = world();
    w.role('R', 'Gerente', 'every_store');
    const result = await w.upsert(
      [
        { op: 'send', email: 'a@example.com', accesses: [{ scope: 'S1', role: 'Gerente' }] },
        { op: 'send', email: 'b@example.com', accesses: [{ scope: 'S3', role: 'Gerente' }] },
      ],
      { reach: ['org:G', 'S1', 'S2'] },
    );
    expect(result).toMatchObject({ ok: false, problems: [{ index: 1, code: 'PLACE_CEILING' }] });
    expect(w.invites.calls.apply).toBe(0);
    expect(w.audit).toEqual([]);
  });

  it('the level rule: a management role at a store, and a one_store role of another store, are refused', async () => {
    const w = world();
    w.role('R', 'Gerente regional', 'management');
    w.role('S2', 'Caixa da S2', 'one_store');
    const result = await w.upsert([
      { op: 'send', email: 'a@example.com', accesses: [{ scope: 'S1', role: 'Gerente regional' }] },
      { op: 'send', email: 'b@example.com', accesses: [{ scope: 'S1', role: 'Caixa da S2' }] },
    ]);
    expect(result).toMatchObject({
      ok: false,
      problems: [
        { index: 0, code: 'SCOPE_CEILING' },
        { index: 1, code: 'UNKNOWN_ROLE' },
      ],
    });
  });

  it('the roles held: a granter below the role is refused (no escalation), an owner role needs an owner', async () => {
    const w = world();
    w.role('R', 'Sommelier', 'every_store', ['titles:write', 'loans:void']);
    w.role('R', 'DIRECTOR', 'every_store', ['titles:write']);
    const weak = { permissions: ['titles:write'], reaches: true, isOwner: false };
    const result = await w.upsert(
      [
        { op: 'send', email: 'a@example.com', accesses: [{ scope: 'org:G', role: 'Sommelier' }] },
        { op: 'send', email: 'b@example.com', accesses: [{ scope: 'S1', role: 'DIRECTOR' }] },
      ],
      { granter: weak },
    );
    expect(result).toMatchObject({ ok: false, problems: [{ index: 0 }, { index: 1, code: 'OWNER_PROTECTED' }] });
    expect(w.invites.calls.apply).toBe(0);
  });

  it('FUT-8612 a root-only permission is not given below the root, so it is not judged there either', async () => {
    const w = world({ ...CATALOG, rootGrantOnlyPermissions: ['loans:void'] });
    w.role('R', 'Sommelier', 'every_store', ['titles:write', 'loans:void']);
    const weak = { permissions: ['titles:write'], reaches: true, isOwner: false };
    const result = await w.upsert(
      [
        { op: 'send', email: 'a@example.com', accesses: [{ scope: 'org:G', role: 'Sommelier' }] },
        { op: 'send', email: 'b@example.com', accesses: [{ scope: 'org:R', role: 'Sommelier' }] },
      ],
      { granter: weak, validateOnly: true },
    );
    expect(result).toMatchObject({ ok: false, problems: [{ index: 1, code: 'ESCALATION' }] });
    expect(result).not.toMatchObject({ problems: [{ index: 0 }] });
  });

  it('refuses an empty access list, a bad e-mail and the same e-mail twice in one call', async () => {
    const w = world();
    w.role('R', 'Gerente', 'every_store');
    const result = await w.upsert([
      { op: 'send', email: 'a@example.com', accesses: [] },
      { op: 'send', email: 'not-an-email', accesses: [{ scope: 'S1', role: 'Gerente' }] },
      { op: 'send', email: 'c@example.com', accesses: [{ scope: 'S1', role: 'Gerente' }] },
      { op: 'send', email: 'C@example.com', accesses: [{ scope: 'S2', role: 'Gerente' }] },
    ]);
    expect(result).toMatchObject({
      ok: false,
      problems: [
        { index: 0, code: 'NO_ACCESS' },
        { index: 1, code: 'INVALID_EMAIL' },
        { index: 3, code: 'DUPLICATE_EMAIL' },
      ],
    });
  });

  it('query budget: a batch over many places reads roles once and the invites once, and writes once', async () => {
    const w = world();
    w.role('R', 'Gerente', 'every_store');
    w.role('R', 'Gerente regional', 'management');
    w.invites.legacy('old-1', 'S1', 'Gerente', []);
    w.invites.legacy('old-2', 'S2', 'Gerente', []);
    const result = await w.upsert([
      { op: 'send', email: 'a@example.com', accesses: [{ scope: 'S1', role: 'Gerente' }, { scope: 'org:G', role: 'Gerente regional' }] },
      { op: 'send', email: 'b@example.com', accesses: [{ scope: 'S3', role: 'Gerente' }] },
      { op: 'resend', inviteId: 'old-1' },
      { op: 'cancel', inviteId: 'old-2' },
    ]);
    expect(result.ok).toBe(true);
    expect(w.roleReads()).toBe(1);
    expect(w.invites.calls).toEqual({ pending: 1, apply: 1, accept: 0 });
  });
});

describe('edit, resend and cancel — only a pending invite, only within reach', () => {
  async function sent(w: ReturnType<typeof world>): Promise<string> {
    w.role('R', 'Gerente', 'every_store');
    w.role('R', 'Gerente regional', 'management');
    const result = await w.upsert([{ op: 'send', email: 'nina@example.com', accesses: [{ scope: 'org:G', role: 'Gerente regional' }] }]);
    if (!result.ok) throw new Error('send refused');
    w.audit.length = 0;
    return result.results[0]?.inviteId ?? '';
  }

  it("edit replaces the invite's accesses, through the same guards, audited with the accesses before and after", async () => {
    const w = world();
    const id = await sent(w);
    const result = await w.upsert([{ op: 'edit', inviteId: id, accesses: [{ scope: 'S1', role: 'Gerente' }, { scope: 'S1', role: 'Gerente' }] }]);
    expect(result).toMatchObject({ ok: true, results: [{ op: 'edit', inviteId: id }] });
    expect(w.invites.rows.get(id)?.accesses).toEqual([{ scope: 'S1', roles: ['Gerente'] }]);
    expect(w.audit).toEqual([
      {
        clientId: 'R',
        action: 'team.invite',
        resourceType: 'membership',
        resourceId: id,
        before: { email: 'nina@example.com', accesses: [{ scope: 'org:G', roles: ['Gerente regional'] }] },
        after: { email: 'nina@example.com', accesses: [{ scope: 'S1', roles: ['Gerente'] }] },
      },
    ]);
    const refused = await w.upsert([{ op: 'edit', inviteId: id, accesses: [{ scope: 'S1', role: 'Gerente regional' }] }]);
    expect(refused).toMatchObject({ ok: false, problems: [{ index: 0, code: 'SCOPE_CEILING' }] });
  });

  it('resend gives a new term and today as its date, audited as team.invite_resend at its place', async () => {
    const w = world();
    const id = await sent(w);
    await expect(w.upsert([{ op: 'resend', inviteId: id }])).resolves.toMatchObject({ ok: true });
    expect(w.invites.plans.at(-1)?.resend).toEqual([{ inviteId: id }]);
    expect(w.audit).toEqual([
      {
        clientId: 'R',
        action: 'team.invite_resend',
        resourceType: 'membership',
        resourceId: id,
        after: { email: 'nina@example.com', accesses: [{ scope: 'org:G', roles: ['Gerente regional'] }] },
      },
    ]);
  });

  it('resend is judged like an edit, as the resender: a non-owner cannot bring back an owner-role invite (OWNER_PROTECTED)', async () => {
    const w = world();
    w.role('R', 'DIRECTOR', 'every_store', ['titles:write']);
    // An owner-role invite exists only as the host wrote it (no send grants an owner role).
    w.invites.legacy('owner-invite', 'S1', 'DIRECTOR', []);
    const id = 'owner-invite';
    const weak = { permissions: ['titles:write'], reaches: true, isOwner: false };
    await expect(w.upsert([{ op: 'resend', inviteId: id }], { granter: weak })).resolves.toMatchObject({
      ok: false,
      problems: [{ index: 0, code: 'OWNER_PROTECTED' }],
    });
    expect(w.invites.calls.apply).toBe(0);
  });

  it('resend is judged like an edit: a resender lacking a role\'s permissions is refused (ESCALATION), nothing written', async () => {
    const w = world();
    w.role('R', 'Sommelier', 'every_store', ['titles:write', 'loans:void']);
    const sentByOwner = await w.upsert([{ op: 'send', email: 'nina@example.com', accesses: [{ scope: 'org:G', role: 'Sommelier' }] }]);
    const id = sentByOwner.ok ? (sentByOwner.results[0]?.inviteId ?? '') : '';
    const weak = { permissions: ['titles:write'], reaches: true, isOwner: false };
    await expect(w.upsert([{ op: 'resend', inviteId: id }], { granter: weak })).resolves.toMatchObject({
      ok: false,
      problems: [{ index: 0, code: 'ESCALATION' }],
    });
    expect(w.invites.calls.apply).toBe(1);
  });

  it('cancel is audited as team.invite_cancel, and the link stops working at once', async () => {
    const w = world();
    const id = await sent(w);
    await expect(w.upsert([{ op: 'cancel', inviteId: id }])).resolves.toMatchObject({ ok: true });
    expect(w.audit).toEqual([{ clientId: 'R', action: 'team.invite_cancel', resourceType: 'membership', resourceId: id }]);
    await expect(w.accept(id)).resolves.toMatchObject({ ok: false, code: 'NOT_FOUND' });
    expect(w.invites.calls.accept).toBe(0);
    await expect(w.upsert([{ op: 'resend', inviteId: id }])).resolves.toMatchObject({
      ok: false,
      problems: [{ index: 0, code: 'NOT_FOUND' }],
    });
  });

  it('an invite with an access outside the actor\'s reach is not theirs: NOT_FOUND, nothing written', async () => {
    const w = world();
    const id = await sent(w);
    for (const row of [
      { op: 'cancel', inviteId: id },
      { op: 'resend', inviteId: id },
      { op: 'edit', inviteId: id, accesses: [{ scope: 'S1', role: 'Gerente' }] },
    ] as NetworkInviteRowInput[]) {
      await expect(w.upsert([row], { reach: ['S1', 'S2'] })).resolves.toMatchObject({
        ok: false,
        problems: [{ index: 0, code: 'NOT_FOUND' }],
      });
    }
    expect(w.invites.rows.has(id)).toBe(true);
  });

  it('an accepted invite can no longer be edited, resent or cancelled', async () => {
    const w = world();
    const id = await sent(w);
    await expect(w.accept(id)).resolves.toMatchObject({ ok: true });
    await expect(w.upsert([{ op: 'cancel', inviteId: id }])).resolves.toMatchObject({
      ok: false,
      problems: [{ index: 0, code: 'NOT_FOUND' }],
    });
  });

  it('two rows on one invite in one call are refused', async () => {
    const w = world();
    const id = await sent(w);
    await expect(
      w.upsert([
        { op: 'resend', inviteId: id },
        { op: 'cancel', inviteId: id },
      ]),
    ).resolves.toMatchObject({ ok: false, problems: [{ index: 1, code: 'DUPLICATE_INVITE' }] });
  });
});

describe('accept — every access in one act, judged at acceptance time', () => {
  it("links a store access to the ROOT's every_store role (R2-2), and the group access with its owner", async () => {
    const w = world();
    const gerente = w.role('R', 'Gerente', 'every_store');
    const regional = w.role('R', 'Gerente regional', 'management');
    const sent = await w.upsert([
      {
        op: 'send',
        email: 'nina@example.com',
        accesses: [
          { scope: 'S1', role: 'Gerente' },
          { scope: 'org:G', role: 'Gerente regional' },
        ],
      },
    ]);
    const id = sent.ok ? (sent.results[0]?.inviteId ?? '') : '';
    await expect(w.accept(id)).resolves.toMatchObject({ ok: true });
    expect(w.invites.accepted).toEqual([
      {
        inviteId: id,
        userId: 'nina',
        grants: [
          { scope: 'S1', roleName: 'Gerente', roleId: gerente, roleClientId: 'R' },
          { scope: 'org:G', roleName: 'Gerente regional', roleId: regional, roleClientId: 'R' },
        ],
      },
    ]);
  });

  it("a store's own role of that name wins over the root's at acceptance (the one rule)", async () => {
    const w = world();
    w.role('R', 'Gerente', 'every_store');
    const own = w.role('S1', 'Gerente', 'one_store');
    w.invites.legacy('old', 'S1', null, ['Gerente']);
    await expect(w.accept('old')).resolves.toMatchObject({ ok: true });
    expect(w.invites.accepted[0]?.grants).toEqual([{ scope: 'S1', roleName: 'Gerente', roleId: own, roleClientId: 'S1' }]);
  });

  it('one refused access refuses the acceptance and writes nothing (the inviter lost the role since)', async () => {
    const w = world();
    w.role('R', 'Gerente', 'every_store');
    w.role('R', 'Sommelier', 'every_store', ['titles:write', 'loans:void']);
    const sent = await w.upsert([
      {
        op: 'send',
        email: 'nina@example.com',
        accesses: [
          { scope: 'S1', role: 'Gerente' },
          { scope: 'S3', role: 'Sommelier' },
        ],
      },
    ]);
    const id = sent.ok ? (sent.results[0]?.inviteId ?? '') : '';
    const weaker = { permissions: ['titles:write'], reaches: true, isOwner: false };
    await expect(w.accept(id, weaker)).resolves.toMatchObject({ ok: false, code: 'ESCALATION' });
    await expect(w.accept(id, ADMIN, ['S1'])).resolves.toMatchObject({ ok: false, code: 'PLACE_CEILING' });
    expect(w.invites.calls.accept).toBe(0);
  });

  it('a role archived or gone since the send refuses the acceptance', async () => {
    const w = world();
    w.archivedRole('R', 'Gerente');
    w.invites.legacy('old', 'S1', null, ['Gerente']);
    await expect(w.accept('old')).resolves.toMatchObject({ ok: false, code: 'UNKNOWN_ROLE' });
    expect(w.invites.calls.accept).toBe(0);
  });

  it('an expired invite is refused', async () => {
    const w = world();
    w.role('R', 'Gerente', 'every_store');
    w.invites.legacy('old', 'S1', null, ['Gerente'], new Date(NOW_MS - 30 * DAY));
    await expect(w.accept('old')).resolves.toMatchObject({ ok: false, code: 'EXPIRED' });
  });

  it('query budget: one invite read, one role read, one write', async () => {
    const w = world();
    w.role('R', 'Gerente', 'every_store');
    w.role('R', 'Gerente regional', 'management');
    const sent = await w.upsert([
      { op: 'send', email: 'nina@example.com', accesses: [{ scope: 'S1', role: 'Gerente' }, { scope: 'org:R', role: 'Gerente regional' }] },
    ]);
    const id = sent.ok ? (sent.results[0]?.inviteId ?? '') : '';
    const before = { reads: w.roleReads(), pending: w.invites.calls.pending };
    await w.accept(id);
    expect(w.roleReads() - before.reads).toBe(1);
    expect(w.invites.calls.pending - before.pending).toBe(1);
    expect(w.invites.calls.accept).toBe(1);
  });
});

describe('R2-1 — the deploy window: an invite with no access row reads at its own place', () => {
  it('a legacy invite reads as one access at its store with [role, ...customRoles], and counts in E-P1 / C-P5', () => {
    const w = world();
    w.invites.legacy('old', 'S1', 'ADMIN', ['Gerente', 'ADMIN']);
    const records = [...w.invites.rows.values()];
    expect(readNetworkInvites(records, { now: new Date(NOW_MS), timeZone: 'America/Sao_Paulo' })).toMatchObject([
      { id: 'old', expired: false, accesses: [{ scope: 'S1', roles: ['ADMIN', 'Gerente'] }] },
    ]);
    expect(networkInviteHolders(records)).toEqual([
      { email: 'old@example.com', scope: 'S1', roleNames: ['ADMIN', 'Gerente'] },
    ]);
  });

  it('a legacy invite can be cancelled by its store and accepted through the guards', async () => {
    const w = world();
    w.role('R', 'Gerente', 'every_store');
    w.invites.legacy('old', 'S1', null, ['Gerente']);
    w.invites.legacy('old-2', 'S1', null, ['Gerente']);
    await expect(w.upsert([{ op: 'cancel', inviteId: 'old' }], { reach: ['S1'] })).resolves.toMatchObject({ ok: true });
    await expect(w.accept('old-2', ADMIN, ['S1'])).resolves.toMatchObject({ ok: true });
  });
});

describe('FUT-8996 accept — the host\'s condition on the grants (roleGrantsCheck)', () => {
  /** An invite to nina giving a root role at S1 and S3, and a management role at the group. */
  async function invited(w: ReturnType<typeof world>): Promise<string> {
    w.role('R', 'Gerente', 'every_store');
    w.role('R', 'Gerente regional', 'management');
    const sent = await w.upsert([
      {
        op: 'send',
        email: 'nina@example.com',
        accesses: [
          { scope: 'S1', role: 'Gerente' },
          { scope: 'org:G', role: 'Gerente regional' },
          { scope: 'S3', role: 'Gerente' },
        ],
      },
    ]);
    return sent.ok ? (sent.results[0]?.inviteId ?? '') : '';
  }

  it('asks the hook once with the store grants (the acceptor, no org scope) and hands its answer to the write', async () => {
    const check: RbacRoleGrantsCheck = { isolationLevel: 'Serializable', beforeWrite: () => Promise.resolve() };
    const asked: (readonly RbacRoleGrant[])[] = [];
    const w = world(CATALOG, {
      roleGrantsCheck: (grants) => {
        asked.push(grants);
        return check;
      },
    });
    const id = await invited(w);
    await expect(w.accept(id)).resolves.toMatchObject({ ok: true });
    expect(asked).toEqual([
      [
        { tenantId: 'S1', userId: 'nina', roleName: 'Gerente' },
        { tenantId: 'S3', userId: 'nina', roleName: 'Gerente' },
      ],
    ]);
    expect(w.invites.accepted).toHaveLength(1);
    expect(w.invites.accepted[0]?.check).toBe(check);
  });

  it('with no hook bound, the write carries no check', async () => {
    const w = world();
    const id = await invited(w);
    await expect(w.accept(id)).resolves.toMatchObject({ ok: true });
    expect(w.invites.accepted).toHaveLength(1);
    expect('check' in w.invites.accepted[0]!).toBe(false);
  });

  it('a hook answering undefined leaves the write as it was', async () => {
    const w = world(CATALOG, { roleGrantsCheck: () => undefined });
    const id = await invited(w);
    await expect(w.accept(id)).resolves.toMatchObject({ ok: true });
    expect('check' in w.invites.accepted[0]!).toBe(false);
  });

  it('a hook that throws refuses the acceptance as thrown, and the invite store is never asked to write', async () => {
    const refusal = new Error('no seat left');
    const w = world(CATALOG, { roleGrantsCheck: () => Promise.reject(refusal) });
    const id = await invited(w);
    await expect(w.accept(id)).rejects.toBe(refusal);
    expect(w.invites.calls.accept).toBe(0);
  });

  it('is never asked for an invite that gives only org accesses, nor for one refused by the judge', async () => {
    const hook = vi.fn(() => undefined);
    const w = world(CATALOG, { roleGrantsCheck: hook });
    w.role('R', 'Gerente regional', 'management');
    const sent = await w.upsert([{ op: 'send', email: 'nina@example.com', accesses: [{ scope: 'org:G', role: 'Gerente regional' }] }]);
    const id = sent.ok ? (sent.results[0]?.inviteId ?? '') : '';
    await expect(w.accept(id)).resolves.toMatchObject({ ok: true });
    const other = await invited(w);
    await expect(w.accept(other, ADMIN, ['S1'])).resolves.toMatchObject({ ok: false, code: 'PLACE_CEILING' });
    expect(hook).not.toHaveBeenCalled();
  });
});
