/**
 * FUT-8301 integration contract, READ side (R1 code review, carried to
 * FUT-8306): who may do what at which place, by role level, with the `levels`
 * port bound over ONE database. Each case names who, the place, the role's
 * level and owner, and the verdict. Loads on main's engine too (no import of a
 * file FUT-8301 adds): there `levels` is ignored, and the NEW cases fail by
 * assertion; the GUARD cases pass on both.
 *
 * Tree (./state-chain-db): R ⊃ { G ⊃ {S1, S2}, S3 }; Q ⊃ {T1} another network;
 * Z standalone.
 */
import { describe, expect, it } from 'vitest';

import { createRbac } from '../../../core/engine';
import { DEMO_CATALOG, type DemoPermission } from '../../../__tests__/demo-catalog';
import { loadSubjectGrants } from '../../engine';
import { PT_BR_RBAC_MESSAGES } from '../../pt-BR';
import { assignRole, createFakeRbacDb, enrolMember, seedRole } from '../fake-db';

import { scopeParent, stateChainDb } from './state-chain-db';

type Level = 'every_store' | 'management' | 'one_store';

function world() {
  const fake = createFakeRbacDb();
  const chain = stateChainDb(fake.state);
  const config = {
    db: () => Promise.resolve(fake.db),
    scopeParent,
    warmScope: () => Promise.resolve(),
    levels: { db: () => Promise.resolve(chain.db), messages: PT_BR_RBAC_MESSAGES },
  };
  const rbac = createRbac<DemoPermission>({
    permissions: DEMO_CATALOG.permissions,
    roles: DEMO_CATALOG.roleTemplates,
    // Typed loosely: on main `levels` is not a config key.
    resolver: async (actorId) => [...(await loadSubjectGrants(config as never, actorId)).assignments],
    globalScope: 'GLOBAL',
    scopeParent,
  });
  /** A stored role, at its owner, with its level. */
  const role = (
    clientId: string,
    name: string,
    level: Level,
    permissions: readonly string[] = ['titles:write'],
    archivedAt: Date | null = null,
  ): string => {
    const id = seedRole(fake.state, { clientId, name, permissions, archivedAt });
    chain.levels.set(id, level);
    return id;
  };
  /** An `org:` grant as FUT-8301's writer leaves it: the owner it resolved to. */
  const orgGrant = (userId: string, roleName: string, scope: string, owner: string | null): void => {
    assignRole(fake.state, userId, roleName, scope);
    chain.owners.set(`${userId}|${roleName}|${scope}`, owner);
  };
  /** A store membership linked to the role row `roleId` (owned anywhere). */
  const memberHolding = (userId: string, store: string, roleId: string, active = true): void => {
    const membershipId = enrolMember(fake.state, store, userId, '__none__', { active });
    fake.state.membershipRoles.push({ id: `mr-${membershipId}-${roleId}`, membershipId, roleId });
  };
  const can = (userId: string, scope: string, permission: DemoPermission = 'titles:write') =>
    rbac.can(userId, permission, null, { scope });
  return { fake, chain, role, orgGrant, memberHolding, can };
}

describe('every_store — "Todas as lojas"', () => {
  it('NEW: a custom root role at a group gives its stored permissions in every store of the group, nowhere else', async () => {
    const w = world();
    w.role('R', 'Sommelier', 'every_store');
    w.orgGrant('ana', 'Sommelier', 'org:G', 'R');
    await expect(w.can('ana', 'S1')).resolves.toBe(true);
    await expect(w.can('ana', 'S2')).resolves.toBe(true);
    await expect(w.can('ana', 'org:G')).resolves.toBe(true);
    // No reach sideways (S3 under R, outside G) nor upward (the root).
    await expect(w.can('ana', 'S3')).resolves.toBe(false);
    await expect(w.can('ana', 'org:R')).resolves.toBe(false);
  });

  it('NEW: the same role at the network root reaches every store of the network and the root itself', async () => {
    const w = world();
    w.role('R', 'Sommelier', 'every_store');
    w.orgGrant('ana', 'Sommelier', 'org:R', 'R');
    for (const scope of ['org:R', 'org:G', 'S1', 'S2', 'S3']) {
      await expect(w.can('ana', scope)).resolves.toBe(true);
    }
    await expect(w.can('ana', 'T1')).resolves.toBe(false);
    await expect(w.can('ana', 'Z')).resolves.toBe(false);
  });

  it('NEW: a store member holding the root role resolves it at their store, and only there', async () => {
    const w = world();
    const id = w.role('R', 'Sommelier', 'every_store');
    w.memberHolding('bia', 'S1', id);
    await expect(w.can('bia', 'S1')).resolves.toBe(true);
    await expect(w.can('bia', 'S2')).resolves.toBe(false);
    await expect(w.can('bia', 'org:G')).resolves.toBe(false);
  });

  it("NEW: the stored permissions win over the template of the same name (a ready role the network changed)", async () => {
    const w = world();
    // The template SELECTOR holds acquisitions:write; the network narrowed it.
    w.role('R', 'SELECTOR', 'every_store', ['titles:read:all']);
    w.orgGrant('ana', 'SELECTOR', 'org:G', 'R');
    await expect(w.can('ana', 'S1', 'titles:read:all')).resolves.toBe(true);
    await expect(w.can('ana', 'S1', 'acquisitions:write')).resolves.toBe(false);
  });
});

describe('management — "Só a gerência"', () => {
  it('NEW: given at a group, it grants at the group and its stores', async () => {
    const w = world();
    w.role('R', 'Gerente regional', 'management');
    w.orgGrant('caio', 'Gerente regional', 'org:G', 'R');
    await expect(w.can('caio', 'org:G')).resolves.toBe(true);
    await expect(w.can('caio', 'S1')).resolves.toBe(true);
    await expect(w.can('caio', 'S3')).resolves.toBe(false);
  });

  it('NEW: given at the network root, it grants at the root', async () => {
    const w = world();
    w.role('R', 'Gerente regional', 'management');
    w.orgGrant('caio', 'Gerente regional', 'org:R', 'R');
    await expect(w.can('caio', 'org:R')).resolves.toBe(true);
    await expect(w.can('caio', 'S3')).resolves.toBe(true);
  });

  it('NEW: held through a store membership it grants nothing, root-owned or store-owned', async () => {
    const w = world();
    const rootOwned = w.role('R', 'Gerente regional', 'management');
    const storeOwned = w.role('S2', 'Supervisor', 'management');
    w.memberHolding('dani', 'S1', rootOwned);
    w.memberHolding('edu', 'S2', storeOwned);
    await expect(w.can('dani', 'S1')).resolves.toBe(false);
    await expect(w.can('edu', 'S2')).resolves.toBe(false);
  });
});

describe('one_store — "Só uma loja"', () => {
  it("GUARD: the store's own role grants at that store to its member", async () => {
    const w = world();
    const id = w.role('S1', 'Entregador da casa', 'one_store');
    w.memberHolding('fabi', 'S1', id);
    await expect(w.can('fabi', 'S1')).resolves.toBe(true);
    await expect(w.can('fabi', 'S2')).resolves.toBe(false);
  });

  it('GUARD: held at another store, or named at a group or at the root, it grants nothing', async () => {
    const w = world();
    const id = w.role('S1', 'Entregador da casa', 'one_store');
    w.memberHolding('gil', 'S2', id);
    w.orgGrant('hugo', 'Entregador da casa', 'org:G', 'S1');
    w.orgGrant('ivo', 'Entregador da casa', 'org:R', 'S1');
    await expect(w.can('gil', 'S2')).resolves.toBe(false);
    await expect(w.can('gil', 'S1')).resolves.toBe(false);
    await expect(w.can('hugo', 'S1')).resolves.toBe(false);
    await expect(w.can('ivo', 'S1')).resolves.toBe(false);
  });

  it('GUARD: a store role stored with the default level (the FUT-8303 backfill) still grants at its store', async () => {
    const w = world();
    const id = w.role('S1', 'Caixa da casa', 'every_store');
    w.memberHolding('jo', 'S1', id);
    await expect(w.can('jo', 'S1')).resolves.toBe(true);
    await expect(w.can('jo', 'S2')).resolves.toBe(false);
  });
});

describe('archived and missing roles resolve to deny, never to a broader grant', () => {
  it('NEW: an org: grant whose role was archived at its owner grants nothing, not the template of that name', async () => {
    const w = world();
    w.role('R', 'SELECTOR', 'every_store', ['titles:read:all'], new Date(0));
    w.orgGrant('ana', 'SELECTOR', 'org:G', 'R');
    await expect(w.can('ana', 'S1', 'acquisitions:write')).resolves.toBe(false);
    await expect(w.can('ana', 'S1', 'titles:read:all')).resolves.toBe(false);
  });

  it('GUARD: a membership linked to an archived role grants nothing', async () => {
    const w = world();
    const id = w.role('R', 'Sommelier', 'every_store', ['titles:write'], new Date(0));
    w.memberHolding('bia', 'S1', id);
    await expect(w.can('bia', 'S1')).resolves.toBe(false);
  });

  it('GUARD: a disabled membership grants nothing', async () => {
    const w = world();
    const id = w.role('R', 'Sommelier', 'every_store');
    w.memberHolding('bia', 'S1', id, false);
    await expect(w.can('bia', 'S1')).resolves.toBe(false);
  });
});

describe('no grant crosses to another network or tenant', () => {
  it("GUARD: a store of another network holding this network's root role is not reached", async () => {
    const w = world();
    const id = w.role('R', 'Sommelier', 'every_store');
    w.memberHolding('kim', 'T1', id);
    w.memberHolding('lia', 'Z', id);
    await expect(w.can('kim', 'T1')).resolves.toBe(false);
    await expect(w.can('lia', 'Z')).resolves.toBe(false);
  });

  it("FINDING R1-code-1: an org: grant whose stored owner is outside the place's chain grants nothing", async () => {
    // role_client_id names Q, the root of ANOTHER network (a stale owner after
    // G moves networks, or a wrong backfill): Q's role must not apply at G.
    const w = world();
    w.role('Q', 'Sommelier', 'every_store');
    w.orgGrant('ana', 'Sommelier', 'org:G', 'Q');
    await expect(w.can('ana', 'S1')).resolves.toBe(false);
  });

  it("FINDING R1-code-1: nor does one whose owner is a store (a store's role never sits above a group)", async () => {
    const w = world();
    w.role('T1', 'Sommelier', 'every_store');
    w.orgGrant('ana', 'Sommelier', 'org:G', 'T1');
    await expect(w.can('ana', 'S1')).resolves.toBe(false);
  });
});

describe('standalone store, unchanged', () => {
  it("GUARD: a standalone store's member keeps its own custom role", async () => {
    const w = world();
    const id = w.role('Z', 'Voluntário', 'every_store', ['titles:read:all']);
    w.memberHolding('mia', 'Z', id);
    await expect(w.can('mia', 'Z', 'titles:read:all')).resolves.toBe(true);
  });

  it('GUARD: with the port unbound, a legacy org: grant reads the template as before', async () => {
    const fake = createFakeRbacDb();
    assignRole(fake.state, 'ana', 'SELECTOR', 'org:G');
    const unbound = createRbac<DemoPermission>({
      permissions: DEMO_CATALOG.permissions,
      roles: DEMO_CATALOG.roleTemplates,
      resolver: async (actorId) => [
        ...(await loadSubjectGrants({ db: () => Promise.resolve(fake.db) }, actorId)).assignments,
      ],
      globalScope: 'GLOBAL',
      scopeParent,
    });
    await expect(unbound.can('ana', 'acquisitions:write', null, { scope: 'S1' })).resolves.toBe(true);
  });
});
