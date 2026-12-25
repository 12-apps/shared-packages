/**
 * FUT-8306: what the network team costs the database, a statement per seam
 * call (each read is flat, so Prisma issues one statement for it; a nested
 * select fails `statementsOf` itself). Pinned so a nested select, a second read
 * of the roles or a read-back of the memberships shows up here before it shows
 * up in a host's budget.
 *
 * The viewer's permissions are warmed first: they are the engine's, cached by
 * the host, and counted by its own suites. What is pinned is what the network
 * team adds on top of them.
 */
import { describe, expect, it, vi } from 'vitest';

import { CHAIN_ASSIGNMENT_SELECT, CHAIN_LINK_SELECT, CHAIN_ROLE_SELECT, type RbacChainDb } from '../../chain-db';
import { MEMBERSHIP_SELECT, ROLE_SELECT } from '../../db';
import { memberActor } from '../server-fixtures';

import { enrolMember, seedRole, type FakeRbacCall } from '../fake-db';

import { call, dataOf, save, world, type World } from './network-team-world';

type Delegate = Record<string, (args: unknown) => Promise<unknown>>;

interface Statement {
  op: string;
  args: unknown;
}

/** Every chain-seam call, as `model.method` with its arguments, in the order issued. */
function recordChain(db: RbacChainDb): Statement[] {
  const recorded: Statement[] = [];
  for (const model of ['role', 'roleAssignment', 'membershipRole'] as const) {
    const delegate = db[model] as unknown as Delegate;
    for (const [method, fn] of Object.entries(delegate)) {
      delegate[method] = (args: unknown) => {
        recorded.push({ op: `${model}.${method}`, args });
        return fn.call(delegate, args);
      };
    }
  }
  return recorded;
}

/**
 * The selects a flat statement may carry: each picks columns of its own table.
 * A seam call is one statement only when its select is one of these; a nested
 * `{ relation: { select } }` (or a relation picked as `true`) is a join Prisma
 * issues as further statements, which counting calls alone cannot see (R1 F2).
 */
const FLAT_SELECTS: readonly object[] = [CHAIN_ROLE_SELECT, CHAIN_ASSIGNMENT_SELECT, CHAIN_LINK_SELECT, MEMBERSHIP_SELECT, ROLE_SELECT];

/** The calls whose select is not one of the flat ones, as `model.method`. */
function nestedReads(statements: readonly Statement[]): string[] {
  return statements.flatMap(({ op, args }) => {
    const select = (args as { select?: object } | undefined)?.select;
    const include = (args as { include?: object } | undefined)?.include;
    const flat = select === undefined || FLAT_SELECTS.some((shape) => JSON.stringify(shape) === JSON.stringify(select));
    return flat && include === undefined ? [] : [op];
  });
}

/**
 * The statements `run` issued through both seams, sorted (a wave's order is not
 * the point). Each call counts as one statement only because each is flat:
 * a nested select fails here before it is counted.
 */
async function measured<T>(w: World, ops: Statement[], run: () => Promise<T>): Promise<{ statements: string[]; result: T }> {
  const calls = w.h.calls.length;
  const chain = ops.length;
  const result = await run();
  const issued = [...w.h.calls.slice(calls), ...ops.slice(chain)];
  expect(nestedReads(issued)).toEqual([]);
  return { statements: issued.map((statement) => statement.op).sort(), result };
}

async function statementsOf(w: World, ops: Statement[], run: () => Promise<unknown>): Promise<string[]> {
  return (await measured(w, ops, run)).statements;
}

/**
 * The world with the viewer's permissions behind a cache, as a host keeps them
 * (the host's effective-grant cache), warmed by one read.
 */
async function warmed(
  config: Parameters<typeof world>[0] = {},
  options: Parameters<typeof world>[1] = {},
): Promise<{ w: World; ops: Statement[] }> {
  const w = await world(config, options);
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

  it('a link to an archived role in the tree costs no fifth read, and is no holding (R1 F3)', async () => {
    const { w, ops } = await warmed();
    const gone = seedRole(w.h.state, { clientId: 'R', name: 'Antigo', permissions: ['titles:write'], archivedAt: new Date(0) });
    const membershipId = enrolMember(w.h.state, 'S2', 'bia', 'Antigo');
    w.h.state.membershipRoles.push({ id: 'mr-bia-antigo', membershipId, roleId: gone });
    const { statements, result: people } = await measured(w, ops, async () => {
      const read = await call(w.h, 'GET', '/network-team', { actor: memberActor('S1', 'own'), query: { view: 'person' } });
      return dataOf<{ people: { userId: string }[] }>(read).people.map((p) => p.userId);
    });
    expect(statements).toEqual([...HOLDINGS].sort());
    expect(people).not.toContain('bia');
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

  it('a bound roleGrantsCheck whose beforeWrite reads nothing adds no statement (FUT-8996)', async () => {
    const beforeWrite = vi.fn(() => Promise.resolve());
    const { w, ops } = await warmed({ roleGrantsCheck: () => ({ isolationLevel: 'Serializable', beforeWrite }) });
    const statements = await statementsOf(w, ops, () =>
      save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S2', role: 'Sommelier' }] }]),
    );
    expect(beforeWrite).toHaveBeenCalledTimes(1);
    expect(statements).toEqual([...HOLDINGS, 'membership.createManyAndReturn', 'membershipRole.createMany'].sort());
  });
});

describe('NS2b the audit of a save (R1)', () => {
  /** A host's bulk sink: one `createMany` of every event, in the save's transaction. */
  const bulkAudit = async () => {
    const sink: { calls?: FakeRbacCall[] } = {};
    const warm = await warmed({
      auditBatch: async (_tx, entries) => {
        sink.calls?.push({ txId: null, op: 'auditLog.createMany', args: { data: entries } });
      },
    });
    sink.calls = warm.w.h.calls;
    return warm;
  };

  it.each([
    [1, [{ place: 'S2', role: 'Sommelier' }]],
    [
      5,
      [
        { place: 'S1', role: 'Sommelier' },
        { place: 'S2', role: 'Sommelier' },
        { place: 'S3', role: 'Sommelier' },
        { place: 'S1', role: 'Turnos' },
        { place: 'S2', role: 'Turnos' },
      ],
    ],
  ])('%i access(es) given: the same statements, the events in one write', async (_n, grant) => {
    const { w, ops } = await bulkAudit();
    const statements = await statementsOf(w, ops, async () => {
      expect((await save(w.h, 'own', [{ userId: 'ana', grant }])).status).toBe(200);
    });
    expect(statements).toEqual([...HOLDINGS, 'auditLog.createMany', 'membership.createManyAndReturn', 'membershipRole.createMany'].sort());
    expect(w.h.audits).toEqual([]);
  });
});

describe('NS3 each statement reads only its columns', () => {
  it('the roles read and the enrolment select their rows, never the whole table row', async () => {
    const w = await world();
    const seen = recordChain(w.chain.db);
    const before = w.h.calls.length;
    await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S2', role: 'Sommelier' }] }]);
    const roleReads = seen.filter((s) => s.op === 'role.findMany');
    expect(roleReads.length).toBeGreaterThan(0);
    roleReads.forEach((read) => expect(read.args).toMatchObject({ select: CHAIN_ROLE_SELECT }));
    const enrol = w.h.calls.slice(before).filter((c) => c.op === 'membership.createManyAndReturn');
    expect(enrol.map((c) => (c.args as { select: unknown }).select)).toEqual([MEMBERSHIP_SELECT]);
  });
});

describe('NS4 a save that only revokes', () => {
  it('a save that only takes accesses away: the holdings, then the link delete alone', async () => {
    const { w, ops } = await warmed();
    await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S2', role: 'Sommelier' }] }]);
    const { statements, result: response } = await measured(w, ops, () =>
      save(w.h, 'own', [{ userId: 'ana', revoke: [{ place: 'S2', role: 'Sommelier' }] }]),
    );
    expect(response.status).toBe(200);
    expect(statements).toEqual([...HOLDINGS, 'membershipRole.deleteMany'].sort());
  });
});

describe('NS5 the people a save names', () => {
  /** The ids the save looked up in the host's user directory (each lookup is a users read on a host). */
  function lookups(w: World): string[] {
    const asked: string[] = [];
    const get = w.h.directory.get.bind(w.h.directory);
    w.h.directory.get = (id: string) => {
      asked.push(id);
      return get(id);
    };
    return asked;
  }

  it('reads no user for a person enrolled at a store of the tree', async () => {
    const { w } = await warmed();
    const seen = lookups(w);
    const response = await save(w.h, 'own', [{ userId: 'sm', grant: [{ place: 'S2', role: 'Sommelier' }] }]);
    expect(response.status).toBe(200);
    expect(seen).toEqual([]);
  });

  it('reads no user for a person new to the tree either: the write\'s user key checks them (FUT-8306)', async () => {
    const { w, ops } = await warmed();
    w.h.directory.set('zoe', { id: 'zoe', email: 'zoe@rede.test', name: 'Zoe Nova', image: null });
    const seen = lookups(w);
    const { statements, result: response } = await measured(w, ops, () =>
      save(w.h, 'own', [
        { userId: 'sm', grant: [{ place: 'S2', role: 'Sommelier' }] },
        { userId: 'zoe', grant: [{ place: 'S2', role: 'Sommelier' }] },
      ]),
    );
    expect(response.status).toBe(200);
    expect(seen).toEqual([]);
    expect(statements).toEqual([...HOLDINGS, 'membership.createManyAndReturn', 'membershipRole.createMany'].sort());
  });

  it('a check (validateOnly) of a newcomer is the same write, rolled back: no user read', async () => {
    const { w, ops } = await warmed();
    const memberships = w.h.state.memberships.length;
    const seen = lookups(w);
    const { statements, result: response } = await measured(w, ops, () =>
      save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'S2', role: 'Sommelier' }] }], true),
    );
    expect(response.status).toBe(200);
    expect(seen).toEqual([]);
    expect(statements).toEqual([...HOLDINGS, 'membership.createManyAndReturn', 'membershipRole.createMany'].sort());
    expect(w.h.state.memberships).toHaveLength(memberships);
  });

  it('a check of people the tree holds opens no write at all', async () => {
    const { w, ops } = await warmed();
    const statements = await statementsOf(w, ops, () =>
      save(w.h, 'own', [{ userId: 'sm', grant: [{ place: 'S2', role: 'Sommelier' }] }], true),
    );
    expect(statements).toEqual([...HOLDINGS].sort());
  });

  it('reads the directory only for a refused save, to name and find its people', async () => {
    const { w } = await warmed();
    const seen = lookups(w);
    const response = await save(w.h, 'own', [{ userId: 'ghost', grant: [{ place: 'S3', role: 'Sommelier' }] }]);
    expect(response.status).toBe(422);
    expect(seen).toEqual(['ghost']);
  });

  it('a check of a grant for someone held only by an org: grant opens no write and reads no user (R2 F5)', async () => {
    const { w, ops } = await warmed();
    const seen = lookups(w);
    const statements = await statementsOf(w, ops, () =>
      save(w.h, 'own', [{ userId: 'gm', grant: [{ place: 'S2', role: 'Sommelier' }] }], true),
    );
    expect(seen).toEqual([]);
    expect(statements).toEqual([...HOLDINGS].sort());
  });

  it('a revoke from someone held only by an org: grant reads no user (R2 F5)', async () => {
    const { w } = await warmed();
    expect((await save(w.h, 'own', [{ userId: 'gm', grant: [{ place: 'G', role: 'Sommelier' }] }])).status).toBe(200);
    const seen = lookups(w);
    const response = await save(w.h, 'own', [{ userId: 'gm', revoke: [{ place: 'G', role: 'Sommelier' }] }]);
    expect(response.status).toBe(200);
    expect(seen).toEqual([]);
  });

  it('a check of a revoke for a person the tree does not hold opens no transaction (R2 F5)', async () => {
    const { w } = await warmed();
    w.h.directory.set('zoe', { id: 'zoe', email: 'zoe@rede.test', name: 'Zoe Nova', image: null });
    const opened = vi.spyOn(w.chain.db, '$transaction');
    const response = await save(w.h, 'own', [{ userId: 'zoe', revoke: [{ place: 'S2', role: 'Sommelier' }] }], true);
    expect(response.status).toBe(200);
    expect(opened).not.toHaveBeenCalled();
  });
});

describe('NS6 a store reads the chain above it (FUT-8315)', () => {
  /** `GET /store-chain` for S1's manager, its permissions warmed as a host keeps them. */
  const chainRead = (w: World) => call(w.h, 'GET', '/store-chain', { actor: memberActor('S1', 'sm') });

  it('reads the holdings in four flat statements, and nothing per person', async () => {
    const { w, ops } = await warmed();
    await chainRead(w);
    const few = await statementsOf(w, ops, () => chainRead(w));
    for (const [index, userId] of ['p1', 'p2', 'p3', 'p4'].entries()) {
      enrolMember(w.h.state, index % 2 === 0 ? 'S1' : 'S2', userId, 'CLERK');
    }
    const many = await statementsOf(w, ops, () => chainRead(w));
    expect(few).toEqual([...HOLDINGS].sort());
    expect(many).toEqual(few);
  });
});

/**
 * The statements `run` issued, a nested select counted as the statement per
 * relation Prisma issues for it (`model.method+relation`). For a path that
 * reuses a judge whose read is nested (C-P5's holders), so its real cost is
 * pinned rather than refused.
 */
async function weighed(w: World, ops: Statement[], run: () => Promise<unknown>): Promise<{ statements: string[]; result: unknown }> {
  const calls = w.h.calls.length;
  const chain = ops.length;
  const result = await run();
  const issued = [...w.h.calls.slice(calls), ...ops.slice(chain)];
  const statements = issued.flatMap(({ op, args }) => {
    const select = (args as { select?: Record<string, unknown> } | undefined)?.select ?? {};
    const nested = Object.entries(select).filter(([, value]) => typeof value === 'object' && value !== null);
    return [op, ...nested.map(([relation]) => `${op}+${relation}`)];
  });
  return { statements: statements.sort(), result };
}

describe('NS7 the network Papéis (FUT-8315): each read and write, the same at 3 stores and at 13', () => {
  const by = memberActor('S1', 'own');
  const body = (name: string, permissions = ['titles:read:all']) => ({ name, description: null, permissions, level: 'stores' });
  const idOf = (w: World, name: string) => w.h.state.roles.find((r) => r.clientId === 'R' && r.name === name)!.id;
  /** The live role read by id (the judge reuses it), and the names it checks. */
  const ROLE_READS = ['role.findMany', 'role.findMany'];
  /** C-P5 and E-P1's holders: the links (nested: two statements), the grants, and the host's invites. */
  const HOLDERS = [
    'membershipRole.findMany',
    'membershipRole.findMany+membership',
    'roleAssignment.findMany',
    'host.invites',
  ];
  const cases: [string, (w: World) => Promise<unknown>, string[]][] = [
    ['the read', (w) => call(w.h, 'GET', '/network-roles', { actor: by }), [...HOLDINGS, 'host.invites']],
    [
      'a create',
      (w) => call(w.h, 'POST', '/network-roles', { actor: by, body: body('Volante') }),
      // The names judged, the write, the settle's grants of the name.
      ['role.findMany', 'role.create', 'roleAssignment.findMany'],
    ],
    [
      'an edit',
      (w) =>
        call(w.h, 'PATCH', '/network-roles/:id', {
          actor: by,
          params: { id: idOf(w, 'Sommelier') },
          body: body('Sommelier', ['titles:write', 'copies:read']),
        }),
      // The role store reads the row and checks the name (two findFirst), then writes it.
      [...ROLE_READS, 'role.findFirst', 'role.findFirst', 'role.updateMany'],
    ],
    [
      'a rename',
      (w) =>
        call(w.h, 'PATCH', '/network-roles/:id', {
          actor: by,
          params: { id: idOf(w, 'Sommelier') },
          body: body('Sommelier-mor', ['titles:write']),
        }),
      [...ROLE_READS, 'role.findFirst', 'role.findFirst', 'role.updateMany', 'roleAssignment.findMany'],
    ],
    [
      'a level change',
      (w) =>
        call(w.h, 'PATCH', '/network-roles/:id', {
          actor: by,
          params: { id: idOf(w, 'Gerente regional') },
          body: body('Gerente regional', ['titles:write']),
        }),
      // An edit, and the holders the level would leave without the role.
      [...ROLE_READS, ...HOLDERS, 'role.findFirst', 'role.findFirst', 'role.updateMany'],
    ],
    [
      'a delete',
      (w) => call(w.h, 'DELETE', '/network-roles/:id', { actor: by, params: { id: idOf(w, 'Turnos') } }),
      // The live role, C-P5's holders, then the role store's read and archive,
      // and the settle's grants of the name.
      ['role.findMany', ...HOLDERS, 'role.findFirst', 'role.updateMany', 'roleAssignment.findMany'],
    ],
  ];

  it.each(cases)('%s', async (_name, run, expected) => {
    const counted: string[][] = [];
    for (const moreStores of [0, 10]) {
      // The host's read of the invites is one statement of its own; counted once warmed.
      let host: Statement[] = [];
      const onInvites = () => void host.push({ op: 'host.invites', args: undefined });
      const { w, ops } = await warmed({}, { moreStores, invites: [], onInvites });
      host = ops;
      await call(w.h, 'GET', '/network-roles', { actor: by });
      const { statements, result } = await weighed(w, ops, () => run(w));
      expect((result as { status: number }).status).toBe(200);
      counted.push(statements);
    }
    expect(counted[0]!.length).toBeLessThanOrEqual(9);
    expect(counted[1]).toEqual(counted[0]);
    expect(counted[0]).toEqual([...expected].sort());
  });
});
