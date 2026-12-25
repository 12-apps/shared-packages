/**
 * FUT-8996: the host's condition on a write that grants many roles at once,
 * `roleGrantsCheck`, on the network save (`POST /network-team/accesses`). The
 * same two steps as the one-store `roleGrantCheck` (`../../role-grant-check`):
 * asked ONCE before the transaction with every store role the save would newly
 * give, its `beforeWrite` run inside the save's transaction, at the isolation
 * level it answers. A throw refuses the whole save as thrown.
 *
 * Tree: R (network) ⊃ { G (group) ⊃ {S1, S2}, S3 }. `own` owns the network.
 */
import { describe, expect, it, vi } from 'vitest';

import type { RbacRoleGrant, RbacRoleGrantsCheck } from '../../role-grant-check';

import { save, world, type World } from './network-team-world';

/** A host's own refusal: the package never folds it into a response. */
class SeatRefusal extends Error {}

/** Every row a save can write, and the events it can send. */
function written(w: World) {
  return {
    memberships: w.h.state.memberships.map((m) => `${m.userId}|${m.clientId}|${m.active}`).sort(),
    links: w.h.state.membershipRoles.map((link) => `${link.membershipId}|${link.roleId}`).sort(),
    assignments: w.h.state.roleAssignments.map((a) => `${a.userId}|${a.roleName}|${a.scope}`).sort(),
    audits: w.h.audits.length,
  };
}

const byGrant = (a: RbacRoleGrant, b: RbacRoleGrant) =>
  `${a.userId}|${a.tenantId}|${a.roleName}`.localeCompare(`${b.userId}|${b.tenantId}|${b.roleName}`);

/** A world whose host binds `roleGrantsCheck` with `answer`, the hook spied. */
async function hooked(answer: (grants: readonly RbacRoleGrant[]) => RbacRoleGrantsCheck | undefined = () => undefined) {
  const hook = vi.fn((grants: readonly RbacRoleGrant[]) => Promise.resolve(answer(grants)));
  const w = await world({ roleGrantsCheck: hook });
  return { w, hook };
}

describe('SH1 with no roleGrantsCheck bound, the save is as it was', () => {
  it('writes the grant, and opens its transaction with no options', async () => {
    const w = await world();
    const opened = vi.spyOn(w.chain.db, '$transaction');
    const response = await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }]);
    expect(response.status).toBe(200);
    await expect(w.holds('ana', 'S3')).resolves.toBe(true);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened.mock.calls[0]).toHaveLength(1);
  });
});

describe('SH2 the hook is asked ONCE per save, with every store role the save newly gives', () => {
  it('two people, three stores, a newcomer enrolled: one call, store grants only', async () => {
    const { w, hook } = await hooked();
    // bia already holds Sommelier at S3, and holds Turnos at S2 to take away.
    expect((await save(w.h, 'own', [{ userId: 'bia', grant: [{ place: 'S3', role: 'Sommelier' }, { place: 'S2', role: 'Turnos' }] }])).status).toBe(200);
    hook.mockClear();
    const response = await save(w.h, 'own', [
      // ana has no membership anywhere: S1 and S2 enrol her.
      { userId: 'ana', grant: [{ place: 'S1', role: 'Sommelier' }, { place: 'S2', role: 'Sommelier' }, { place: 'G', role: 'Sommelier' }] },
      {
        userId: 'bia',
        grant: [{ place: 'S3', role: 'Sommelier' }, { place: 'S3', role: 'Turnos' }],
        revoke: [{ place: 'S2', role: 'Turnos' }],
      },
    ]);
    expect(response.status).toBe(200);
    expect(hook).toHaveBeenCalledTimes(1);
    expect([...hook.mock.calls[0]![0]].sort(byGrant)).toEqual(
      [
        { tenantId: 'S1', userId: 'ana', roleName: 'Sommelier' },
        { tenantId: 'S2', userId: 'ana', roleName: 'Sommelier' },
        { tenantId: 'S3', userId: 'bia', roleName: 'Turnos' },
      ].sort(byGrant),
    );
  });

  it('is never asked for a save that gives no store role: a revoke-only or an org-only save', async () => {
    const { w, hook } = await hooked();
    expect((await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }])).status).toBe(200);
    hook.mockClear();
    expect((await save(w.h, 'own', [{ userId: 'ana', revoke: [{ place: 'S3', role: 'Sommelier' }] }])).status).toBe(200);
    expect((await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'G', role: 'Sommelier' }] }])).status).toBe(200);
    expect(hook).not.toHaveBeenCalled();
  });
});

describe('SH3 a refusal writes nothing and reaches the caller as thrown', () => {
  it('beforeWrite throws a host error: nothing is written or audited, and the error is not folded', async () => {
    const refusal = new SeatRefusal('no seat left');
    const { w } = await hooked(() => ({ beforeWrite: () => Promise.reject(refusal) }));
    const before = written(w);
    const attempt = save(w.h, 'own', [
      { userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }, { place: 'G', role: 'Sommelier' }] },
      { userId: 'sm', grant: [{ place: 'S1', role: 'Turnos' }] },
    ]);
    await expect(attempt).rejects.toBe(refusal);
    expect(written(w)).toEqual(before);
  });

  it('with a bulk audit sink bound, its batch is never written either', async () => {
    const refusal = new SeatRefusal('no seat left');
    const batch = vi.fn(() => Promise.resolve());
    const w = await world({ auditBatch: batch, roleGrantsCheck: () => ({ beforeWrite: () => Promise.reject(refusal) }) });
    const before = written(w);
    await expect(save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }])).rejects.toBe(refusal);
    expect(batch).not.toHaveBeenCalled();
    expect(written(w)).toEqual(before);
  });

  it('the hook itself throws: no transaction is opened', async () => {
    const refusal = new SeatRefusal('no plan');
    const w = await world({ roleGrantsCheck: () => Promise.reject(refusal) });
    const opened = vi.spyOn(w.chain.db, '$transaction');
    await expect(save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }])).rejects.toBe(refusal);
    expect(opened).not.toHaveBeenCalled();
  });
});

describe('SH4 the answered isolation level reaches the save’s transaction', () => {
  it('opens the one transaction at it, and runs beforeWrite in it before any grant is written', async () => {
    const seen: string[][] = [];
    const { w } = await hooked(() => ({
      isolationLevel: 'Serializable',
      beforeWrite: (tx) => {
        expect(tx).toBeDefined();
        seen.push(w.h.calls.slice(start).map((c) => c.op));
        return Promise.resolve();
      },
    }));
    const opened = vi.spyOn(w.chain.db, '$transaction');
    const start = w.h.calls.length;
    const response = await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }]);
    expect(response.status).toBe(200);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened.mock.calls[0]![1]).toEqual({ isolationLevel: 'Serializable' });
    expect(seen).toHaveLength(1);
    expect(seen[0]).not.toContain('membership.createManyAndReturn');
    expect(seen[0]).not.toContain('membershipRole.createMany');
    await expect(w.holds('ana', 'S3')).resolves.toBe(true);
  });

  it('a check with no isolation level opens the transaction with no options', async () => {
    const beforeWrite = vi.fn(() => Promise.resolve());
    const { w } = await hooked(() => ({ beforeWrite }));
    const opened = vi.spyOn(w.chain.db, '$transaction');
    expect((await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }])).status).toBe(200);
    expect(opened.mock.calls[0]).toHaveLength(1);
    expect(beforeWrite).toHaveBeenCalledTimes(1);
  });
});

describe('SH5 a check (validateOnly) answers as the save would', () => {
  it('a refusing check refuses the dry run with the same error, and nothing is written', async () => {
    const refusal = new SeatRefusal('no seat left');
    // sm is a member of S1: without a check the dry run would open no write at all.
    const { w } = await hooked(() => ({ isolationLevel: 'Serializable', beforeWrite: () => Promise.reject(refusal) }));
    const before = written(w);
    await expect(save(w.h, 'own', [{ userId: 'sm', grant: [{ place: 'S1', role: 'Turnos' }] }], true)).rejects.toBe(refusal);
    expect(written(w)).toEqual(before);
  });

  it('an accepting check answers the dry run’s result, runs once in the rolled-back write, and writes nothing', async () => {
    const beforeWrite = vi.fn(() => Promise.resolve());
    const { w } = await hooked(() => ({ beforeWrite }));
    const before = written(w);
    const response = await save(w.h, 'own', [{ userId: 'sm', grant: [{ place: 'S1', role: 'Turnos' }] }], true);
    expect(response.status).toBe(200);
    expect((response.body as { data: unknown }).data).toEqual({
      validateOnly: true,
      results: [{ userId: 'sm', granted: [{ place: 'S1', role: 'Turnos' }], revoked: [] }],
    });
    expect(beforeWrite).toHaveBeenCalledTimes(1);
    expect(written(w)).toEqual(before);
  });
});

describe('SH6 a hook that answers undefined adds nothing', () => {
  it('no options on the transaction, and the save is written', async () => {
    const { w, hook } = await hooked(() => undefined);
    const opened = vi.spyOn(w.chain.db, '$transaction');
    expect((await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }])).status).toBe(200);
    expect(hook).toHaveBeenCalledTimes(1);
    expect(opened.mock.calls[0]).toHaveLength(1);
    await expect(w.holds('ana', 'S3')).resolves.toBe(true);
  });

  it('a dry run of members with an undefined answer still opens no write', async () => {
    const { w } = await hooked(() => undefined);
    const opened = vi.spyOn(w.chain.db, '$transaction');
    expect((await save(w.h, 'own', [{ userId: 'sm', grant: [{ place: 'S1', role: 'Turnos' }] }], true)).status).toBe(200);
    expect(opened).not.toHaveBeenCalled();
  });
});
