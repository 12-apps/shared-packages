/**
 * FUT-8306: what the network team costs the database, a statement per seam
 * call (each read is flat, so Prisma issues one statement for it). Pinned so a
 * nested select, a second read of the roles or a read-back of the memberships
 * shows up here before it shows up in a host's budget.
 *
 * The viewer's permissions are warmed first: they are the engine's, cached by
 * the host, and counted by its own suites. What is pinned is what the network
 * team adds on top of them.
 */
import { describe, expect, it } from 'vitest';

import type { RbacChainDb } from '../../chain-db';
import { memberActor } from '../server-fixtures';

import { call, save, world, type World } from './network-team-world';

type Delegate = Record<string, (args: unknown) => Promise<unknown>>;

/** Every chain-seam statement, as `model.method`, in the order issued. */
function recordChain(db: RbacChainDb): string[] {
  const ops: string[] = [];
  for (const model of ['role', 'roleAssignment', 'membershipRole'] as const) {
    const delegate = db[model] as unknown as Delegate;
    for (const [method, fn] of Object.entries(delegate)) {
      delegate[method] = (args: unknown) => {
        ops.push(`${model}.${method}`);
        return fn.call(delegate, args);
      };
    }
  }
  return ops;
}

/** The statements `run` issued through both seams, sorted (a wave's order is not the point). */
async function statementsOf(w: World, ops: string[], run: () => Promise<unknown>): Promise<string[]> {
  const calls = w.h.calls.length;
  const chain = ops.length;
  await run();
  return [...w.h.calls.slice(calls).map((c) => c.op), ...ops.slice(chain)].sort();
}

/**
 * The world with the viewer's permissions behind a cache, as a host keeps them
 * (the host's effective-grant cache), warmed by one read.
 */
async function warmed(): Promise<{ w: World; ops: string[] }> {
  const w = await world();
  const guards = w.h.api.guards;
  const resolve = guards.getActorPermissions.bind(guards);
  const cache = new Map<string, ReturnType<typeof resolve>>();
  guards.getActorPermissions = (actor, scope) => {
    const key = `${actor.userId} ${scope}`;
    const hit = cache.get(key) ?? resolve(actor, scope);
    cache.set(key, hit);
    return hit;
  };
  const ops = recordChain(w.chain.db);
  await call(w.h, 'GET', '/network-team', { actor: memberActor('S1', 'own'), query: { view: 'person' } });
  return { w, ops };
}

const HOLDINGS = ['membership.findMany', 'membershipRole.findMany', 'role.findMany', 'roleAssignment.findMany'];

describe('NS1 the read', () => {
  it('reads the holdings in four flat statements and the roles once', async () => {
    const { w, ops } = await warmed();
    const statements = await statementsOf(w, ops, () =>
      call(w.h, 'GET', '/network-team', { actor: memberActor('S1', 'own'), query: { view: 'place' } }),
    );
    expect(statements).toEqual([...HOLDINGS].sort());
  });
});

describe('NS2 the save', () => {
  it('a store access for someone new: the holdings, then one enrolment and one link write', async () => {
    const { w, ops } = await warmed();
    const statements = await statementsOf(w, ops, () =>
      save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S2', role: 'Sommelier' }] }]),
    );
    expect(statements).toEqual([...HOLDINGS, 'membership.createManyAndReturn', 'membershipRole.createMany'].sort());
  });

  it('a store access for a member: the holdings, then the link write alone', async () => {
    const { w, ops } = await warmed();
    const statements = await statementsOf(w, ops, () =>
      save(w.h, 'own', [{ userId: 'sm', grant: [{ place: 'S1', role: 'Sommelier' }] }]),
    );
    expect(statements).toEqual([...HOLDINGS, 'membershipRole.createMany'].sort());
  });
});
