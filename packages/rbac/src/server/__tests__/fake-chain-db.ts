/**
 * An in-memory {@link RbacChainDb} for the chain tests (FUT-8301). It honours
 * exactly the filters the package passes, `archivedAt: null` included, so an
 * archived row is invisible to a read the way it is in Postgres.
 */
import type {
  ChainAssignmentRow,
  ChainAssignmentWhere,
  ChainMembershipRoleRow,
  ChainRoleRow,
  ChainRoleWhere,
  RbacChainDb,
} from '../chain-db';

export interface FakeChainRole extends ChainRoleRow {
  archivedAt: Date | null;
}

type LinkWhere = Parameters<RbacChainDb['membershipRole']['findMany']>[0]['where'];

interface FakeMembership {
  userId: string;
  clientId: string;
  active: boolean;
  roleId: string;
}

interface FakeChainDb {
  db: RbacChainDb;
  roles: FakeChainRole[];
  assignments: ChainAssignmentRow[];
  memberships: FakeMembership[];
  /** How many chain transactions ran. */
  counts: { transactions: number };
}

function matchesValue(
  value: string | null,
  filter: ChainRoleWhere['clientId'] | ChainRoleWhere['name'],
): boolean {
  if (filter === undefined) return true;
  if (typeof filter === 'string') return value === filter;
  if ('in' in filter) return value !== null && filter.in.includes(value);
  return value !== null && value.toLowerCase() === filter.equals.toLowerCase();
}

function roleMatches(row: FakeChainRole, where: ChainRoleWhere): boolean {
  return (
    row.archivedAt === null &&
    (where.id === undefined || (typeof where.id === 'string' ? row.id === where.id : where.id.in.includes(row.id))) &&
    matchesValue(row.clientId, where.clientId) &&
    matchesValue(row.name, where.name)
  );
}

function scopeMatches(scope: string, filter: ChainAssignmentWhere['scope']): boolean {
  if (filter === undefined) return true;
  return 'in' in filter ? filter.in.includes(scope) : scope.startsWith(filter.startsWith);
}

function assignmentMatches(row: ChainAssignmentRow, where: ChainAssignmentWhere): boolean {
  return (
    (where.userId === undefined || row.userId === where.userId) &&
    (where.roleName === undefined || where.roleName.in.includes(row.roleName)) &&
    (where.roleClientId === undefined || row.roleClientId === where.roleClientId) &&
    scopeMatches(row.scope, where.scope)
  );
}

/** The five-model writes this fake does not hold: the network save runs on `./contract/state-chain-db`. */
const notHere = (): Promise<never> => Promise.reject(new Error('fake-chain-db holds no five-model rows'));
const FIVE_MODEL_TX = {
  role: { findMany: notHere, createMany: notHere, updateMany: notHere },
  membership: { findMany: notHere, createManyAndReturn: notHere },
  membershipRole: { findMany: notHere, createMany: notHere, deleteMany: notHere },
};

function sameKey(a: ChainAssignmentRow, b: Omit<ChainAssignmentRow, 'roleClientId'>): boolean {
  return a.userId === b.userId && a.roleName === b.roleName && a.scope === b.scope;
}

function strip(row: FakeChainRole): ChainRoleRow {
  return {
    id: row.id,
    clientId: row.clientId,
    name: row.name,
    description: row.description,
    permissions: row.permissions,
    level: row.level,
  };
}

export function createFakeChainDb(initial: FakeChainRole[] = []): FakeChainDb {
  const roles = [...initial];
  const assignments: ChainAssignmentRow[] = [];
  const memberships: FakeMembership[] = [];
  const counts = { transactions: 0 };

  const db: RbacChainDb = {
    role: {
      findMany: ({ where }) => Promise.resolve(roles.filter((r) => roleMatches(r, where)).map(strip)),
    },
    roleAssignment: {
      findMany: ({ where }) =>
        Promise.resolve(assignments.filter((a) => assignmentMatches(a, where)).map((a) => ({ ...a }))),
      upsert: ({ where, create, update }) => {
        const key = where.userId_roleName_scope;
        const index = assignments.findIndex((a) => sameKey(a, key));
        if (index === -1) {
          assignments.push({ ...create });
          return Promise.resolve({ ...create });
        }
        const next = { ...assignments[index]!, ...update };
        assignments[index] = next;
        return Promise.resolve({ ...next });
      },
      updateMany: ({ where, data }) => {
        const hits = assignments.filter((a) => a.roleName === where.roleName && where.scope.in.includes(a.scope));
        for (const hit of hits) assignments[assignments.indexOf(hit)] = { ...hit, ...data };
        return Promise.resolve({ count: hits.length });
      },
      createMany: ({ data }) => {
        const fresh = data.filter((row) => !assignments.some((a) => sameKey(a, row)));
        assignments.push(...fresh.map((row) => ({ ...row })));
        return Promise.resolve({ count: fresh.length });
      },
      deleteMany: ({ where }) => {
        const kept = assignments.filter((a) => !where.OR.some((key) => sameKey(a, key)));
        const count = assignments.length - kept.length;
        assignments.splice(0, assignments.length, ...kept);
        return Promise.resolve({ count });
      },
    },
    membershipRole: {
      // The joined read only: the flat read of links is the network team's, on `./contract/state-chain-db`.
      findMany: (({ where, select }: { where: LinkWhere; select: object }) => {
        if ('membershipId' in select) return notHere();
        const rows: ChainMembershipRoleRow[] = [];
        for (const m of memberships) {
          const wanted =
            'roleId' in where ? m.roleId === where.roleId : 'userId' in where.membership && m.userId === where.membership.userId;
          const r = roles.find((candidate) => candidate.id === m.roleId);
          if (wanted && r) {
            rows.push({ membership: { userId: m.userId, clientId: m.clientId, active: m.active }, role: { ...r } });
          }
        }
        return Promise.resolve(rows);
      }) as never,
    },
    // Rolls the grants back when `fn` throws, as Postgres does.
    $transaction: async (fn) => {
      counts.transactions += 1;
      const before = assignments.map((a) => ({ ...a }));
      try {
        return await fn({ ...FIVE_MODEL_TX, roleAssignment: db.roleAssignment });
      } catch (error) {
        assignments.splice(0, assignments.length, ...before);
        throw error;
      }
    },
  };

  return { db, roles, assignments, memberships, counts };
}
