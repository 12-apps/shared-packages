/**
 * The read side of role levels (FUT-8301): with the `levels` port bound, an
 * `org:` grant reads the role its `roleClientId` names and a membership's role
 * grants by where its owner sits. Unbound, nothing changes.
 */
import { describe, expect, it } from 'vitest';

import { createRbac } from '../../core/engine';
import { DEMO_CATALOG, type DemoPermission } from '../../__tests__/demo-catalog';
import { loadSubjectGrants } from '../engine';
import type { RbacChainDb } from '../chain-db';
import { createEffectiveGrantsStore } from '../kept-grants';
import type { RbacLevelsPort } from '../levels';
import { PT_BR_RBAC_LEVEL_MESSAGES } from '../pt-BR';

import { createFakeChainDb, type FakeChainRole } from './fake-chain-db';
import { createFakeEffectiveGrants } from './fake-effective-grants';
import { assignRole, createFakeRbacDb, enrolMember } from './fake-db';

/** S1, S2 under group G, under root R; S9 alone. */
const PARENTS: Record<string, string> = { S1: 'org:G', S2: 'org:G', 'org:G': 'org:R' };
const scopeParent = (scope: string): string | null => PARENTS[scope] ?? null;

function role(over: Partial<FakeChainRole> & Pick<FakeChainRole, 'id' | 'clientId' | 'name'>): FakeChainRole {
  return { permissions: '["titles:write"]', description: null, level: 'every_store', archivedAt: null, ...over };
}

function world(roles: FakeChainRole[], opts: { levels?: boolean; warmScope?: (scope: string) => Promise<void> } = {}) {
  const main = createFakeRbacDb();
  const chain = createFakeChainDb(roles);
  const levels: RbacLevelsPort = { db: () => Promise.resolve(chain.db), messages: PT_BR_RBAC_LEVEL_MESSAGES };
  const config = {
    db: () => Promise.resolve(main.db),
    scopeParent,
    warmScope: opts.warmScope ?? (() => Promise.resolve()),
    ...(opts.levels === false ? {} : { levels }),
  };
  const rbac = createRbac<DemoPermission>({
    permissions: DEMO_CATALOG.permissions,
    roles: DEMO_CATALOG.roleTemplates,
    resolver: async (actorId) => [...(await loadSubjectGrants(config, actorId)).assignments],
    globalScope: 'GLOBAL',
    scopeParent,
  });
  /** An `org:` grant, written to both seams the way one row carries both columns. */
  const grantAt = (userId: string, roleName: string, scope: string, roleClientId: string | null): void => {
    assignRole(main.state, userId, roleName, scope);
    chain.assignments.push({ userId, roleName, scope, roleClientId });
  };
  /** A store membership holding `roleId`. */
  const member = (userId: string, clientId: string, roleId: string, active = true): void => {
    enrolMember(main.state, clientId, userId, 'none', { active });
    chain.memberships.push({ userId, clientId, active, roleId });
  };
  return { rbac, chain, main, config, grantAt, member };
}

describe('org: grants read through roleClientId', () => {
  it("a custom role at a group grants its stored permissions in the group's stores, no wider", async () => {
    const w = world([role({ id: 'r-g', clientId: 'G', name: 'Supervisor', level: 'management' })]);
    w.grantAt('u1', 'Supervisor', 'org:G', 'G');
    await expect(w.rbac.can('u1', 'titles:write', null, { scope: 'S1' })).resolves.toBe(true);
    await expect(w.rbac.can('u1', 'titles:write', null, { scope: 'org:G' })).resolves.toBe(true);
    await expect(w.rbac.can('u1', 'titles:write', null, { scope: 'S9' })).resolves.toBe(false);
    await expect(w.rbac.can('u1', 'titles:write', null, { scope: 'org:R' })).resolves.toBe(false);
  });

  it('a root role named at a group grants there', async () => {
    const w = world([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })]);
    w.grantAt('u1', 'Caixa', 'org:G', 'R');
    await expect(w.rbac.can('u1', 'titles:write', null, { scope: 'S2' })).resolves.toBe(true);
  });

  it('a role gone from its owner grants nothing, with no template fallback', async () => {
    const w = world([role({ id: 'r-g', clientId: 'G', name: 'DIRECTOR', archivedAt: new Date(0) })]);
    w.grantAt('u1', 'DIRECTOR', 'org:G', 'G');
    await expect(w.rbac.can('u1', 'config:write', null, { scope: 'S1' })).resolves.toBe(false);
  });

  it('a legacy grant (no owner stored) reads the template as before', async () => {
    const w = world([]);
    w.grantAt('u1', 'DIRECTOR', 'org:G', null);
    await expect(w.rbac.can('u1', 'config:write', null, { scope: 'S1' })).resolves.toBe(true);
  });

  it('a one_store role at an org: scope grants nothing', async () => {
    const w = world([role({ id: 'r-s1', clientId: 'S1', name: 'Entregador', level: 'one_store' })]);
    w.grantAt('u1', 'Entregador', 'org:G', 'S1');
    await expect(w.rbac.can('u1', 'titles:write', null, { scope: 'S1' })).resolves.toBe(false);
  });
});

describe('membership roles judged by their owner', () => {
  it("a store member holding a root every_store role is not denied", async () => {
    const w = world([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })]);
    w.member('u2', 'S1', 'r-root');
    await expect(w.rbac.can('u2', 'titles:write', null, { scope: 'S1' })).resolves.toBe(true);
    await expect(w.rbac.can('u2', 'titles:write', null, { scope: 'S2' })).resolves.toBe(false);
  });

  it("the store's own role grants at the store", async () => {
    const w = world([role({ id: 'r-s1', clientId: 'S1', name: 'Entregador', level: 'one_store' })]);
    w.member('u2', 'S1', 'r-s1');
    await expect(w.rbac.can('u2', 'titles:write', null, { scope: 'S1' })).resolves.toBe(true);
  });

  it('a management role at a store grants nothing, root-owned or store-owned', async () => {
    const w = world([
      role({ id: 'r-root', clientId: 'R', name: 'Gerente', level: 'management' }),
      role({ id: 'r-s1', clientId: 'S1', name: 'Chefe', level: 'management' }),
    ]);
    w.member('u2', 'S1', 'r-root');
    w.member('u3', 'S1', 'r-s1');
    await expect(w.rbac.can('u2', 'titles:write', null, { scope: 'S1' })).resolves.toBe(false);
    await expect(w.rbac.can('u3', 'titles:write', null, { scope: 'S1' })).resolves.toBe(false);
  });

  it("another store's role, an archived role and a disabled membership grant nothing", async () => {
    const w = world([
      role({ id: 'r-s2', clientId: 'S2', name: 'Entregador', level: 'one_store' }),
      role({ id: 'r-old', clientId: 'S1', name: 'Antigo', archivedAt: new Date(0) }),
      role({ id: 'r-root', clientId: 'R', name: 'Caixa' }),
    ]);
    w.member('u2', 'S1', 'r-s2');
    w.member('u3', 'S1', 'r-old');
    w.member('u4', 'S1', 'r-root', false);
    for (const user of ['u2', 'u3', 'u4']) {
      await expect(w.rbac.can(user, 'titles:write', null, { scope: 'S1' })).resolves.toBe(false);
    }
  });

  it("a store outside the role owner's chain is not reached", async () => {
    const w = world([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })]);
    w.member('u2', 'S9', 'r-root');
    await expect(w.rbac.can('u2', 'titles:write', null, { scope: 'S9' })).resolves.toBe(false);
  });
});

describe('standalone, the port unbound', () => {
  it('reads an org: grant by its template name, as before', async () => {
    const w = world([role({ id: 'r-g', clientId: 'G', name: 'DIRECTOR', archivedAt: new Date(0) })], {
      levels: false,
    });
    w.grantAt('u1', 'DIRECTOR', 'org:G', 'G');
    await expect(w.rbac.can('u1', 'config:write', null, { scope: 'S1' })).resolves.toBe(true);
  });
});

describe('what a grants read costs with the port bound (R1-code-3)', () => {
  /** The chain seam's statements, by `model.method`, as the read issues them. */
  function countChain(db: RbacChainDb): string[] {
    const ops: string[] = [];
    for (const [model, delegate] of Object.entries(db)) {
      for (const [method, fn] of Object.entries(delegate as Record<string, (args: unknown) => unknown>)) {
        (delegate as Record<string, unknown>)[method] = (args: unknown) => {
          ops.push(`${model}.${method}`);
          return fn(args);
        };
      }
    }
    return ops;
  }

  it('reads the links and the assignments once, through the chain seam only, and one role batch', async () => {
    const w = world([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })]);
    w.member('u1', 'S1', 'r-root');
    w.grantAt('u1', 'Caixa', 'org:G', 'R');
    w.grantAt('u1', 'Caixa', 'org:R', 'R');
    const chainOps = countChain(w.chain.db);
    await loadSubjectGrants(w.config, 'u1');
    expect(chainOps.sort()).toEqual(['membershipRole.findMany', 'role.findMany', 'roleAssignment.findMany']);
    // The five-model seam reads the memberships and the resource claims only:
    // no second link or assignment read, and no tenant-role lookup for a row
    // the chain judges.
    expect(w.main.calls.map((call) => call.op).sort()).toEqual(['membership.findMany', 'resourceAssignment.findMany']);
  });

  it("walks the stores' chains at once, not one store after another", async () => {
    const inFlight = { now: 0, max: 0 };
    const warmScope = async (): Promise<void> => {
      inFlight.now += 1;
      inFlight.max = Math.max(inFlight.max, inFlight.now);
      // One turn of the microtask queue: every walk started before it overlaps.
      await Promise.resolve();
      inFlight.now -= 1;
    };
    const w = world([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })], { warmScope });
    w.member('u1', 'S1', 'r-root');
    w.member('u1', 'S2', 'r-root');
    await expect(w.rbac.can('u1', 'titles:write', null, { scope: 'S2' })).resolves.toBe(true);
    expect(inFlight.max).toBeGreaterThanOrEqual(2);
  });
});

describe('FUT-9248 the effective-grants store recomputes through the chain', () => {
  it('keeps the permissions of a role the network owns, as the engine resolves them', async () => {
    const w = world([
      role({ id: 'r-root', clientId: 'R', name: 'Caixa' }),
      role({ id: 'r-g', clientId: 'G', name: 'Supervisor', level: 'management' }),
    ]);
    w.member('u2', 'S1', 'r-root');
    w.grantAt('u2', 'Supervisor', 'org:G', 'G');
    const table = createFakeEffectiveGrants();
    table.mark('u2', 'S1');
    const store = createEffectiveGrantsStore({ ...w.config, table: async () => table.delegate, listen: async () => undefined });

    const direct = await loadSubjectGrants(w.config, 'u2');
    const kept = await store.grantsOf('u2');
    expect(direct.assignments.some((a) => a.permissions !== undefined && a.permissions.length > 0)).toBe(true);
    expect(kept.assignments).toEqual(expect.arrayContaining([...direct.assignments]));
    expect(kept.assignments).toHaveLength(direct.assignments.length);
  });

  it("warms the subject's scopes through the host's warmScope, as the engine does", async () => {
    const warmed: string[] = [];
    const warmScope = async (scope: string): Promise<void> => {
      warmed.push(scope);
    };
    const w = world([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })], { warmScope });
    w.member('u1', 'S1', 'r-root');
    const table = createFakeEffectiveGrants();
    table.mark('u1', 'S1');
    const store = createEffectiveGrantsStore({ ...w.config, table: async () => table.delegate, listen: async () => undefined });

    await store.grantsOf('u1');
    expect(warmed).toContain('S1');
  });
});
