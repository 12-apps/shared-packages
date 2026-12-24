/**
 * FUT-8308 integration contract: a store's roles when it joins, leaves or
 * founds a network (R-P11..R-P13 of FUT-8066). Each event is checked the way
 * FUT-1233 asks: every person of the store holds, at the store, exactly the
 * permissions they held there before, with a ready role the store changed, one
 * the network changed and a repeated name. People from above lose the store
 * when it leaves. SYSTEM roles (the owner role and the ready tier roles the
 * host reads a member's tier from, by exact name at the store) are never
 * renamed nor moved, so every member keeps their tier.
 *
 * ONE in-memory database seen through both seams (./state-chain-db), the
 * engine resolving over it, and a tree the test moves the way the host does.
 */
import { describe, expect, it } from 'vitest';

import { createRbac } from '../../../core/engine';
import { DEMO_CATALOG, type DemoPermission } from '../../../__tests__/demo-catalog';
import type { RbacChainDb, RbacChainTx } from '../../chain-db';
import { loadSubjectGrants } from '../../engine';
import {
  RbacRoleMoveError,
  rolesOnNetworkFromStore,
  rolesOnNetworkFromStoreInTx,
  rolesOnStoreJoin,
  rolesOnStoreJoinInTx,
  rolesOnStoreLeave,
} from '../../network-role-moves';
import { PT_BR_RBAC_MESSAGES } from '../../pt-BR';
import { assignRole, createFakeRbacDb, enrolMember, seedRole } from '../fake-db';

import { stateChainDb } from './state-chain-db';

type Level = 'every_store' | 'management' | 'one_store';

const OWNER_ROLES = ['DIRECTOR'] as const;
const PEOPLE = ['ana', 'bia', 'caio', 'dani', 'eva', 'fabi', 'gil'] as const;

/**
 * The tree: R is a network with S3 under it. Z is a standalone store, N a
 * network with no store yet. `parents` is the host's tree, moved by the test.
 */
function world(options: { rename?: boolean } = {}) {
  const fake = createFakeRbacDb();
  const chain = stateChainDb(fake.state, fake.db, undefined, { rename: options.rename ?? true });
  const parents = new Map<string, string>([['S3', 'org:R']]);
  const scopeParent = (scope: string): string | null => parents.get(scope) ?? null;
  const config = {
    db: () => Promise.resolve(fake.db),
    scopeParent,
    warmScope: () => Promise.resolve(),
    levels: { db: () => Promise.resolve(chain.db), messages: PT_BR_RBAC_MESSAGES },
  };
  // A fresh engine per question: no resolved grants survive a move.
  const permissionsAt = async (userId: string, scope: string): Promise<string[]> => {
    const rbac = createRbac<DemoPermission>({
      permissions: DEMO_CATALOG.permissions,
      roles: DEMO_CATALOG.roleTemplates,
      resolver: async (actorId) => [...(await loadSubjectGrants(config as never, actorId)).assignments],
      globalScope: 'GLOBAL',
      scopeParent,
    });
    return [...(await rbac.getPermissions(userId, scope))].sort();
  };
  const role = (
    clientId: string,
    name: string,
    level: Level,
    permissions: readonly string[] | '*',
    extra: { kind?: string; locked?: boolean; archivedAt?: Date } = {},
  ): string => {
    const id = seedRole(fake.state, { clientId, name, permissions, ...extra });
    chain.levels.set(id, level);
    return id;
  };
  const roleId = (clientId: string, name: string): string => {
    const found = fake.state.roles.find((r) => r.clientId === clientId && r.name === name && r.archivedAt === null);
    if (!found) throw new Error(`No role ${name} at ${clientId}`);
    return found.id;
  };
  /** A store membership linked to the role rows `roleIds`. */
  const member = (userId: string, store: string, roleIds: readonly string[]): void => {
    const membershipId = enrolMember(fake.state, store, userId, '__none__');
    for (const id of roleIds) fake.state.membershipRoles.push({ id: `mr-${membershipId}-${id}`, membershipId, roleId: id });
  };
  const snapshot = async (store: string): Promise<Record<string, string[]>> =>
    Object.fromEntries(await Promise.all(PEOPLE.map(async (p) => [p, await permissionsAt(p, store)] as const)));
  const rolesOf = (clientId: string) =>
    fake.state.roles
      .filter((r) => r.clientId === clientId)
      .map((r) => ({ id: r.id, name: r.name, kind: r.kind, level: chain.levels.get(r.id), archived: r.archivedAt !== null }))
      .sort((a, b) => a.name.localeCompare(b.name));
  /**
   * The host's tier of each person at `store` (its `membership_tier`): the
   * SYSTEM roles of the store itself, by name, that their links reach.
   */
  const tiers = (store: string): Record<string, string[]> =>
    Object.fromEntries(
      fake.state.memberships
        .filter((m) => m.clientId === store)
        .map((m) => [
          m.userId,
          fake.state.membershipRoles
            .filter((l) => l.membershipId === m.id)
            .flatMap((l) => fake.state.roles.filter((r) => r.id === l.roleId && r.clientId === store && r.kind === 'SYSTEM'))
            .map((r) => r.name)
            .sort(),
        ]),
    );
  return { fake, chain, parents, role, roleId, member, snapshot, rolesOf, permissionsAt, tiers };
}

/** The network R's roles: ready roles as the network keeps them, a custom one, a management one. */
function seedNetwork(w: ReturnType<typeof world>): void {
  w.role('R', 'DIRECTOR', 'every_store', '*', { kind: 'SYSTEM', locked: true });
  w.role('R', 'CLERK', 'every_store', ['titles:read:all', 'copies:read', 'loans:checkout'], { kind: 'SYSTEM' });
  w.role('R', 'TREASURER', 'every_store', ['reports:circulation:read', 'loans:waive', 'budget:manage'], { kind: 'SYSTEM' });
  w.role('R', 'SELECTOR', 'every_store', ['titles:read:all', 'authors:read'], { kind: 'SYSTEM' });
  w.role('R', 'Sommelier', 'every_store', ['titles:write']);
  w.role('R', 'Turnos', 'every_store', ['shift:end:any']);
  w.role('R', 'Gerente regional', 'management', ['titles:write']);
}

/** Records every statement a chain transaction issues, by `model.method`. */
function counted(db: RbacChainDb): { db: RbacChainDb; statements: string[] } {
  const statements: string[] = [];
  const wrapModel = <M extends object>(model: string, delegate: M): M =>
    Object.fromEntries(
      Object.entries(delegate).map(([method, fn]) => [
        method,
        (args: unknown) => {
          statements.push(`${model}.${method}`);
          return (fn as (a: unknown) => unknown)(args);
        },
      ]),
    ) as M;
  const wrapped: RbacChainDb = {
    ...db,
    $transaction: (fn) =>
      db.$transaction((tx) => {
        const seen: RbacChainTx = {
          role: wrapModel('role', tx.role),
          membership: wrapModel('membership', tx.membership),
          membershipRole: wrapModel('membershipRole', tx.membershipRole),
          roleAssignment: wrapModel('roleAssignment', tx.roleAssignment),
          ...(tx.renameRoles
            ? {
                renameRoles: (renames: Parameters<NonNullable<RbacChainTx['renameRoles']>>[0]) => {
                  statements.push('renameRoles');
                  return tx.renameRoles!(renames);
                },
              }
            : {}),
        };
        return fn(seen);
      }),
  };
  return { db: wrapped, statements };
}

describe('R-P11 — a store joins a network', () => {
  /** Z, standalone, with the same ready roles as R, some changed, and its own. */
  function joining(options: { rename?: boolean } = {}) {
    const fresh = world(options);
    seedNetwork(fresh);
    const director = fresh.role('Z', 'DIRECTOR', 'every_store', '*', { kind: 'SYSTEM', locked: true });
    // The store changed its CLERK; the network changed its own (both differ).
    const clerk = fresh.role('Z', 'CLERK', 'every_store', ['titles:read:all', 'copies:read'], { kind: 'SYSTEM' });
    // Identical on both sides.
    const treasurer = fresh.role('Z', 'TREASURER', 'every_store', ['reports:circulation:read', 'loans:waive', 'budget:manage'], {
      kind: 'SYSTEM',
    });
    // The store left SELECTOR as the template; the network changed it.
    const selector = fresh.role('Z', 'SELECTOR', 'every_store', ['titles:read:all', 'authors:read', 'copies:read', 'acquisitions:write'], {
      kind: 'SYSTEM',
    });
    // A custom role whose name the network already uses, in another case.
    const sommelier = fresh.role('Z', 'sommelier', 'every_store', ['titles:read:all']);
    const caixa = fresh.role('Z', 'Caixa da casa', 'every_store', ['copies:read']);
    // R's "Gerente regional" is management: it does not collide with a store role.
    const gerente = fresh.role('Z', 'Gerente regional', 'every_store', ['authors:read']);
    // The ending "(Loja Z)" is taken by an archived role: the next one is used.
    const turnos = fresh.role('Z', 'Turnos', 'every_store', ['shift:end:any', 'copies:read']);
    const archivedTurnos = fresh.role('Z', 'Turnos (Loja Z)', 'every_store', ['copies:read'], { archivedAt: new Date('2026-12-01') });
    fresh.member('ana', 'Z', [director]);
    fresh.member('bia', 'Z', [clerk, sommelier]);
    fresh.member('caio', 'Z', [treasurer]);
    fresh.member('dani', 'Z', [selector, caixa]);
    fresh.member('eva', 'Z', [gerente]);
    fresh.member('fabi', 'Z', [turnos]);
    const ids = { director, clerk, treasurer, selector, sommelier, caixa, gerente, turnos, archivedTurnos };
    const join = (db: RbacChainDb = fresh.chain.db) =>
      rolesOnStoreJoin(db, { storeId: 'Z', rootId: 'R', storeName: 'Loja Z', ownerRoles: OWNER_ROLES });
    return { w: fresh, ids, join };
  }

  it('each person of the store holds the same permissions at it, before and after', async () => {
    const { w, join } = joining();
    const before = await w.snapshot('Z');
    await join();
    w.parents.set('Z', 'org:R');
    expect(await w.snapshot('Z')).toEqual(before);
    // Not vacuous: the store's people hold something.
    expect(before.bia).toContain('copies:read');
    expect(before.ana).toContain('titles:write');
  });

  it('renames each colliding CUSTOM role in place with the store ending, ids and links kept; SYSTEM roles keep their names; all become "Só da loja"', async () => {
    const { w, ids, join } = joining();
    const links = [...w.fake.state.membershipRoles];
    const result = await join();
    expect(w.rolesOf('Z')).toEqual(
      [
        { id: ids.caixa, name: 'Caixa da casa', kind: 'CUSTOM', level: 'one_store', archived: false },
        { id: ids.clerk, name: 'CLERK', kind: 'SYSTEM', level: 'one_store', archived: false },
        { id: ids.director, name: 'DIRECTOR', kind: 'SYSTEM', level: 'one_store', archived: false },
        { id: ids.gerente, name: 'Gerente regional', kind: 'CUSTOM', level: 'one_store', archived: false },
        { id: ids.selector, name: 'SELECTOR', kind: 'SYSTEM', level: 'one_store', archived: false },
        { id: ids.sommelier, name: 'sommelier (Loja Z)', kind: 'CUSTOM', level: 'one_store', archived: false },
        { id: ids.treasurer, name: 'TREASURER', kind: 'SYSTEM', level: 'one_store', archived: false },
        { id: ids.turnos, name: 'Turnos (Loja Z 2)', kind: 'CUSTOM', level: 'one_store', archived: false },
        { id: ids.archivedTurnos, name: 'Turnos (Loja Z)', kind: 'CUSTOM', level: 'one_store', archived: true },
      ].sort((a, b) => a.name.localeCompare(b.name)),
    );
    expect(w.fake.state.membershipRoles).toEqual(links);
    expect(result.renamed.map((r) => r.to).sort()).toEqual(['Turnos (Loja Z 2)', 'sommelier (Loja Z)'].sort());
  });

  it('never renames the owner role: it stays at the store as "Só da loja"', async () => {
    const { w, ids, join } = joining();
    await join();
    const director = w.fake.state.roles.find((r) => r.id === ids.director)!;
    expect(director).toMatchObject({ name: 'DIRECTOR', locked: true, clientId: 'Z' });
    expect(w.chain.levels.get(ids.director)).toBe('one_store');
  });

  it('every member keeps their tier: the owner keeps the owner role, each ready tier role its holders', async () => {
    const { w, join } = joining();
    const before = w.tiers('Z');
    await join();
    expect(w.tiers('Z')).toEqual(before);
    expect(before).toMatchObject({ ana: ['DIRECTOR'], bia: ['CLERK'], caio: ['TREASURER'], dani: ['SELECTOR'] });
  });

  it("leaves the network's roles as they were: its version comes in beside the store's", async () => {
    const { w, join } = joining();
    const network = w.rolesOf('R');
    await join();
    w.parents.set('Z', 'org:R');
    expect(w.rolesOf('R')).toEqual(network);
    // Someone the network gives CLERK at its root reaches Z with the network's CLERK.
    assignRole(w.fake.state, 'gil', 'CLERK', 'org:R');
    w.chain.owners.set('gil|CLERK|org:R', 'R');
    expect(await w.permissionsAt('gil', 'Z')).toContain('loans:checkout');
  });

  it('a grant by membership link keeps its permissions when its role is renamed', async () => {
    const { w, join } = joining();
    const before = await w.permissionsAt('bia', 'Z');
    await join();
    w.parents.set('Z', 'org:R');
    expect(await w.permissionsAt('bia', 'Z')).toEqual(before);
    expect(before).toEqual(['copies:read', 'titles:read:all']);
  });

  it('runs in at most four statements, the renames in one', async () => {
    const { w, join } = joining();
    const { db, statements } = counted(w.chain.db);
    await join(db);
    expect(statements).toEqual(['role.findMany', 'role.findMany', 'renameRoles', 'role.updateMany']);
  });

  it('renames a single colliding role as well', async () => {
    const w = world();
    seedNetwork(w);
    const turnos = w.role('Z', 'Turnos', 'every_store', ['copies:read']);
    await rolesOnStoreJoin(w.chain.db, { storeId: 'Z', rootId: 'R', storeName: 'Loja Z', ownerRoles: OWNER_ROLES });
    expect(w.rolesOf('Z')).toEqual([{ id: turnos, name: 'Turnos (Loja Z)', kind: 'CUSTOM', level: 'one_store', archived: false }]);
  });

  it('with nothing colliding: three statements', async () => {
    const w = world();
    seedNetwork(w);
    w.role('Z', 'Caixa da casa', 'every_store', ['copies:read']);
    const { db, statements } = counted(w.chain.db);
    await rolesOnStoreJoin(db, { storeId: 'Z', rootId: 'R', storeName: 'Loja Z', ownerRoles: OWNER_ROLES });
    expect(statements).toEqual(['role.findMany', 'role.findMany', 'role.updateMany']);
  });

  it('needs no rename binding when only SYSTEM roles collide', async () => {
    const w = world({ rename: false });
    seedNetwork(w);
    const clerk = w.role('Z', 'CLERK', 'every_store', ['copies:read'], { kind: 'SYSTEM' });
    await rolesOnStoreJoin(w.chain.db, { storeId: 'Z', rootId: 'R', storeName: 'Loja Z', ownerRoles: OWNER_ROLES });
    expect(w.rolesOf('Z')).toEqual([{ id: clerk, name: 'CLERK', kind: 'SYSTEM', level: 'one_store', archived: false }]);
  });

  it('runs inside the caller\'s transaction: a tree move that fails after it leaves the roles as they were', async () => {
    const { w } = joining();
    const roles = structuredClone(w.fake.state.roles);
    await expect(
      w.chain.db.$transaction(async (tx) => {
        await rolesOnStoreJoinInTx(tx, { storeId: 'Z', rootId: 'R', storeName: 'Loja Z', ownerRoles: OWNER_ROLES });
        throw new Error('tree move failed');
      }),
    ).rejects.toThrow('tree move failed');
    expect(w.fake.state.roles).toEqual(roles);
  });

  it('is refused, writing nothing, when a rename is needed and the host has not bound the set-based rename', async () => {
    const { w, join } = joining({ rename: false });
    const roles = structuredClone(w.fake.state.roles);
    await expect(join()).rejects.toMatchObject({ code: 'RENAME_NOT_BOUND' });
    await expect(join()).rejects.toBeInstanceOf(RbacRoleMoveError);
    expect(w.fake.state.roles).toEqual(roles);
  });

  it('writes nothing when a statement fails: all or nothing', async () => {
    const { w, join } = joining();
    const roles = structuredClone(w.fake.state.roles);
    const failing: RbacChainDb = {
      ...w.chain.db,
      $transaction: (fn) =>
        w.chain.db.$transaction((tx) =>
          fn({
            ...tx,
            role: { ...tx.role, updateMany: () => Promise.reject(new Error('boom')) },
          }),
        ),
    };
    await expect(join(failing)).rejects.toThrow('boom');
    expect(w.fake.state.roles).toEqual(roles);
  });
});

describe('R-P12 — a store leaves its network', () => {
  /** S3 under R, after its join: its own roles are "Só da loja", its people hold R's too. */
  function leaving() {
    const fresh = world();
    seedNetwork(fresh);
    const director = fresh.role('S3', 'DIRECTOR', 'one_store', '*', { kind: 'SYSTEM', locked: true });
    const caixa = fresh.role('S3', 'Caixa da casa', 'one_store', ['copies:read']);
    const clerkOwn = fresh.role('S3', 'CLERK (Loja 3)', 'one_store', ['titles:read:all', 'copies:read']);
    // An archived row of the name a copy needs: it is moved out of the way.
    fresh.role('S3', 'TREASURER', 'one_store', ['budget:manage'], { archivedAt: new Date('2026-11-02') });
    fresh.member('ana', 'S3', [fresh.roleId('R', 'CLERK')]);
    fresh.member('bia', 'S3', [fresh.roleId('R', 'Sommelier'), caixa]);
    fresh.member('caio', 'S3', [fresh.roleId('R', 'TREASURER')]);
    fresh.member('dani', 'S3', [director]);
    fresh.member('eva', 'S3', [fresh.roleId('R', 'Gerente regional'), fresh.roleId('R', 'Turnos')]);
    fresh.member('fabi', 'S3', [clerkOwn, fresh.roleId('R', 'DIRECTOR')]);
    // From above: the network's owner.
    assignRole(fresh.fake.state, 'gil', 'DIRECTOR', 'org:R');
    fresh.chain.owners.set('gil|DIRECTOR|org:R', 'R');
    const leave = (db: RbacChainDb = fresh.chain.db) =>
      rolesOnStoreLeave(db, { storeId: 'S3', rootId: 'R', storeName: 'Loja 3', ownerRoles: OWNER_ROLES });
    return { w: fresh, leave, ids: { director, caixa, clerkOwn } };
  }

  it('each person of the store holds the same permissions at it, before and after', async () => {
    const { w, leave } = leaving();
    const before = await w.snapshot('S3');
    delete before.gil;
    await leave();
    w.parents.delete('S3');
    const after = await w.snapshot('S3');
    delete after.gil;
    expect(after).toEqual(before);
    expect(before.ana).toContain('loans:checkout');
    expect(before.caio).toContain('budget:manage');
  });

  it("the store gets its own copy of each of the network's \"Todas as lojas\" roles as it was that day; management stays behind", async () => {
    const { w, leave, ids } = leaving();
    const network = structuredClone(w.rolesOf('R'));
    const networkRows = structuredClone(w.fake.state.roles.filter((r) => r.clientId === 'R'));
    await leave();
    const own = w.rolesOf('S3').filter((r) => !r.archived);
    expect(own.map((r) => r.name).sort()).toEqual(
      ['CLERK', 'CLERK (Loja 3)', 'Caixa da casa', 'DIRECTOR', 'SELECTOR', 'Sommelier', 'TREASURER', 'Turnos'].sort(),
    );
    expect(own.every((r) => r.level === 'every_store')).toBe(true);
    // Its own roles keep their ids; the owner role is its own, not a copy.
    expect(own.find((r) => r.name === 'DIRECTOR')!.id).toBe(ids.director);
    expect(own.find((r) => r.name === 'Caixa da casa')!.id).toBe(ids.caixa);
    // The copies carry the network's permissions of that day.
    for (const name of ['CLERK', 'TREASURER', 'SELECTOR', 'Sommelier', 'Turnos']) {
      const copy = w.fake.state.roles.find((r) => r.clientId === 'S3' && r.name === name && r.archivedAt === null)!;
      const source = networkRows.find((r) => r.name === name)!;
      expect(copy).toMatchObject({ permissions: source.permissions, kind: source.kind });
      expect(copy.id).not.toBe(source.id);
    }
    expect(own.some((r) => r.name === 'Gerente regional')).toBe(false);
    // The network is untouched.
    expect(w.rolesOf('R')).toEqual(network);
    // The archived row that held the name was moved aside, still archived.
    expect(w.rolesOf('S3').filter((r) => r.archived).map((r) => r.name)).toEqual(['TREASURER (Loja 3)']);
  });

  it("no link of the store points at a network role it copied any more", async () => {
    const { w, leave } = leaving();
    await leave();
    const copied = new Set(
      w.fake.state.roles.filter((r) => r.clientId === 'R' && w.chain.levels.get(r.id) === 'every_store').map((r) => r.id),
    );
    const storeMemberships = new Set(w.fake.state.memberships.filter((m) => m.clientId === 'S3').map((m) => m.id));
    const stale = w.fake.state.membershipRoles.filter((l) => storeMemberships.has(l.membershipId) && copied.has(l.roleId));
    expect(stale).toEqual([]);
  });

  it('people from above lose the store once the tree moves, with no cache to clear', async () => {
    const { w, leave } = leaving();
    expect(await w.permissionsAt('gil', 'S3')).toContain('titles:write');
    await leave();
    w.parents.delete('S3');
    expect(await w.permissionsAt('gil', 'S3')).toEqual([]);
    // Still the network's owner at the network.
    expect(await w.permissionsAt('gil', 'org:R')).toContain('titles:write');
  });

  it("keeps the store's owner role when its permissions differ: the network's comes in beside it, named aside and locked", async () => {
    const w = world();
    seedNetwork(w);
    const director = w.role('S3', 'DIRECTOR', 'one_store', ['titles:read:all'], { kind: 'SYSTEM', locked: true });
    w.member('ana', 'S3', [w.roleId('R', 'DIRECTOR')]);
    w.member('dani', 'S3', [director]);
    const before = await w.snapshot('S3');
    await rolesOnStoreLeave(w.chain.db, { storeId: 'S3', rootId: 'R', storeName: 'Loja 3', ownerRoles: OWNER_ROLES });
    w.parents.delete('S3');
    expect(await w.snapshot('S3')).toEqual(before);
    const rows = w.fake.state.roles
      .filter((r) => r.clientId === 'S3' && r.name.startsWith('DIRECTOR'))
      .sort((x, y) => x.name.localeCompare(y.name));
    expect(rows.map((r) => [r.name, r.id === director, r.locked, r.permissions])).toEqual([
      ['DIRECTOR', true, true, '["titles:read:all"]'],
      ['DIRECTOR (Loja 3)', false, true, '*'],
    ]);
  });

  it("a person holding the store's owner role and the network's identical one keeps one link", async () => {
    const { w, leave, ids } = leaving();
    const dani = w.fake.state.memberships.find((m) => m.clientId === 'S3' && m.userId === 'dani')!;
    w.fake.state.membershipRoles.push({ id: 'mr-dani-network-director', membershipId: dani.id, roleId: w.roleId('R', 'DIRECTOR') });
    await leave();
    expect(w.fake.state.membershipRoles.filter((l) => l.membershipId === dani.id).map((l) => l.roleId)).toEqual([ids.director]);
  });

  it("every member keeps their tier: the store's SYSTEM roles keep their names, a differing network one comes in named aside as CUSTOM", async () => {
    const w = world();
    seedNetwork(w);
    const director = w.role('S3', 'DIRECTOR', 'one_store', '*', { kind: 'SYSTEM', locked: true });
    const selector = w.role('S3', 'SELECTOR', 'one_store', ['titles:read:all'], { kind: 'SYSTEM' });
    w.member('dani', 'S3', [director]);
    w.member('caio', 'S3', [selector]);
    w.member('ana', 'S3', [w.roleId('R', 'SELECTOR')]);
    const before = await w.snapshot('S3');
    const tiers = w.tiers('S3');
    const result = await rolesOnStoreLeave(w.chain.db, { storeId: 'S3', rootId: 'R', storeName: 'Loja 3', ownerRoles: OWNER_ROLES });
    w.parents.delete('S3');
    expect(await w.snapshot('S3')).toEqual(before);
    expect(w.tiers('S3')).toMatchObject({ dani: tiers.dani, caio: tiers.caio });
    expect(tiers).toMatchObject({ dani: ['DIRECTOR'], caio: ['SELECTOR'] });
    expect(result.renamed).toEqual([]);
    const aside = w.fake.state.roles.find((r) => r.clientId === 'S3' && r.name === 'SELECTOR (Loja 3)')!;
    expect(aside).toMatchObject({ kind: 'CUSTOM', permissions: w.fake.state.roles.find((r) => r.id === w.roleId('R', 'SELECTOR'))!.permissions });
    expect(w.fake.state.roles.find((r) => r.id === selector)).toMatchObject({ name: 'SELECTOR', kind: 'SYSTEM', clientId: 'S3' });
  });

  it('runs in at most nine statements', async () => {
    const { w, leave } = leaving();
    const { db, statements } = counted(w.chain.db);
    await leave(db);
    expect(statements).toEqual([
      'role.findMany',
      'role.findMany',
      'membership.findMany',
      'membershipRole.findMany',
      'renameRoles',
      'role.createMany',
      'membershipRole.createMany',
      'membershipRole.deleteMany',
      'role.updateMany',
    ]);
  });

  it('writes nothing when a statement fails: all or nothing', async () => {
    const { w, leave } = leaving();
    const roles = structuredClone(w.fake.state.roles);
    const links = structuredClone(w.fake.state.membershipRoles);
    const failing: RbacChainDb = {
      ...w.chain.db,
      $transaction: (fn) =>
        w.chain.db.$transaction((tx) =>
          fn({
            ...tx,
            membershipRole: { ...tx.membershipRole, deleteMany: () => Promise.reject(new Error('boom')) },
          }),
        ),
    };
    await expect(leave(failing)).rejects.toThrow('boom');
    expect(w.fake.state.roles).toEqual(roles);
    expect(w.fake.state.membershipRoles).toEqual(links);
  });
});

describe('R-P13 — the first network made from a store', () => {
  function founding() {
    const fresh = world();
    const director = fresh.role('Z', 'DIRECTOR', 'every_store', '*', { kind: 'SYSTEM', locked: true });
    const clerk = fresh.role('Z', 'CLERK', 'every_store', ['titles:read:all', 'copies:read'], { kind: 'SYSTEM' });
    const caixa = fresh.role('Z', 'Caixa da casa', 'every_store', ['copies:read']);
    fresh.member('ana', 'Z', [director]);
    fresh.member('bia', 'Z', [clerk, caixa]);
    const found = (db: RbacChainDb = fresh.chain.db) => rolesOnNetworkFromStore(db, { storeId: 'Z', rootId: 'N' });
    return { w: fresh, found, ids: { director, clerk, caixa } };
  }

  it("the store's CUSTOM roles become the network's \"Todas as lojas\" roles; its SYSTEM roles stay as \"Só da loja\"; nobody's permissions at the store change", async () => {
    const { w, found, ids } = founding();
    const before = await w.snapshot('Z');
    await found();
    w.parents.set('Z', 'org:N');
    expect(await w.snapshot('Z')).toEqual(before);
    expect(before.bia).toEqual(['copies:read', 'titles:read:all']);
    expect(w.rolesOf('Z')).toEqual([
      { id: ids.clerk, name: 'CLERK', kind: 'SYSTEM', level: 'one_store', archived: false },
      { id: ids.director, name: 'DIRECTOR', kind: 'SYSTEM', level: 'one_store', archived: false },
    ]);
    expect(w.rolesOf('N')).toEqual([{ id: ids.caixa, name: 'Caixa da casa', kind: 'CUSTOM', level: 'every_store', archived: false }]);
  });

  it('every member keeps their tier: the founder keeps the owner role at the store', async () => {
    const { w, found } = founding();
    const before = w.tiers('Z');
    await found();
    expect(w.tiers('Z')).toEqual(before);
    expect(before).toEqual({ ana: ['DIRECTOR'], bia: ['CLERK'] });
  });

  it("runs inside the caller's transaction: a tree move that fails after it leaves every role at the store", async () => {
    const { w } = founding();
    const roles = structuredClone(w.fake.state.roles);
    await expect(
      w.chain.db.$transaction(async (tx) => {
        await rolesOnNetworkFromStoreInTx(tx, { storeId: 'Z', rootId: 'N' });
        throw new Error('tree move failed');
      }),
    ).rejects.toThrow('tree move failed');
    expect(w.fake.state.roles).toEqual(roles);
  });

  it('runs in three statements', async () => {
    const { w, found } = founding();
    const { db, statements } = counted(w.chain.db);
    await found(db);
    expect(statements).toEqual(['role.findMany', 'role.updateMany', 'role.updateMany']);
  });

  it('is refused, writing nothing, when the network already has roles', async () => {
    const { w, found } = founding();
    w.role('N', 'CLERK', 'every_store', ['copies:read']);
    const roles = structuredClone(w.fake.state.roles);
    await expect(found()).rejects.toMatchObject({ code: 'NETWORK_HAS_ROLES' });
    expect(w.fake.state.roles).toEqual(roles);
  });
});
