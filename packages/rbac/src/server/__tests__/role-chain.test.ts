/**
 * The chain resolution of stored roles (FUT-8301, R2-2): ONE rule for every
 * place a role is resolved by name — the LIVE role owned by the place, else
 * the LIVE role owned by the place's root; an archived role never resolves and
 * never shadows. The grant writer sets `roleClientId` by it, and a role created,
 * archived or deleted re-resolves the grants that name it.
 */
import { describe, expect, it } from 'vitest';

import type { GovernanceCatalog } from '../../governance';
import {
  chainPlace,
  chainRootOf,
  grantChainRole,
  reresolveChainGrants,
  resolveChainRole,
  type ChainDeps,
} from '../role-chain';

import { createFakeChainDb, type FakeChainRole } from './fake-chain-db';

/** S1, S2 under group G, under root R; S9 alone. */
const PARENTS: Record<string, string> = { S1: 'org:G', S2: 'org:G', 'org:G': 'org:R' };
const scopeParent = (scope: string): string | null => PARENTS[scope] ?? null;

function role(over: Partial<FakeChainRole> & Pick<FakeChainRole, 'id' | 'clientId' | 'name'>): FakeChainRole {
  return { permissions: '["orders:read"]', level: 'every_store', archivedAt: null, ...over };
}

function setup(roles: FakeChainRole[]): { deps: ChainDeps; fake: ReturnType<typeof createFakeChainDb> } {
  const fake = createFakeChainDb(roles);
  const warmed: string[] = [];
  const deps: ChainDeps = {
    chainDb: () => Promise.resolve(fake.db),
    scopeParent,
    warmScope: (scope) => {
      warmed.push(scope);
      return Promise.resolve();
    },
  };
  return { deps, fake };
}

const CATALOG: GovernanceCatalog = {
  permissions: {
    list: ['orders:read', 'orders:write', 'roles:manage'],
    has: (p: string): p is string => ['orders:read', 'orders:write', 'roles:manage'].includes(p),
    kind: () => 'class',
  },
  roles: [],
  ownerRoles: ['OWNER'],
  leafOnlyRoles: [],
  sodPairs: [],
};

const GRANTER = { permissions: ['orders:read', 'roles:manage'], reaches: true, isOwner: false };

describe('chainPlace / chainRootOf', () => {
  it('reads the place id of a scope: org:X is X, a store is itself, GLOBAL is none', () => {
    expect(chainPlace('org:G')).toBe('G');
    expect(chainPlace('S1')).toBe('S1');
    expect(chainPlace('GLOBAL')).toBeNull();
  });

  it('walks to the top of the chain, warming each scope first', async () => {
    const { deps } = setup([]);
    expect(await chainRootOf('S1', deps)).toBe('org:R');
    expect(await chainRootOf('org:R', deps)).toBe('org:R');
    expect(await chainRootOf('S9', deps)).toBe('S9');
  });
});

describe('resolveChainRole — the one R2-2 rule', () => {
  it("takes the place's own live role before the root's", async () => {
    const { deps } = setup([
      role({ id: 'r-root', clientId: 'R', name: 'Caixa' }),
      role({ id: 'r-g', clientId: 'G', name: 'Caixa', level: 'one_store' }),
    ]);
    expect((await resolveChainRole(deps, 'Caixa', 'org:G'))?.id).toBe('r-g');
  });

  it("falls through to the root's live role", async () => {
    const { deps } = setup([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })]);
    expect((await resolveChainRole(deps, 'Caixa', 'org:G'))?.id).toBe('r-root');
  });

  it("an archived role of the place never shadows the root's live one", async () => {
    const { deps } = setup([
      role({ id: 'r-root', clientId: 'R', name: 'Caixa' }),
      role({ id: 'r-g', clientId: 'G', name: 'Caixa', archivedAt: new Date(0) }),
    ]);
    expect((await resolveChainRole(deps, 'Caixa', 'org:G'))?.id).toBe('r-root');
  });

  it('an archived root role resolves to nothing', async () => {
    const { deps } = setup([role({ id: 'r-root', clientId: 'R', name: 'Caixa', archivedAt: new Date(0) })]);
    expect(await resolveChainRole(deps, 'Caixa', 'org:G')).toBeNull();
  });

  it('never reads a sibling or a template row', async () => {
    const { deps } = setup([
      role({ id: 'r-s2', clientId: 'S2', name: 'Caixa' }),
      role({ id: 'tpl', clientId: null, name: 'Caixa' }),
    ]);
    expect(await resolveChainRole(deps, 'Caixa', 'S1')).toBeNull();
  });

  it('a cold parent edge only reads the place itself (deny-safe)', async () => {
    const fake = createFakeChainDb([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })]);
    const cold: ChainDeps = { chainDb: () => Promise.resolve(fake.db), scopeParent: () => null };
    expect(await resolveChainRole(cold, 'Caixa', 'org:G')).toBeNull();
  });

  it('GLOBAL resolves nothing', async () => {
    const { deps } = setup([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })]);
    expect(await resolveChainRole(deps, 'Caixa', 'GLOBAL')).toBeNull();
  });
});

describe('grantChainRole', () => {
  it('writes the org: grant with the resolved roleClientId', async () => {
    const { deps, fake } = setup([role({ id: 'r-root', clientId: 'R', name: 'Gerente', level: 'management' })]);
    const verdict = await grantChainRole(deps, {
      userId: 'u1',
      roleName: 'Gerente',
      scope: 'org:G',
      granter: GRANTER,
      catalog: CATALOG,
    });
    expect(verdict).toEqual({ ok: true, roleClientId: 'R' });
    expect(fake.assignments).toEqual([{ userId: 'u1', roleName: 'Gerente', scope: 'org:G', roleClientId: 'R' }]);
  });

  it('refuses a granter who does not reach the place (PLACE_CEILING)', async () => {
    const { deps, fake } = setup([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })]);
    const verdict = await grantChainRole(deps, {
      userId: 'u1',
      roleName: 'Caixa',
      scope: 'org:G',
      granter: { ...GRANTER, reaches: false },
      catalog: CATALOG,
    });
    expect(verdict.ok).toBe(false);
    expect(!verdict.ok && verdict.reason).toMatch(/^PLACE_CEILING/);
    expect(fake.assignments).toEqual([]);
  });

  it('refuses an owner role from a non-owner (OWNER_PROTECTED)', async () => {
    const { deps } = setup([role({ id: 'r-own', clientId: 'R', name: 'OWNER', permissions: '*' })]);
    const verdict = await grantChainRole(deps, {
      userId: 'u1',
      roleName: 'OWNER',
      scope: 'org:G',
      granter: GRANTER,
      catalog: CATALOG,
    });
    expect(!verdict.ok && verdict.reason).toMatch(/^OWNER_PROTECTED/);
  });

  it("refuses a group's one_store role at the group (SCOPE_CEILING)", async () => {
    const { deps } = setup([role({ id: 'r-g', clientId: 'G', name: 'Entregador', level: 'one_store' })]);
    const verdict = await grantChainRole(deps, {
      userId: 'u1',
      roleName: 'Entregador',
      scope: 'org:G',
      granter: GRANTER,
      catalog: CATALOG,
    });
    expect(!verdict.ok && verdict.reason).toMatch(/^SCOPE_CEILING/);
  });

  it('refuses a role above the granter (ESCALATION)', async () => {
    const { deps } = setup([role({ id: 'r-root', clientId: 'R', name: 'Chefe', permissions: '["orders:write"]' })]);
    const verdict = await grantChainRole(deps, {
      userId: 'u1',
      roleName: 'Chefe',
      scope: 'org:G',
      granter: GRANTER,
      catalog: CATALOG,
    });
    expect(!verdict.ok && verdict.reason).toMatch(/^ESCALATION/);
  });

  it('refuses a role that resolves to nothing, and a store scope', async () => {
    const { deps } = setup([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })]);
    const missing = await grantChainRole(deps, {
      userId: 'u1',
      roleName: 'Nada',
      scope: 'org:G',
      granter: GRANTER,
      catalog: CATALOG,
    });
    expect(!missing.ok && missing.reason).toMatch(/^UNKNOWN_ROLE/);
    const store = await grantChainRole(deps, {
      userId: 'u1',
      roleName: 'Caixa',
      scope: 'S1',
      granter: GRANTER,
      catalog: CATALOG,
    });
    expect(!store.ok && store.reason).toMatch(/^NOT_CHAIN_SCOPE/);
  });

  it('refuses a stored level it does not know', async () => {
    const { deps } = setup([role({ id: 'r-root', clientId: 'R', name: 'Caixa', level: 'galaxy' })]);
    const verdict = await grantChainRole(deps, {
      userId: 'u1',
      roleName: 'Caixa',
      scope: 'org:G',
      granter: GRANTER,
      catalog: CATALOG,
    });
    expect(!verdict.ok && verdict.reason).toMatch(/^SCOPE_CEILING/);
  });
});

describe('reresolveChainGrants', () => {
  it('moves a grant to a role created at its place, and back when it is archived', async () => {
    const { deps, fake } = setup([role({ id: 'r-root', clientId: 'R', name: 'Gerente', level: 'management' })]);
    fake.assignments.push({ userId: 'u1', roleName: 'Gerente', scope: 'org:G', roleClientId: 'R' });

    fake.roles.push(role({ id: 'r-g', clientId: 'G', name: 'Gerente', level: 'management' }));
    expect(await reresolveChainGrants(deps, ['Gerente'])).toBe(1);
    expect(fake.assignments[0]?.roleClientId).toBe('G');

    fake.roles[1] = { ...fake.roles[1]!, archivedAt: new Date(0) };
    expect(await reresolveChainGrants(deps, ['Gerente'])).toBe(1);
    expect(fake.assignments[0]?.roleClientId).toBe('R');
  });

  it('keeps the stored owner when nothing resolves, so a gone role grants nothing', async () => {
    const { deps, fake } = setup([role({ id: 'r-root', clientId: 'R', name: 'Gerente', archivedAt: new Date(0) })]);
    fake.assignments.push({ userId: 'u1', roleName: 'Gerente', scope: 'org:G', roleClientId: 'R' });
    fake.assignments.push({ userId: 'u2', roleName: 'Gerente', scope: 'org:G', roleClientId: null });
    expect(await reresolveChainGrants(deps, ['Gerente'])).toBe(0);
    expect(fake.assignments.map((a) => a.roleClientId)).toEqual(['R', null]);
  });

  it('touches only org: grants of the names given', async () => {
    const { deps, fake } = setup([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })]);
    fake.assignments.push({ userId: 'u1', roleName: 'Caixa', scope: 'S1', roleClientId: null });
    fake.assignments.push({ userId: 'u2', roleName: 'Outro', scope: 'org:G', roleClientId: null });
    expect(await reresolveChainGrants(deps, ['Caixa'])).toBe(0);
    expect(await reresolveChainGrants(deps, [])).toBe(0);
    expect(fake.assignments.map((a) => a.roleClientId)).toEqual([null, null]);
  });
});
