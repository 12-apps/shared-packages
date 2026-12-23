/**
 * The role writes under role levels (FUT-8301): who writes a role of which
 * level (R-P3, R-P9), names (R-P4), level changes against holders (E-P1),
 * archiving a held role (C-P5), and the re-resolution of `org:` grants after
 * each write (R2-2).
 */
import { describe, expect, it } from 'vitest';

import { RbacApiError } from '../context';
import type { RbacLevelInviteHolder } from '../levels';
import { PT_BR_RBAC_LEVEL_MESSAGES, PT_BR_RBAC_MESSAGES } from '../pt-BR';
import type { RoleRecord, RoleWriteInput } from '../roles-store';
import { withRoleLevels, type RoleWrites } from '../roles-store-levels';

import { createFakeChainDb, type FakeChainRole } from './fake-chain-db';

/** S1, S2 under group G, under root R; S9 alone. */
const PARENTS: Record<string, string> = { S1: 'org:G', S2: 'org:G', 'org:G': 'org:R' };
const scopeParent = (scope: string): string | null => PARENTS[scope] ?? null;

function role(over: Partial<FakeChainRole> & Pick<FakeChainRole, 'id' | 'clientId' | 'name'>): FakeChainRole {
  return { permissions: '["orders:read"]', level: 'every_store', archivedAt: null, ...over };
}

const NAMES: Record<string, string> = { u1: 'Ana', u2: 'Bruno' };

function setup(roles: FakeChainRole[], invites: RbacLevelInviteHolder[] = [], archiveFails = false) {
  const chain = createFakeChainDb(roles);
  const record = (row: FakeChainRole): RoleRecord => ({
    id: row.id,
    name: row.name,
    description: null,
    permissions: [],
  });
  // The inner writes play the package's role store over the same rows.
  const inner: RoleWrites = {
    create: (tenantId: string, input: RoleWriteInput) => {
      const row = role({ id: `new-${chain.roles.length + 1}`, clientId: tenantId.replace(/^org:/, ''), name: input.name });
      chain.roles.push(row);
      return Promise.resolve(record(row));
    },
    update: (id: string, _tenantId: string, input: RoleWriteInput) => {
      const index = chain.roles.findIndex((r) => r.id === id);
      chain.roles[index] = { ...chain.roles[index]!, name: input.name };
      return Promise.resolve(record(chain.roles[index]!));
    },
    remove: (id: string) => {
      if (archiveFails) return Promise.reject(new Error('still lost'));
      const index = chain.roles.findIndex((r) => r.id === id);
      chain.roles[index] = { ...chain.roles[index]!, archivedAt: new Date(0) };
      return Promise.resolve(true);
    },
  };
  const levelWrites = withRoleLevels(
    {
      messages: PT_BR_RBAC_MESSAGES,
      levels: {
        db: () => Promise.resolve(chain.db),
        messages: PT_BR_RBAC_LEVEL_MESSAGES,
        pendingInvites: () => Promise.resolve(invites),
      },
      scopeParent,
      warmScope: () => Promise.resolve(),
      directory: {
        getUsers: (ids) =>
          Promise.resolve(ids.map((id) => ({ id, email: `${id}@x.test`, name: NAMES[id] ?? null, image: null }))),
      },
    },
    inner,
  );
  return { chain, writes: levelWrites, inner };
}

const input = (name: string, level?: string): RoleWriteInput => ({
  name,
  description: null,
  permissions: ['orders:read'],
  ...(level === undefined ? {} : { level }),
});

async function refusal(promise: Promise<unknown>): Promise<{ status: number; message: string }> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof RbacApiError) return { status: error.status, message: error.message };
    throw error;
  }
  throw new Error('expected a refusal');
}

describe('who writes a role of which level (R-P3, R-P9)', () => {
  it('the root creates a role of every store by default, and stores the level', async () => {
    const { chain, writes } = setup([]);
    const created = await writes.create('org:R', input('Caixa'));
    expect(chain.roles.find((r) => r.id === created.id)?.level).toBe('every_store');
    const managed = await writes.create('org:R', input('Gerente', 'management'));
    expect(chain.roles.find((r) => r.id === managed.id)?.level).toBe('management');
  });

  it("a store in a network creates its own one-store role by default", async () => {
    const { chain, writes } = setup([]);
    const created = await writes.create('S1', input('Entregador'));
    expect(chain.roles.find((r) => r.id === created.id)?.level).toBe('one_store');
  });

  it('a store or a group asking for a network level is refused', async () => {
    const { writes } = setup([]);
    expect(await refusal(writes.create('S1', input('Caixa', 'every_store')))).toEqual({
      status: 403,
      message: PT_BR_RBAC_LEVEL_MESSAGES.rootOnly,
    });
    expect((await refusal(writes.create('org:G', input('Chefe', 'management')))).status).toBe(403);
    expect((await refusal(writes.create('org:G', input('Chefe', 'one_store')))).status).toBe(400);
  });

  it('an unknown level is the 400', async () => {
    const { writes } = setup([]);
    expect(await refusal(writes.create('org:R', input('Caixa', 'galaxy')))).toEqual({
      status: 400,
      message: PT_BR_RBAC_LEVEL_MESSAGES.invalidLevel,
    });
  });

  it("a store's change or archive of a network role is refused (R-P9)", async () => {
    const { chain, writes } = setup([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })]);
    const expected = { status: 403, message: 'Este papel é da rede. Só a rede muda.' };
    expect(await refusal(writes.update('r-root', 'S1', input('Caixa 2')))).toEqual(expected);
    expect(await refusal(writes.remove('r-root', 'S1'))).toEqual(expected);
    expect(chain.roles[0]?.name).toBe('Caixa');
  });

  it("another store's role is not the writer's: the 404", async () => {
    const { writes } = setup([role({ id: 'r-s2', clientId: 'S2', name: 'X', level: 'one_store' })]);
    expect(await writes.update('r-s2', 'S1', input('Y'))).toBeNull();
    expect(await writes.remove('r-s2', 'S1')).toBe(false);
  });

  it("an older store role stored with the default level becomes one-store on its next write", async () => {
    const { chain, writes } = setup([role({ id: 'r-s1', clientId: 'S1', name: 'Antigo' })]);
    await writes.update('r-s1', 'S1', input('Antigo'));
    expect(chain.roles[0]?.level).toBe('one_store');
  });
});

describe('names (R-P4)', () => {
  it("a root role of every store may not take a store's own name, either way round", async () => {
    const s1 = setup([role({ id: 'r-s1', clientId: 'S1', name: 'Caixa', level: 'one_store' })]);
    expect((await refusal(s1.writes.create('org:R', input('caixa')))).status).toBe(409);
    const root = setup([role({ id: 'r-root', clientId: 'R', name: 'Caixa' })]);
    expect(await refusal(root.writes.create('S1', input('CAIXA')))).toEqual({
      status: 409,
      message: PT_BR_RBAC_MESSAGES.duplicateRoleName,
    });
  });

  it('a management role collides with no store role, and two stores share a name', async () => {
    const { writes } = setup([
      role({ id: 'r-root', clientId: 'R', name: 'Gerente', level: 'management' }),
      role({ id: 'r-s2', clientId: 'S2', name: 'Entregador', level: 'one_store' }),
    ]);
    await expect(writes.create('S1', input('Gerente'))).resolves.toMatchObject({ name: 'Gerente' });
    await expect(writes.create('S1', input('Entregador'))).resolves.toMatchObject({ name: 'Entregador' });
    expect((await refusal(writes.create('org:R', input('gerente', 'management')))).status).toBe(409);
  });

  it('a store outside the network does not block a root name', async () => {
    const { writes } = setup([role({ id: 'r-s9', clientId: 'S9', name: 'Caixa' })]);
    await expect(writes.create('org:R', input('Caixa'))).resolves.toMatchObject({ name: 'Caixa' });
  });
});

describe('level changes against holders (E-P1)', () => {
  it('names the holders a change would leave outside, invites by e-mail', async () => {
    const { chain, writes } = setup(
      [role({ id: 'r-root', clientId: 'R', name: 'Caixa' })],
      [{ email: 'novo@x.test', scope: 'S2', roleNames: ['Caixa'] }],
    );
    chain.memberships.push({ userId: 'u1', clientId: 'S1', active: true, roleId: 'r-root' });
    expect(await refusal(writes.update('r-root', 'org:R', input('Caixa', 'management')))).toEqual({
      status: 409,
      message: 'Ana, novo@x.test usam este papel fora daí. Troque o papel antes.',
    });
    expect(chain.roles[0]?.level).toBe('every_store');
  });

  it('one holder reads in the singular; holders that still fit do not block', async () => {
    const { chain, writes } = setup([role({ id: 'r-root', clientId: 'R', name: 'Gerente' })]);
    chain.assignments.push({ userId: 'u2', roleName: 'Gerente', scope: 'org:G', roleClientId: 'R' });
    await writes.update('r-root', 'org:R', input('Gerente', 'management'));
    expect(chain.roles[0]?.level).toBe('management');
    chain.memberships.push({ userId: 'u1', clientId: 'S1', active: true, roleId: 'r-root' });
    chain.roles[0] = { ...chain.roles[0]!, level: 'every_store' };
    expect((await refusal(writes.update('r-root', 'org:R', input('Gerente', 'management')))).message).toBe(
      'Ana usa este papel fora daí. Troque o papel antes.',
    );
  });
});

describe('archiving a held role (C-P5)', () => {
  it('is refused while anybody holds it, a pending invite included', async () => {
    const { chain, writes } = setup(
      [role({ id: 'r-root', clientId: 'R', name: 'Caixa' })],
      [{ email: 'novo@x.test', scope: 'org:G', roleNames: ['Caixa'] }],
    );
    expect(await refusal(writes.remove('r-root', 'org:R'))).toEqual({
      status: 409,
      message: 'novo@x.test usa este papel. Troque o papel antes.',
    });
    expect(chain.roles[0]?.archivedAt).toBeNull();
  });

  it("an invite whose role resolves to a store's own role does not hold the root's", async () => {
    const { chain, writes } = setup(
      [
        role({ id: 'r-root', clientId: 'R', name: 'Caixa', level: 'management' }),
        role({ id: 'r-s1', clientId: 'S1', name: 'Caixa', level: 'one_store' }),
      ],
      [{ email: 'novo@x.test', scope: 'S1', roleNames: ['Caixa'] }],
    );
    await expect(writes.remove('r-root', 'org:R')).resolves.toBe(true);
    expect(chain.roles[0]?.archivedAt).not.toBeNull();
  });

  it('a disabled membership does not hold it', async () => {
    const { chain, writes } = setup([role({ id: 'r-s1', clientId: 'S1', name: 'X', level: 'one_store' })]);
    chain.memberships.push({ userId: 'u1', clientId: 'S1', active: false, roleId: 'r-s1' });
    await expect(writes.remove('r-s1', 'S1')).resolves.toBe(true);
  });
});

describe('re-resolution after a write (R2-2)', () => {
  it("a legacy group grant lands on the root role created with its name", async () => {
    const { chain, writes } = setup([]);
    chain.assignments.push({ userId: 'u1', roleName: 'Gerente', scope: 'org:G', roleClientId: null });
    const created = await writes.create('org:R', input('Gerente', 'management'));
    expect(created.name).toBe('Gerente');
    expect(chain.assignments[0]?.roleClientId).toBe('R');
  });

  it('a rename re-resolves the grants of both names', async () => {
    const { chain, writes } = setup([
      role({ id: 'r-root', clientId: 'R', name: 'Gerente', level: 'management' }),
    ]);
    chain.assignments.push({ userId: 'u1', roleName: 'Chefe', scope: 'org:G', roleClientId: null });
    await writes.update('r-root', 'org:R', input('Chefe'));
    expect(chain.assignments[0]?.roleClientId).toBe('R');
  });
});

describe('the port unbound', () => {
  it('returns the writes untouched', () => {
    const inner: RoleWrites = {
      create: () => Promise.reject(new Error('unused')),
      update: () => Promise.resolve(null),
      remove: () => Promise.resolve(false),
    };
    expect(withRoleLevels({ messages: PT_BR_RBAC_MESSAGES }, inner)).toBe(inner);
  });
});

describe('a create whose level cannot be stored (R1-code-2)', () => {
  it('archives the created role again and fails the create', async () => {
    const { chain, writes } = setup([]);
    chain.db.role.updateMany = () => Promise.reject(new Error('connection lost'));
    await expect(writes.create('org:R', input('Gerente regional', 'management'))).rejects.toThrow('connection lost');
    expect(chain.roles.filter((r) => r.name === 'Gerente regional' && r.archivedAt === null)).toEqual([]);
  });

  it('reports both errors when the undo fails too', async () => {
    const { chain, writes } = setup([], [], true);
    chain.db.role.updateMany = () => Promise.reject(new Error('connection lost'));
    const error: unknown = await writes.create('org:R', input('Gerente regional', 'management')).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AggregateError);
    expect((error as AggregateError).errors.map((e: Error) => e.message)).toEqual(['connection lost', 'still lost']);
  });
});
