/**
 * FUT-8301 integration contract, CHAIN side (R1 code review, carried to
 * FUT-8306): the org: grant writer sets role_client_id by the R2-2 rule (own
 * place first, then the root; archived never resolves nor shadows), and a role
 * created, archived or deleted at the place or the root re-resolves it. The
 * verdict is read back through the engine, so the stored owner and the access
 * it gives are pinned together. Imports `../../role-chain` (FUT-8301): red on
 * main by a missing module.
 */
import { describe, expect, it } from 'vitest';

import { createRbac } from '../../../core/engine';
import { DEMO_CATALOG, type DemoPermission } from '../../../__tests__/demo-catalog';
import type { GovernanceCatalog } from '../../../governance';
import { loadSubjectGrants } from '../../engine';
import { PT_BR_RBAC_MESSAGES } from '../../pt-BR';
import { grantChainRole, reresolveChainGrants, type ChainDeps } from '../../role-chain';
import { createFakeRbacDb, seedRole } from '../fake-db';

import { scopeParent, stateChainDb } from './state-chain-db';

const CATALOG = (DEMO_CATALOG as unknown as { governance: GovernanceCatalog }).governance;
const ADMIN = { permissions: ['*', 'titles:write', 'titles:read:all', 'loans:void'], reaches: true, isOwner: true };

function world() {
  const fake = createFakeRbacDb();
  const chain = stateChainDb(fake.state);
  const deps: ChainDeps = { chainDb: () => Promise.resolve(chain.db), scopeParent, warmScope: () => Promise.resolve() };
  const config = {
    db: () => Promise.resolve(fake.db),
    scopeParent,
    warmScope: () => Promise.resolve(),
    levels: { db: () => Promise.resolve(chain.db), messages: PT_BR_RBAC_MESSAGES },
  };
  const rbac = createRbac<DemoPermission>({
    permissions: DEMO_CATALOG.permissions,
    roles: DEMO_CATALOG.roleTemplates,
    resolver: async (actorId) => [...(await loadSubjectGrants(config as never, actorId)).assignments],
    globalScope: 'GLOBAL',
    scopeParent,
  });
  const role = (clientId: string, name: string, permissions: string[], level = 'every_store'): string => {
    const id = seedRole(fake.state, { clientId, name, permissions });
    chain.levels.set(id, level as never);
    return id;
  };
  const archive = (id: string): void => {
    const row = fake.state.roles.find((r) => r.id === id);
    if (row) row.archivedAt = new Date(0);
  };
  const remove = (id: string): void => {
    fake.state.roles = fake.state.roles.filter((r) => r.id !== id);
  };
  const grant = (userId: string, roleName: string, scope: string, granter = ADMIN) =>
    grantChainRole(deps, { userId, roleName, scope, granter, catalog: CATALOG });
  const owner = (userId: string, roleName: string, scope: string) => chain.ownerOf({ userId, roleName, scope });
  const can = (userId: string, scope: string, permission: DemoPermission) =>
    rbac.can(userId, permission, null, { scope });
  return { deps, role, archive, remove, grant, owner, can };
}

describe('the writer sets role_client_id by own-first-then-root', () => {
  it("a group grant names the group's own role over the root's of the same name, and grants ITS permissions", async () => {
    const w = world();
    w.role('R', 'Sommelier', ['titles:read:all']);
    w.role('G', 'Sommelier', ['titles:write']);
    await expect(w.grant('ana', 'Sommelier', 'org:G')).resolves.toEqual({ ok: true, roleClientId: 'G' });
    await expect(w.can('ana', 'S1', 'titles:write')).resolves.toBe(true);
    await expect(w.can('ana', 'S1', 'titles:read:all')).resolves.toBe(false);
  });

  it("with no own role it names the root's", async () => {
    const w = world();
    w.role('R', 'Sommelier', ['titles:read:all']);
    await expect(w.grant('ana', 'Sommelier', 'org:G')).resolves.toEqual({ ok: true, roleClientId: 'R' });
    await expect(w.can('ana', 'S2', 'titles:read:all')).resolves.toBe(true);
  });

  it("an archived own role never shadows the root's", async () => {
    const w = world();
    w.role('R', 'Sommelier', ['titles:read:all']);
    w.archive(w.role('G', 'Sommelier', ['titles:write']));
    await expect(w.grant('ana', 'Sommelier', 'org:G')).resolves.toEqual({ ok: true, roleClientId: 'R' });
    await expect(w.can('ana', 'S1', 'titles:write')).resolves.toBe(false);
  });

  it('a name only another network holds, or only a store holds, is UNKNOWN_ROLE (no cross-network resolve)', async () => {
    const w = world();
    w.role('Q', 'Sommelier', ['titles:write']);
    w.role('S1', 'Caixa da casa', ['titles:write'], 'one_store');
    await expect(w.grant('ana', 'Sommelier', 'org:G')).resolves.toMatchObject({ ok: false, reason: expect.stringContaining('UNKNOWN_ROLE') });
    await expect(w.grant('ana', 'Caixa da casa', 'org:G')).resolves.toMatchObject({ ok: false, reason: expect.stringContaining('UNKNOWN_ROLE') });
    await expect(w.can('ana', 'S1', 'titles:write')).resolves.toBe(false);
  });

  it('a name matches exactly (another case is another role)', async () => {
    const w = world();
    w.role('R', 'Sommelier', ['titles:write']);
    await expect(w.grant('ana', 'sommelier', 'org:G')).resolves.toMatchObject({ ok: false });
  });

  it('a store scope is refused here (NOT_CHAIN_SCOPE): store grants are memberships', async () => {
    const w = world();
    w.role('R', 'Sommelier', ['titles:write']);
    await expect(w.grant('ana', 'Sommelier', 'S1')).resolves.toMatchObject({ ok: false, reason: expect.stringContaining('NOT_CHAIN_SCOPE') });
  });

  it("a granter below the role's permissions is refused (no escalation)", async () => {
    const w = world();
    w.role('R', 'Sommelier', ['titles:write', 'loans:void']);
    const weak = { permissions: ['titles:write'], reaches: true, isOwner: false };
    await expect(w.grant('ana', 'Sommelier', 'org:G', weak)).resolves.toMatchObject({ ok: false });
    await expect(w.can('ana', 'S1', 'loans:void')).resolves.toBe(false);
  });
});

describe('re-resolution when the named role changes', () => {
  it('a role created at the place moves the grant to it', async () => {
    const w = world();
    w.role('R', 'Sommelier', ['titles:read:all']);
    await w.grant('ana', 'Sommelier', 'org:G');
    w.role('G', 'Sommelier', ['titles:write']);
    await expect(reresolveChainGrants(w.deps, ['Sommelier'])).resolves.toBe(1);
    expect(w.owner('ana', 'Sommelier', 'org:G')).toBe('G');
    await expect(w.can('ana', 'S1', 'titles:write')).resolves.toBe(true);
    await expect(w.can('ana', 'S1', 'titles:read:all')).resolves.toBe(false);
  });

  it("the place's role archived sends the grant back to the root's", async () => {
    const w = world();
    w.role('R', 'Sommelier', ['titles:read:all']);
    const own = w.role('G', 'Sommelier', ['titles:write']);
    await w.grant('ana', 'Sommelier', 'org:G');
    w.archive(own);
    await reresolveChainGrants(w.deps, ['Sommelier']);
    expect(w.owner('ana', 'Sommelier', 'org:G')).toBe('R');
    await expect(w.can('ana', 'S1', 'titles:write')).resolves.toBe(false);
    await expect(w.can('ana', 'S1', 'titles:read:all')).resolves.toBe(true);
  });

  it('the place role deleted does the same', async () => {
    const w = world();
    w.role('R', 'Sommelier', ['titles:read:all']);
    const own = w.role('G', 'Sommelier', ['titles:write']);
    await w.grant('ana', 'Sommelier', 'org:G');
    w.remove(own);
    await reresolveChainGrants(w.deps, ['Sommelier']);
    expect(w.owner('ana', 'Sommelier', 'org:G')).toBe('R');
  });

  it('the root role archived or deleted leaves the grant on it, and it grants nothing (deny, not the template)', async () => {
    const w = world();
    const root = w.role('R', 'SELECTOR', ['titles:read:all']);
    await w.grant('ana', 'SELECTOR', 'org:G');
    await w.grant('bia', 'SELECTOR', 'org:R');
    w.archive(root);
    await expect(reresolveChainGrants(w.deps, ['SELECTOR'])).resolves.toBe(0);
    for (const who of ['ana', 'bia']) {
      await expect(w.can(who, 'S1', 'titles:read:all')).resolves.toBe(false);
      await expect(w.can(who, 'S1', 'acquisitions:write')).resolves.toBe(false);
    }
  });

  it('a root role re-created after a delete is picked up again', async () => {
    const w = world();
    const root = w.role('R', 'Sommelier', ['titles:read:all']);
    await w.grant('ana', 'Sommelier', 'org:G');
    w.remove(root);
    await expect(w.can('ana', 'S1', 'titles:read:all')).resolves.toBe(false);
    w.role('R', 'Sommelier', ['titles:read:all']);
    await reresolveChainGrants(w.deps, ['Sommelier']);
    await expect(w.can('ana', 'S1', 'titles:read:all')).resolves.toBe(true);
  });

  it('re-resolution never moves a grant into another network', async () => {
    const w = world();
    const root = w.role('R', 'Sommelier', ['titles:read:all']);
    await w.grant('ana', 'Sommelier', 'org:G');
    w.archive(root);
    w.role('Q', 'Sommelier', ['titles:write']);
    await reresolveChainGrants(w.deps, ['Sommelier']);
    expect(w.owner('ana', 'Sommelier', 'org:G')).toBe('R');
    await expect(w.can('ana', 'S1', 'titles:write')).resolves.toBe(false);
  });
});
