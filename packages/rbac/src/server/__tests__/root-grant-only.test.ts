/**
 * A permission held only through a grant at the network root (FUT-8612, contract
 * T-Q5). The catalogue marks the PERMISSION, never a role: inside a network the
 * permission is conferred only by a grant whose scope has no parent (the root's
 * `org:` scope). A group grant, a store grant, and the root's role row reused at
 * a group do not confer it. A standalone tenant has no parent, so its grants
 * resolve exactly as before.
 */
import { describe, expect, it } from 'vitest';

import { canWith, permissionsFor, type CanContext } from '../../core/can';
import { composePermissions } from '../../core/compose';
import { RbacCatalogError } from '../../core/catalog-integrity';
import { createRbac } from '../../core/engine';
import { buildRoleIndex } from '../../core/roles';
import type { PermissionRegistry, RoleAssignment } from '../../core/types';
import { DEMO_CATALOG, type DemoPermission } from '../../__tests__/demo-catalog';
import type { RbacDbProvider } from '../db';
import { createDbEngine, loadSubjectGrants } from '../engine';
import { createImpersonationCeiling } from '../impersonation-ceiling';
import type { RbacLevelsPort } from '../levels';
import { PT_BR_RBAC_LEVEL_MESSAGES } from '../pt-BR';
import { belowRootOf, grantChainRole, judgePlacedGrant } from '../role-chain';

import { createFakeChainDb, type FakeChainRole } from './fake-chain-db';
import { assignRole, createFakeRbacDb, enrolMember } from './fake-db';

/** S1, S2 under group G, under root R; S0 right under R; S9 alone (standalone). */
const PARENTS: Record<string, string> = { S1: 'org:G', S2: 'org:G', S0: 'org:R', 'org:G': 'org:R' };
const scopeParent = (scope: string): string | null => PARENTS[scope] ?? null;
/**
 * The scopes the host KNOWS have no parent. A `null` parent alone is not proof
 * of a root: a host answers `null` for an edge it has not read too.
 */
const ROOTS = new Set(['org:R', 'S9']);
const scopeIsRoot = (scope: string): boolean => ROOTS.has(scope);

/** The marked permission. */
const ROOT_ONLY = 'loans:waive';

const MARKED: PermissionRegistry<DemoPermission> = {
  ...DEMO_CATALOG.permissions,
  rootGrantOnly: (permission) => permission === ROOT_ONLY,
};

function role(over: Partial<FakeChainRole> & Pick<FakeChainRole, 'id' | 'clientId' | 'name'>): FakeChainRole {
  return {
    permissions: JSON.stringify([ROOT_ONLY, 'titles:write']),
    description: null,
    level: 'every_store',
    archivedAt: null,
    ...over,
  };
}

function world(
  roles: FakeChainRole[],
  permissions: PermissionRegistry<DemoPermission> = MARKED,
  parents: Record<string, string> = PARENTS,
) {
  const main = createFakeRbacDb();
  const chain = createFakeChainDb(roles);
  const levels: RbacLevelsPort = { db: () => Promise.resolve(chain.db), messages: PT_BR_RBAC_LEVEL_MESSAGES };
  const parentOf = (scope: string): string | null => parents[scope] ?? null;
  const config = { db: () => Promise.resolve(main.db), scopeParent: parentOf, warmScope: () => Promise.resolve(), levels };
  const rbac = createRbac<DemoPermission>({
    permissions,
    roles: DEMO_CATALOG.roleTemplates,
    resolver: async (actorId) => [...(await loadSubjectGrants(config, actorId)).assignments],
    globalScope: 'GLOBAL',
    scopeParent: parentOf,
    scopeIsRoot,
  });
  const grantAt = (userId: string, roleName: string, scope: string, roleClientId: string | null): void => {
    assignRole(main.state, userId, roleName, scope);
    chain.assignments.push({ userId, roleName, scope, roleClientId });
  };
  const member = (userId: string, clientId: string, roleId: string): void => {
    enrolMember(main.state, clientId, userId, 'none', { active: true });
    chain.memberships.push({ userId, clientId, active: true, roleId });
  };
  return { rbac, grantAt, member, chain };
}

const ADMIN_AT_ROOT = role({ id: 'r-root', clientId: 'R', name: 'ADMIN' });

describe('inside a network, a root-only permission', () => {
  it("is held at a store below the root through the root's grant", async () => {
    const w = world([ADMIN_AT_ROOT]);
    w.grantAt('u1', 'ADMIN', 'org:R', 'R');
    await expect(w.rbac.can('u1', ROOT_ONLY, null, { scope: 'S1' })).resolves.toBe(true);
    await expect(w.rbac.can('u1', ROOT_ONLY, null, { scope: 'S0' })).resolves.toBe(true);
    await expect(w.rbac.can('u1', ROOT_ONLY, null, { scope: 'org:G' })).resolves.toBe(true);
  });

  it("is not held through the root's role row reused at a group", async () => {
    const w = world([ADMIN_AT_ROOT]);
    w.grantAt('u1', 'ADMIN', 'org:G', 'R');
    await expect(w.rbac.can('u1', ROOT_ONLY, null, { scope: 'S1' })).resolves.toBe(false);
    await expect(w.rbac.can('u1', ROOT_ONLY, null, { scope: 'org:G' })).resolves.toBe(false);
    // The grant itself still works for everything else it gives.
    await expect(w.rbac.can('u1', 'titles:write', null, { scope: 'S1' })).resolves.toBe(true);
  });

  it("is not held through a group's own role", async () => {
    const w = world([role({ id: 'r-g', clientId: 'G', name: 'ADMIN', level: 'management' })]);
    w.grantAt('u1', 'ADMIN', 'org:G', 'G');
    await expect(w.rbac.can('u1', ROOT_ONLY, null, { scope: 'S1' })).resolves.toBe(false);
    await expect(w.rbac.can('u1', 'titles:write', null, { scope: 'S1' })).resolves.toBe(true);
  });

  it('is not held through a store grant, a custom role or the wildcard', async () => {
    const w = world([
      role({ id: 'r-s1', clientId: 'S1', name: 'ADMIN', level: 'one_store' }),
      role({ id: 'r-s2', clientId: 'S2', name: 'OWNER', level: 'one_store', permissions: '*' }),
    ]);
    w.member('u1', 'S1', 'r-s1');
    w.member('u2', 'S2', 'r-s2');
    await expect(w.rbac.can('u1', ROOT_ONLY, null, { scope: 'S1' })).resolves.toBe(false);
    await expect(w.rbac.can('u1', 'titles:write', null, { scope: 'S1' })).resolves.toBe(true);
    await expect(w.rbac.can('u2', ROOT_ONLY, null, { scope: 'S2' })).resolves.toBe(false);
    await expect(w.rbac.can('u2', 'config:write', null, { scope: 'S2' })).resolves.toBe(true);
  });

  it('is not held through a legacy template grant at a group, even a wildcard one', async () => {
    const w = world([]);
    w.grantAt('u1', 'DIRECTOR', 'org:G', null);
    await expect(w.rbac.can('u1', ROOT_ONLY, null, { scope: 'S1' })).resolves.toBe(false);
    await expect(w.rbac.can('u1', 'config:write', null, { scope: 'S1' })).resolves.toBe(true);
  });

  it('is held by a platform grant at GLOBAL', async () => {
    const w = world([]);
    w.grantAt('u1', 'DIRECTOR', 'GLOBAL', null);
    await expect(w.rbac.can('u1', ROOT_ONLY, null, { scope: 'S1' })).resolves.toBe(true);
  });
});

describe('an edge the host has not read', () => {
  // `org:G` missing from the walk: the host answers `null` for it, as it does
  // for a cold or expired edge. Unknown is not a root, so nothing is conferred.
  const COLD = Object.fromEntries(Object.entries(PARENTS).filter(([scope]) => scope !== 'org:G'));

  it("does not make a group's own role a root grant", async () => {
    const w = world([role({ id: 'r-g', clientId: 'G', name: 'ADMIN', level: 'management' })], MARKED, COLD);
    w.grantAt('u1', 'ADMIN', 'org:G', 'G');
    await expect(w.rbac.can('u1', 'titles:write', null, { scope: 'org:G' })).resolves.toBe(true);
    await expect(w.rbac.can('u1', ROOT_ONLY, null, { scope: 'org:G' })).resolves.toBe(false);
  });

  it('does not make a legacy wildcard grant at a group a root grant', async () => {
    const w = world([], MARKED, COLD);
    w.grantAt('u1', 'DIRECTOR', 'org:G', null);
    await expect(w.rbac.can('u1', 'config:write', null, { scope: 'org:G' })).resolves.toBe(true);
    await expect(w.rbac.can('u1', ROOT_ONLY, null, { scope: 'org:G' })).resolves.toBe(false);
    expect((await w.rbac.getPermissions('u1', 'org:G')).has(ROOT_ONLY)).toBe(false);
  });
});

describe('a standalone tenant is unchanged', () => {
  it('a store owner (wildcard) and a custom role holding it still hold it', async () => {
    const w = world([
      role({ id: 'r-own', clientId: 'S9', name: 'OWNER', level: 'one_store', permissions: '*' }),
      role({ id: 'r-cus', clientId: 'S9', name: 'Gerente', level: 'one_store' }),
    ]);
    w.member('u1', 'S9', 'r-own');
    w.member('u2', 'S9', 'r-cus');
    await expect(w.rbac.can('u1', ROOT_ONLY, null, { scope: 'S9' })).resolves.toBe(true);
    await expect(w.rbac.can('u2', ROOT_ONLY, null, { scope: 'S9' })).resolves.toBe(true);
  });

  it('answers the same as an unmarked catalogue', async () => {
    const marked = world([role({ id: 'r-cus', clientId: 'S9', name: 'Gerente', level: 'one_store' })]);
    const plain = world([role({ id: 'r-cus', clientId: 'S9', name: 'Gerente', level: 'one_store' })], {
      ...DEMO_CATALOG.permissions,
    });
    marked.member('u1', 'S9', 'r-cus');
    plain.member('u1', 'S9', 'r-cus');
    const [a, b] = await Promise.all([
      marked.rbac.getPermissions('u1', 'S9'),
      plain.rbac.getPermissions('u1', 'S9'),
    ]);
    expect([...a].sort()).toEqual([...b].sort());
  });
});

describe('the pure layer', () => {
  const ctx = (rootGrantOnly?: (permission: string) => boolean): CanContext => ({
    roleIndex: buildRoleIndex(DEMO_CATALOG.roleTemplates),
    globalScope: 'GLOBAL',
    allPermissions: DEMO_CATALOG.permissions.list,
    scopeParent,
    scopeIsRoot,
    ...(rootGrantOnly ? { rootGrantOnly } : {}),
  });
  const marked = ctx((permission) => permission === ROOT_ONLY);
  const store: RoleAssignment = { role: 'OWNER', scope: 'S1', permissions: '*' };
  const root: RoleAssignment = { role: 'ADMIN', scope: 'org:R', permissions: [ROOT_ONLY] };

  it('a GLOBAL grant confers it even where the host walks GLOBAL to a parent', () => {
    // The global scope is always a root, whatever a host's walk answers for it.
    const walksGlobal: CanContext = {
      ...marked,
      scopeParent: (scope) => (scope === 'GLOBAL' ? 'org:R' : scopeParent(scope)),
    };
    const platform: RoleAssignment = { role: 'OPS', scope: 'GLOBAL', permissions: [ROOT_ONLY] };
    expect(canWith([platform], ROOT_ONLY, 'S1', walksGlobal)).toBe(true);
  });

  it('permissionsFor leaves a root-only id out of a wildcard below the root', () => {
    const held = permissionsFor([store], 'S1', marked);
    expect(held.has(ROOT_ONLY)).toBe(false);
    expect(held.size).toBe(DEMO_CATALOG.permissions.list.length - 1);
  });

  it('permissionsFor adds it back from a root grant listed after the wildcard', () => {
    expect(permissionsFor([store, root], 'S1', marked).has(ROOT_ONLY)).toBe(true);
    expect(permissionsFor([root, store], 'S1', marked).size).toBe(DEMO_CATALOG.permissions.list.length);
  });

  it('with a parent walk but no root predicate, only GLOBAL confers it', () => {
    // A host that marks a permission and cannot say which scopes are roots
    // gets the deny-safe answer, never the one a cold edge would give.
    const blind: CanContext = { ...marked };
    delete blind.scopeIsRoot;
    expect(canWith([root], ROOT_ONLY, 'S1', blind)).toBe(false);
    expect(permissionsFor([root], 'S1', blind).has(ROOT_ONLY)).toBe(false);
    const platform: RoleAssignment = { role: 'OPS', scope: 'GLOBAL', permissions: [ROOT_ONLY] };
    expect(canWith([platform], ROOT_ONLY, 'S1', blind)).toBe(true);
  });

  it('with no parent walk at all, every scope is a root', () => {
    const flat: CanContext = { ...marked };
    delete flat.scopeParent;
    delete flat.scopeIsRoot;
    expect(canWith([store], ROOT_ONLY, 'S1', flat)).toBe(true);
  });

  it('with no marker, a wildcard below the root holds everything, as before', () => {
    expect(canWith([store], ROOT_ONLY, 'S1', ctx())).toBe(true);
    expect(permissionsFor([store], 'S1', ctx()).size).toBe(DEMO_CATALOG.permissions.list.length);
  });
});

describe('the catalogue marker', () => {
  it('travels from a permission spec to the composed registry', () => {
    const composed = composePermissions({
      source: 'demo',
      ids: ['a:read', 'subscription:manage'],
      permissions: {
        'a:read': { kind: 'class' },
        'subscription:manage': { kind: 'class', rootGrantOnly: true },
      },
      labels: {},
    });
    expect(composed.permissions.rootGrantOnly?.('subscription:manage')).toBe(true);
    expect(composed.permissions.rootGrantOnly?.('a:read')).toBe(false);
    expect(composed.rootGrantOnlyPermissions).toEqual(['subscription:manage']);
  });

  it('refuses a rootGrantOnly that is not a boolean', () => {
    // Collected with `=== true`: a JSON-shaped "true" would leave the id held
    // by every store owner below the root, the guard silently going away.
    const compose = (): unknown =>
      composePermissions({
        source: 'config',
        ids: ['subscription:manage'],
        permissions: JSON.parse(
          '{"subscription:manage":{"kind":"class","rootGrantOnly":"true"}}',
        ) as Record<string, { kind: 'class' }>,
        labels: {},
      });
    expect(compose).toThrow(RbacCatalogError);
    expect(compose).toThrow(/subscription:manage.*rootGrantOnly/);
  });
});

describe('giving a role that carries a root-only permission', () => {
  const ROOT_ADMIN = role({ id: 'r-root', clientId: 'R', name: 'ADMIN' });
  const governance = { ...DEMO_CATALOG.governance, rootGrantOnlyPermissions: [ROOT_ONLY] };
  /** A group admin: holds what the root row gives, less the root-only id. */
  const groupAdmin = { permissions: new Set(['titles:write']), reaches: true, isOwner: false };

  it('a group admin may give the root ADMIN row at its group', () => {
    // The grant at the group can never confer the root-only id, so the
    // granter need not hold it.
    const verdict = judgePlacedGrant({ scope: 'org:G', catalog: governance, granter: groupAdmin, belowRoot: true }, ROOT_ADMIN);
    expect(verdict).toBeNull();
  });

  it('at the root itself the granter must still hold it', () => {
    const verdict = judgePlacedGrant({ scope: 'org:R', catalog: governance, granter: groupAdmin }, ROOT_ADMIN);
    expect(verdict?.reason).toMatch(/ESCALATION.*loans:waive/);
  });

  it('grantChainRole knows the group is below the root from the parent walk', async () => {
    const chain = createFakeChainDb([ROOT_ADMIN]);
    const deps = { chainDb: () => Promise.resolve(chain.db), scopeParent };
    const grant = { userId: 'u2', roleName: 'ADMIN', granter: groupAdmin, catalog: governance };
    await expect(grantChainRole(deps, { ...grant, scope: 'org:G' })).resolves.toMatchObject({ ok: true });
    await expect(grantChainRole(deps, { ...grant, scope: 'org:R' })).resolves.toMatchObject({ ok: false });
  });

  it('composition hands the governance catalogue the marked ids', () => {
    const composed = composePermissions({
      source: 'demo',
      ids: ['a:read', 'subscription:manage'],
      permissions: { 'a:read': { kind: 'class' }, 'subscription:manage': { kind: 'class', rootGrantOnly: true } },
      labels: {},
    }).withRoles({ roles: [], ownerRoles: [], leafOnlyRoles: [], platformOnlyRoles: [] });
    expect(composed.governance.rootGrantOnlyPermissions).toEqual(['subscription:manage']);
  });
});

describe('previewing a role', () => {
  const CATALOG = ['orders:read', ROOT_ONLY];
  function preview(tenantId: string, warmed: string[] = []) {
    const { db, state } = createFakeRbacDb();
    state.roles.push({
      id: 'r-own', clientId: tenantId, name: 'OWNER', permissions: '*', description: null, kind: 'template',
      level: 'one_store', archivedAt: null, createdAt: new Date(0),
    } as (typeof state.roles)[number]);
    const resolve = createImpersonationCeiling({
      db: (() => Promise.resolve(db)) as unknown as RbacDbProvider,
      catalogPermissions: () => CATALOG,
      actorPermissions: () => Promise.resolve(new Set(CATALOG)),
      isUnboundedScope: (scope) => scope === 'GLOBAL' || scope.startsWith('org:'),
      rootGrantOnly: (permission) => permission === ROOT_ONLY,
      scopeIsRoot,
      warmScope: (scope) => {
        warmed.push(scope);
        return Promise.resolve();
      },
    });
    return resolve({ kind: 'preview', tenantId, realUserId: 'actor', previewRoleName: 'OWNER' }, tenantId);
  }

  it("leaves the root-only id out of a store role's preview below the root", async () => {
    expect([...((await preview('S1')) ?? [])]).toEqual(['orders:read']);
  });

  it('reads the store\'s place in the tree before judging it', async () => {
    const warmed: string[] = [];
    await preview('S1', warmed);
    expect(warmed).toContain('S1');
  });

  it('keeps it for a standalone store, where the store is the root', async () => {
    expect([...((await preview('S9')) ?? [])].sort()).toEqual([ROOT_ONLY, 'orders:read'].sort());
  });
});

describe('the server engine and the parent walk', () => {
  it('passes the host\'s root predicate to the engine', async () => {
    const assignments: RoleAssignment[] = [{ role: 'ADMIN', scope: 'org:R', permissions: [ROOT_ONLY] }];
    const engine = createDbEngine<DemoPermission>({
      catalog: { permissions: MARKED, roleTemplates: DEMO_CATALOG.roleTemplates },
      grants: { get: () => Promise.resolve({ assignments, memberships: [] }) },
      scopeParent: (scope: string) => PARENTS[scope] ?? null,
      scopeIsRoot,
    } as never);
    await expect(engine.can('u1', ROOT_ONLY, null, { scope: 'S1' })).resolves.toBe(true);
  });

  it('counts GLOBAL, and every scope of a host with no parent walk, as the root', () => {
    expect(belowRootOf('GLOBAL', () => 'org:R')).toBe(false);
    expect(belowRootOf('S1')).toBe(false);
    expect(belowRootOf('S1', (scope) => PARENTS[scope] ?? null)).toBe(true);
    expect(belowRootOf('org:R', (scope) => PARENTS[scope] ?? null)).toBe(false);
  });
});
