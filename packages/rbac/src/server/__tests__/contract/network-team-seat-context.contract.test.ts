/**
 * FUT-9038: what the network save hands a host's `roleGrantsCheck`, and the one
 * transaction it can ask for.
 *
 * The check is handed what the save already read (the port's places, as the
 * port answered them, and the memberships at the tree's stores), so a host
 * counts from them rather than reading them again. A host that counts sets
 * `roleGrantsCheckIsolation`: the save's own reads of who holds what, the
 * judge, the check and the write then run in ONE transaction at that level, so
 * two saves can never both count the state before either wrote.
 *
 * Tree: R (network) ⊃ { G (group) ⊃ {S1, S2}, S3 }. `own` owns the network.
 */
import { describe, expect, it, vi } from 'vitest';

import { CHAIN_ASSIGNMENT_SELECT, CHAIN_LINK_SELECT, CHAIN_ROLE_SELECT, type RbacChainDb, type RbacChainTx } from '../../chain-db';
import { MEMBERSHIP_SELECT, type RbacTransactionOptions } from '../../db';
import type { RbacRoleGrant, RbacRoleGrantsCheck, RbacRoleGrantsContext } from '../../role-grant-check';
import type { RbacServerConfig } from '../../context';

import { save, world, type World } from './network-team-world';

class SeatRefusal extends Error {}

const STORES = new Set(['S1', 'S2', 'S3']);

function written(w: World) {
  return {
    memberships: w.h.state.memberships.map((m) => `${m.userId}|${m.clientId}|${m.active}`).sort(),
    links: w.h.state.membershipRoles.map((link) => `${link.membershipId}|${link.roleId}`).sort(),
    assignments: w.h.state.roleAssignments.map((a) => `${a.userId}|${a.roleName}|${a.scope}`).sort(),
    audits: w.h.audits.length,
  };
}

type Answer = (grants: readonly RbacRoleGrant[], context?: RbacRoleGrantsContext) => RbacRoleGrantsCheck | undefined;

/** A world binding `roleGrantsCheck` (spied) and, with `isolation`, the save's one transaction. */
async function hooked(answer: Answer = () => undefined, isolation?: RbacTransactionOptions['isolationLevel']) {
  const hook = vi.fn((grants: readonly RbacRoleGrant[], context?: RbacRoleGrantsContext) => Promise.resolve(answer(grants, context)));
  const config: Partial<RbacServerConfig<never>> = { roleGrantsCheck: hook, ...(isolation ? { roleGrantsCheckIsolation: isolation } : {}) };
  return { w: await world(config), hook };
}

/**
 * The chain db's transactions, spied: each opening's options, and whether one
 * is open (`inside()`), so a read or a call can say where it ran.
 */
function transactions(db: RbacChainDb) {
  const open: true[] = [];
  const original = db.$transaction.bind(db);
  const opened = vi.spyOn(db, '$transaction').mockImplementation((async (
    fn: (tx: RbacChainTx) => Promise<unknown>,
    options?: RbacTransactionOptions,
  ) => {
    open.push(true);
    try {
      return await (options ? original(fn, options) : original(fn));
    } finally {
      open.pop();
    }
  }) as never);
  return { opened, inside: () => open.length > 0 };
}

interface Read {
  op: string;
  args: { where?: Record<string, unknown>; select?: object };
  inside: boolean;
}

/** The chain seam's reads, each with whether a transaction was open. */
function chainReads(db: RbacChainDb, inside: () => boolean): Read[] {
  const seen: Read[] = [];
  for (const model of ['role', 'roleAssignment', 'membershipRole'] as const) {
    const delegate = db[model] as unknown as Record<string, (args: unknown) => Promise<unknown>>;
    const findMany = delegate.findMany!;
    delegate.findMany = (args: unknown) => {
      seen.push({ op: `${model}.findMany`, args: args as Read['args'], inside: inside() });
      return findMany.call(delegate, args);
    };
  }
  return seen;
}

const sameSelect = (select: object | undefined, shape: object) => JSON.stringify(select) === JSON.stringify(shape);

/** The save's four reads of who holds what (FUT-8306), told apart from the guards' own reads by their selects. */
const HOLDINGS: Record<string, object> = {
  'membershipRole.findMany': CHAIN_LINK_SELECT,
  'roleAssignment.findMany': CHAIN_ASSIGNMENT_SELECT,
  'role.findMany': CHAIN_ROLE_SELECT,
};
const isHoldingsRead = (read: Pick<Read, 'op' | 'args'>) => {
  const shape = HOLDINGS[read.op];
  // The guards read the viewer's own grants (by user) and roles (by name), on the host's connection.
  const where = read.args.where ?? {};
  return shape !== undefined && sameSelect(read.args.select, shape) && where.userId === undefined && where.name === undefined;
};

describe('SC1 the check is handed what the save read', () => {
  for (const isolation of [undefined, 'Serializable'] as const) {
    it(`the port's places by identity, and every membership at the tree's stores (${isolation ?? 'no isolation'})`, async () => {
      const { w, hook } = await hooked(() => undefined, isolation);
      const response = await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }]);
      expect(response.status).toBe(200);
      expect(hook).toHaveBeenCalledTimes(1);
      const context = hook.mock.calls[0]![1];
      expect(context).toBeDefined();
      expect(context!.places).toHaveLength(w.places.length);
      context!.places.forEach((place, index) => expect(place).toBe(w.places[index]));
      // Read before the write: ana is not enrolled yet, sm is.
      const atStores = w.h.state.memberships.filter((m) => STORES.has(m.clientId) && m.userId !== 'ana');
      expect(context!.memberships.map((m) => m.id).sort()).toEqual(atStores.map((m) => m.id).sort());
      for (const row of context!.memberships) expect(Object.keys(row).sort()).toEqual(Object.keys(MEMBERSHIP_SELECT).sort());
      expect(context!.memberships.find((m) => m.userId === 'sm')).toMatchObject({ clientId: 'S1', active: true });
    });
  }
});

describe('SC2 with roleGrantsCheckIsolation, the reads, the check and the write are ONE transaction at it', () => {
  it('opens one transaction at the level, and reads who holds what, asks the check and writes inside it', async () => {
    const beforeWrite = vi.fn(() => Promise.resolve());
    const askedInside: boolean[] = [];
    const { w } = await hooked(() => {
      askedInside.push(spied.inside());
      return { beforeWrite };
    }, 'Serializable');
    const spied = transactions(w.chain.db);
    const chain = chainReads(w.chain.db, spied.inside);
    const start = w.h.calls.length;
    const response = await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }]);
    expect(response.status).toBe(200);
    expect(spied.opened).toHaveBeenCalledTimes(1);
    expect(spied.opened.mock.calls[0]![1]).toEqual({ isolationLevel: 'Serializable' });
    expect(askedInside).toEqual([true]);
    expect(beforeWrite).toHaveBeenCalledTimes(1);
    const calls = w.h.calls.slice(start);
    const txIds = new Set(calls.filter((c) => c.op === 'membershipRole.createMany').map((c) => c.txId));
    expect(txIds.size).toBe(1);
    expect([...txIds][0]).not.toBeNull();
    // The memberships read once, in the write's own transaction, never on the root client.
    // (The guards' own reads of the viewer's membership are by user, and stay on the host's connection.)
    const memberships = calls.filter((c) => {
      const args = c.args as Read['args'];
      return c.op === 'membership.findMany' && sameSelect(args.select, MEMBERSHIP_SELECT) && args.where?.clientId !== undefined;
    });
    expect(memberships.map((c) => c.txId)).toEqual([...txIds]);
    // The links, the org grants and the roles, each once, through the transaction's own
    // delegates (`chainReads`), never through the root client, even while it is open.
    const throughTx = w.chain.txReads.filter((read) => isHoldingsRead(read as Pick<Read, 'op' | 'args'>));
    expect(throughTx.map((read) => read.op).sort()).toEqual(Object.keys(HOLDINGS).sort());
    expect(chain.filter(isHoldingsRead)).toEqual([]);
    await expect(w.holds('ana', 'S3')).resolves.toBe(true);
  });
});

describe('SC3 the level comes from the config field, never from the check', () => {
  it('a check answering another level still opens the transaction at the configured one', async () => {
    const beforeWrite = vi.fn(() => Promise.resolve());
    const { w } = await hooked(() => ({ isolationLevel: 'ReadCommitted', beforeWrite }), 'Serializable');
    const spied = transactions(w.chain.db);
    expect((await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }])).status).toBe(200);
    expect(spied.opened).toHaveBeenCalledTimes(1);
    expect(spied.opened.mock.calls[0]![1]).toEqual({ isolationLevel: 'Serializable' });
    expect(beforeWrite).toHaveBeenCalledTimes(1);
  });

  it('a check answering no condition still runs in the one transaction at the configured level', async () => {
    const { w, hook } = await hooked(() => undefined, 'Serializable');
    const spied = transactions(w.chain.db);
    expect((await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }])).status).toBe(200);
    expect(hook).toHaveBeenCalledTimes(1);
    expect(spied.opened).toHaveBeenCalledTimes(1);
    expect(spied.opened.mock.calls[0]![1]).toEqual({ isolationLevel: 'Serializable' });
  });
});

describe('SC4 under roleGrantsCheckIsolation a refusal rolls everything back', () => {
  it('beforeWrite throws: the error reaches the caller as thrown, nothing is written or audited', async () => {
    const refusal = new SeatRefusal('no seat left');
    const { w } = await hooked(() => ({ beforeWrite: () => Promise.reject(refusal) }), 'Serializable');
    const before = written(w);
    const attempt = save(w.h, 'own', [
      { userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }, { place: 'G', role: 'Sommelier' }] },
      { userId: 'sm', grant: [{ place: 'S1', role: 'Turnos' }] },
    ]);
    await expect(attempt).rejects.toBe(refusal);
    expect(written(w)).toEqual(before);
  });

  it('the check itself throws inside the transaction: nothing is written', async () => {
    const refusal = new SeatRefusal('no plan');
    const w = await world({ roleGrantsCheck: () => Promise.reject(refusal), roleGrantsCheckIsolation: 'Serializable' });
    const before = written(w);
    await expect(save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }])).rejects.toBe(refusal);
    expect(written(w)).toEqual(before);
  });

  it('a check (validateOnly) refuses the same way, and an accepted one writes nothing', async () => {
    const refusal = new SeatRefusal('no seat left');
    const refusing = await hooked(() => ({ beforeWrite: () => Promise.reject(refusal) }), 'Serializable');
    const before = written(refusing.w);
    await expect(save(refusing.w.h, 'own', [{ userId: 'sm', grant: [{ place: 'S1', role: 'Turnos' }] }], true)).rejects.toBe(refusal);
    expect(written(refusing.w)).toEqual(before);
    const beforeWrite = vi.fn(() => Promise.resolve());
    const accepting = await hooked(() => ({ beforeWrite }), 'Serializable');
    const untouched = written(accepting.w);
    const response = await save(accepting.w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }], true);
    expect(response.status).toBe(200);
    expect((response.body as { data: { validateOnly: boolean } }).data.validateOnly).toBe(true);
    expect(beforeWrite).toHaveBeenCalledTimes(1);
    expect(written(accepting.w)).toEqual(untouched);
  });

  it('a judged refusal (422) inside the transaction writes nothing either', async () => {
    const { w, hook } = await hooked(() => undefined, 'Serializable');
    const before = written(w);
    const response = await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'NOWHERE', role: 'Sommelier' }] }]);
    expect(response.status).toBe(422);
    expect(hook).not.toHaveBeenCalled();
    expect(written(w)).toEqual(before);
  });
});

describe('SC5 roleGrantsCheckIsolation needs the transaction to bind chainReads', () => {
  it('a chain transaction without chainReads is refused before anything is read or written', async () => {
    const beforeWrite = vi.fn(() => Promise.resolve());
    const { w, hook } = await hooked(() => ({ beforeWrite }), 'Serializable');
    const original = w.chain.db.$transaction.bind(w.chain.db);
    vi.spyOn(w.chain.db, '$transaction').mockImplementation(((fn: (tx: RbacChainTx) => Promise<unknown>, options?: RbacTransactionOptions) =>
      original((tx) => fn({ ...tx, chainReads: undefined }), options)) as never);
    const before = written(w);
    const reads = w.chain.txReads.length;
    await expect(save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S3', role: 'Sommelier' }] }])).rejects.toThrow(
      /roleGrantsCheckIsolation is set, but the chain transaction does not bind chainReads/,
    );
    expect(hook).not.toHaveBeenCalled();
    expect(beforeWrite).not.toHaveBeenCalled();
    expect(w.chain.txReads.length).toBe(reads);
    expect(written(w)).toEqual(before);
  });
});
