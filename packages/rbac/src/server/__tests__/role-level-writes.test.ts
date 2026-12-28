/**
 * The role writes under role levels (FUT-8301): who writes a role of which
 * level (R-P3, R-P9), names (R-P4), level changes against holders (E-P1),
 * archiving a held role (C-P5), and the re-resolution of `org:` grants after
 * each write (R2-2).
 */
import { describe, expect, it } from 'vitest';

import { RbacApiError } from '../context';
import { serializeRolePermissions } from '../permissions-format';
import type { RbacLevelInviteHolder } from '../levels';
import { PT_BR_RBAC_LEVEL_MESSAGES, PT_BR_RBAC_MESSAGES } from '../pt-BR';
import type { RoleRecord, RoleWriteInput } from '../roles-store';
import { withRoleLevels, type LevelledRoleWrites } from '../roles-store-levels';

import { createFakeChainDb, type FakeChainRole } from './fake-chain-db';

/** S1, S2 under group G, under root R; S9 alone. */
const PARENTS: Record<string, string> = { S1: 'org:G', S2: 'org:G', 'org:G': 'org:R' };
const scopeParent = (scope: string): string | null => PARENTS[scope] ?? null;

function role(over: Partial<FakeChainRole> & Pick<FakeChainRole, 'id' | 'clientId' | 'name'>): FakeChainRole {
  return { permissions: '["orders:read"]', description: null, level: 'every_store', archivedAt: null, ...over };
}

const NAMES: Record<string, string> = { u1: 'Ana', u2: 'Bruno' };

function setup(roles: FakeChainRole[], invites: RbacLevelInviteHolder[] = [], overrides: Partial<LevelledRoleWrites> = {}) {
  const chain = createFakeChainDb(roles);
  /** The chain walks: how many warmed at once at most (they yield once each). */
  const walks = { inFlight: 0, most: 0 };
  /** The level each insert or update statement carried, in order. */
  const stored: (string | undefined)[] = [];
  const record = (row: FakeChainRole): RoleRecord => ({
    id: row.id,
    name: row.name,
    description: row.description,
    permissions: [],
  });
  // The inner writes play the package's role store over the same rows; a
  // create with no level gets the column default, as Postgres gives it.
  const inner: LevelledRoleWrites = {
    create: (tenantId, input, _locale, level) => {
      stored.push(level);
      const row = role({
        id: `new-${chain.roles.length + 1}`,
        clientId: tenantId.replace(/^org:/, ''),
        name: input.name,
        level: level ?? 'every_store',
      });
      chain.roles.push(row);
      return Promise.resolve(record(row));
    },
    update: (id, _tenantId, input, _locale, level) => {
      stored.push(level);
      const index = chain.roles.findIndex((r) => r.id === id);
      chain.roles[index] = {
        ...chain.roles[index]!,
        name: input.name,
        description: input.description,
        permissions: serializeRolePermissions(input.permissions),
        ...(level === undefined ? {} : { level }),
      };
      return Promise.resolve(record(chain.roles[index]!));
    },
    // A compare-and-set, as the store's: only the row still as `from` left it.
    restore: (id, _tenantId, from, to) => {
      const index = chain.roles.findIndex(
        (r) =>
          r.id === id &&
          r.name === from.name &&
          r.description === from.description &&
          r.permissions === from.permissions &&
          r.level === from.level,
      );
      if (index >= 0) chain.roles[index] = { ...chain.roles[index]!, ...to };
      return Promise.resolve(index >= 0);
    },
    discard: (id: string) => {
      const index = chain.roles.findIndex((r) => r.id === id);
      if (index >= 0) chain.roles.splice(index, 1);
      return Promise.resolve(index >= 0);
    },
    remove: (id: string) => {
      const index = chain.roles.findIndex((r) => r.id === id);
      chain.roles[index] = { ...chain.roles[index]!, archivedAt: new Date(0) };
      return Promise.resolve(true);
    },
    ...overrides,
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
      warmScope: async () => {
        walks.inFlight += 1;
        walks.most = Math.max(walks.most, walks.inFlight);
        await Promise.resolve();
        walks.inFlight -= 1;
      },
      directory: {
        getUsers: (ids) =>
          Promise.resolve(ids.map((id) => ({ id, email: `${id}@x.test`, name: NAMES[id] ?? null, image: null }))),
      },
    },
    inner,
  );
  return { chain, writes: levelWrites, stored, walks };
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

  it("a store's own every-store role is saved by the store at one_store, the level its port sends (FUT-8315)", async () => {
    const { chain, writes } = setup([role({ id: 'r-s1', clientId: 'S1', name: 'Caixa da loja', level: 'every_store' })]);
    expect((await writes.update('r-s1', 'S1', input('Caixa da loja', 'one_store')))?.id).toBe('r-s1');
    expect(chain.roles[0]?.level).toBe('one_store');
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
  it('hands each write to the store as asked, with no level and no write options', async () => {
    const levels: unknown[] = [];
    const inner: LevelledRoleWrites = {
      create: (_tenantId, _input, _locale, level) => {
        levels.push(level);
        return Promise.reject(new Error('unused'));
      },
      update: (_id, _tenantId, _input, _locale, level) => {
        levels.push(level);
        return Promise.resolve(null);
      },
      remove: (id) => Promise.resolve(id === 'role-1'),
      discard: () => Promise.resolve(false),
      restore: () => Promise.resolve(false),
    };
    const writes = withRoleLevels({ messages: PT_BR_RBAC_MESSAGES }, inner);
    const input = { name: 'Turnos', description: null, permissions: [] };
    await expect(writes.create('t1', input)).rejects.toThrow('unused');
    await expect(writes.update('role-1', 't1', input, undefined, { pendingInvites: () => Promise.resolve([]) })).resolves.toBeNull();
    await expect(writes.remove('role-1', 't1')).resolves.toBe(true);
    // A write's options never reach the store as its level.
    expect(levels).toEqual([undefined, undefined]);
  });
});

describe('the level is written by the role write itself (R1-code-2)', () => {
  it('a create carries the level judged in its own insert', async () => {
    const { writes, stored } = setup([]);
    await writes.create('org:R', input('Gerente regional', 'management'));
    await writes.create('S1', input('Caixa da casa'));
    expect(stored).toEqual(['management', 'one_store']);
  });

  it('an update carries the level judged in its own statement', async () => {
    const { writes, stored } = setup([role({ id: 'r-s1', clientId: 'S1', name: 'Antigo' })]);
    await writes.update('r-s1', 'S1', input('Antigo'));
    expect(stored).toEqual(['one_store']);
  });

  it('a created role whose grants cannot be re-resolved is never left live at another level', async () => {
    const { chain, writes } = setup([]);
    chain.assignments.push({ userId: 'u1', roleName: 'Gerente regional', scope: 'org:G', roleClientId: null });
    chain.db.roleAssignment.updateMany = () => Promise.reject(new Error('connection lost'));
    await expect(writes.create('org:R', input('Gerente regional', 'management'))).rejects.toThrow('connection lost');
    expect(chain.roles.filter((r) => r.level !== 'management')).toEqual([]);
  });
});

/** Counts the role reads that resolve by owner (`clientId: { in }`), the R2-2 read. */
function countResolutions(chain: ReturnType<typeof createFakeChainDb>): { count: number } {
  const reads = { count: 0 };
  const findMany = chain.db.role.findMany;
  chain.db.role.findMany = (args) => {
    const clientId = args.where.clientId;
    if (typeof clientId === 'object' && clientId !== null && 'in' in clientId) reads.count += 1;
    return findMany(args);
  };
  return reads;
}

describe('the holder and name reads are batched (R2-code-1, R2-code-2)', () => {
  it('the pending invites of a role are resolved in one read', async () => {
    const { chain, writes } = setup(
      [role({ id: 'r-root', clientId: 'R', name: 'Caixa' })],
      [
        { email: 'a@x.test', scope: 'S1', roleNames: ['Caixa'] },
        { email: 'b@x.test', scope: 'S2', roleNames: ['Caixa'] },
        { email: 'c@x.test', scope: 'org:G', roleNames: ['Caixa'] },
      ],
    );
    const reads = countResolutions(chain);
    expect((await refusal(writes.remove('r-root', 'org:R'))).status).toBe(409);
    expect(reads.count).toBe(1);
  });

  it("the name check walks the other places' chains at once", async () => {
    const { writes, walks } = setup([
      role({ id: 'r-s1', clientId: 'S1', name: 'Caixa', level: 'one_store' }),
      role({ id: 'r-s2', clientId: 'S2', name: 'Caixa', level: 'one_store' }),
    ]);
    expect((await refusal(writes.create('org:R', input('Caixa', 'every_store')))).status).toBe(409);
    expect(walks.most).toBeGreaterThan(1);
  });
});

describe('a failed re-resolve leaves no role write behind (R2-code-3)', () => {
  it('a create is taken back, the error kept, and a retry creates it', async () => {
    const { chain, writes } = setup([]);
    chain.assignments.push({ userId: 'u1', roleName: 'Gerente', scope: 'org:G', roleClientId: null });
    const update = chain.db.roleAssignment.updateMany;
    chain.db.roleAssignment.updateMany = () => Promise.reject(new Error('connection lost'));
    await expect(writes.create('org:R', input('Gerente', 'management'))).rejects.toThrow('connection lost');
    expect(chain.roles).toEqual([]);
    expect(chain.assignments[0]?.roleClientId).toBeNull();

    chain.db.roleAssignment.updateMany = update;
    await writes.create('org:R', input('Gerente', 'management'));
    expect(chain.assignments[0]?.roleClientId).toBe('R');
  });

  it('a rename takes its old name back, the error kept', async () => {
    const { chain, writes } = setup([role({ id: 'r-root', clientId: 'R', name: 'Chefe', level: 'management' })]);
    chain.assignments.push({ userId: 'u1', roleName: 'Gerente', scope: 'org:G', roleClientId: null });
    chain.db.roleAssignment.updateMany = () => Promise.reject(new Error('connection lost'));
    await expect(writes.update('r-root', 'org:R', input('Gerente'))).rejects.toThrow('connection lost');
    expect(chain.roles.map((r) => [r.name, r.archivedAt])).toEqual([['Chefe', null]]);
    expect(chain.assignments[0]?.roleClientId).toBeNull();
  });

  it('an update that keeps the name re-resolves nothing', async () => {
    const { chain, writes } = setup([role({ id: 'r-root', clientId: 'R', name: 'Chefe', level: 'management' })]);
    chain.assignments.push({ userId: 'u1', roleName: 'Chefe', scope: 'org:G', roleClientId: null });
    chain.db.roleAssignment.updateMany = () => Promise.reject(new Error('connection lost'));
    await expect(writes.update('r-root', 'org:R', input('Chefe', 'every_store'))).resolves.toMatchObject({ name: 'Chefe' });
  });
});

describe('a failed rename is undone whole, and only over its own write (R3-code-1, R3-code-2)', () => {
  const renamed: RoleWriteInput = {
    name: 'Gerente X',
    description: 'depois',
    permissions: ['orders:write'],
    level: 'every_store',
  };
  const roles = (): FakeChainRole[] => [
    role({ id: 'r-root', clientId: 'R', name: 'Chefe', level: 'management', description: 'antes' }),
    role({ id: 's1-chefe', clientId: 'S1', name: 'Chefe', level: 'one_store' }),
  ];
  const held = { userId: 'u1', roleName: 'Gerente X', scope: 'org:G', roleClientId: null };

  it('the row is back to its old name, level, description and permissions', async () => {
    const { chain, writes } = setup(roles());
    chain.assignments.push({ ...held });
    chain.db.roleAssignment.updateMany = () => Promise.reject(new Error('connection lost'));
    await expect(writes.update('r-root', 'org:R', renamed)).rejects.toThrow('connection lost');
    expect(chain.roles.find((r) => r.id === 'r-root')).toMatchObject({
      name: 'Chefe',
      level: 'management',
      description: 'antes',
      permissions: '["orders:read"]',
    });
  });

  it('an edit made between the write and the failed settle survives, and the lost undo is told', async () => {
    const { chain, writes } = setup(roles());
    chain.assignments.push({ ...held });
    const settleError = new Error('connection lost');
    chain.db.roleAssignment.updateMany = () => {
      const index = chain.roles.findIndex((r) => r.id === 'r-root');
      chain.roles.splice(index, 1, { ...chain.roles[index]!, permissions: '["orders:write","titles:read:all"]' });
      return Promise.reject(settleError);
    };
    const failure: unknown = await writes.update('r-root', 'org:R', renamed).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(AggregateError);
    const { errors } = failure as AggregateError;
    expect(errors[0]).toBe(settleError);
    expect(String(errors[1])).toMatch(/undo/);
    expect(chain.roles.find((r) => r.id === 'r-root')).toMatchObject({
      name: 'Gerente X',
      permissions: '["orders:write","titles:read:all"]',
    });
  });

  it('a settle and an undo that both fail give both errors, the settle first', async () => {
    const settleError = new Error('connection lost');
    const undoError = new Error('delete refused');
    const { chain, writes } = setup([], [], { discard: () => Promise.reject(undoError) });
    chain.assignments.push({ userId: 'u1', roleName: 'Gerente', scope: 'org:G', roleClientId: null });
    chain.db.roleAssignment.updateMany = () => Promise.reject(settleError);
    const failure: unknown = await writes.create('org:R', input('Gerente', 'management')).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(AggregateError);
    expect((failure as AggregateError).errors).toEqual([settleError, undoError]);
  });
});
