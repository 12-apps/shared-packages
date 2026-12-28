import type {
  MembershipRow,
  MembershipRoleWhere,
  MembershipWhere,
  RbacDb,
  RbacDbClient,
  ResourceAssignmentGrantsWhere,
  ResourceAssignmentWhere,
  RoleAssignmentWhere,
  RoleRow,
  RoleWhere,
} from '../db';

/**
 * An in-memory implementation of the {@link RbacDb} seam, interpreting the
 * CLOSED set of argument shapes the stores actually pass. Deliberately not
 * Prisma: the seam is structural, and this fake is the unit-test proof that a
 * non-Prisma host can satisfy it (the harness proves the same over real SQL).
 */

interface RoleRecord extends RoleRow {
  isTemplate: boolean;
  /** `roles.level` (FUT-8301), only when a write named it; absent reads the column default. */
  level?: string;
  archivedAt: Date | null;
  createdAt: Date;
  /**
   * Moved by every update, as Prisma's `@updatedAt` moves it. Optional so a
   * suite that pushes a row by hand need not invent one.
   */
  updatedAt?: Date;
}

type MembershipRecord = MembershipRow;

interface MembershipRoleRecord {
  id: string;
  membershipId: string;
  roleId: string;
}

interface RoleAssignmentRecord {
  id: string;
  userId: string;
  roleName: string;
  scope: string;
}

interface ResourceAssignmentRecord {
  id: string;
  userId: string;
  clientId: string;
  resourceType: string;
  resourceId: string;
  validFrom: Date;
  validTo: Date | null;
}

export interface FakeRbacState {
  roles: RoleRecord[];
  memberships: MembershipRecord[];
  membershipRoles: MembershipRoleRecord[];
  roleAssignments: RoleAssignmentRecord[];
  resourceAssignments: ResourceAssignmentRecord[];
}

/**
 * What a test can ask of the fake beyond storing rows: enough of a database's
 * CONCURRENCY to replay two writes interleaved, and a host that derives the
 * membership's role column instead of writing it verbatim.
 */
export interface FakeRbacDbOptions {
  /**
   * Postgres' row lock, emulated: inside a transaction, `role.updateMany`
   * waits for and takes an exclusive lock on every row its WHERE matches (no
   * match, no lock, as Postgres), re-entrant within one transaction and held
   * until the transaction's callback settles. On by default; `false` is the
   * control run that shows the race the lock closes.
   */
  rowLocks?: boolean;
  /**
   * Awaited before every WRITE a transaction issues — never before the lock
   * statement itself. A test holds a transaction here, between its reads and
   * its write.
   */
  beforeWrite?: (op: string, txId: number) => Promise<void> | void;
  /** Called when a transaction STARTS waiting on a lock another one holds. */
  onLockWait?: (txId: number, rowId: string) => void;
  /**
   * A host whose `memberships.role` is derived from the links: called after
   * `membership.update` and after every link write, once per membership the
   * statement touched.
   */
  deriveMembershipRole?: (state: FakeRbacState, membershipId: string) => void;
}

/** One statement the fake served, in the order it was issued. */
export interface FakeRbacCall {
  /** The transaction it ran in; `null` for the root client. */
  txId: number | null;
  /** `model.method`, e.g. `role.updateMany`. */
  op: string;
  /** The statement's argument object, as the store passed it. */
  args: unknown;
}

/** The statements `beforeWrite` holds. The lock (`role.updateMany`) is not one. */
const WRITES = new Set([
  'role.create',
  'role.createMany',
  'role.upsert',
  'role.deleteMany',
  'membership.update',
  'membership.updateMany',
  'membership.deleteMany',
  'membership.createMany',
  'membership.createManyAndReturn',
  'membershipRole.createMany',
  'membershipRole.deleteMany',
  'roleAssignment.deleteMany',
]);

// A container property, not a reassigned binding, and a FIXED epoch instead
// of the wall clock — the flakiness gate's rules, and the right ones for a
// deterministic fixture.
const counter = { next: 0, tick: 0 };
const id = (): string => `fake-${(counter.next += 1)}`;
const BASE_TIME = Date.UTC(2026, 0, 1);
/** The role columns a write may name, as `refuseLockedChange` compares them. */
const GUARDED_COLUMNS = ['clientId', 'name', 'description', 'permissions', 'kind', 'level', 'archivedAt', 'locked'] as const;

/**
 * The host's `roles_locked_guard` trigger, emulated: a store's locked row (its
 * owner role) refuses any write that changes a column other than `updated_at`,
 * so a no-op write (`SET kind = kind`, the ownership lock) still passes.
 * Template rows (no store) are not guarded, as in Postgres.
 */
function refuseLockedChange(row: RoleRecord, data: Partial<Record<(typeof GUARDED_COLUMNS)[number], unknown>>): void {
  if (!row.locked || row.clientId === null) return;
  const current: Record<(typeof GUARDED_COLUMNS)[number], unknown> = { ...row, level: row.level ?? 'every_store' };
  const changed = GUARDED_COLUMNS.some((column) => {
    const next = data[column];
    if (next === undefined) return false;
    return JSON.stringify(next) !== JSON.stringify(current[column]);
  });
  if (changed) throw new Error(`role ${row.id} is locked and cannot be changed`);
}

const nextTimestamp = (): Date => new Date(BASE_TIME + (counter.tick += 1) * 1000);

/**
 * Only the columns the statement selected, as Prisma answers them: a column a
 * read stops selecting has to go missing here too.
 */
function selected<T extends object, K extends keyof T>(
  row: T,
  select: Readonly<Record<K, true>>,
): Pick<T, K> {
  const columns = Object.keys(select) as K[];
  return Object.fromEntries(columns.map((column) => [column, row[column]])) as Pick<T, K>;
}

function matchString(
  value: string | null,
  filter:
    | string
    | { in: string[] }
    | { contains: string; mode: 'insensitive' }
    | undefined,
): boolean {
  if (filter === undefined) return true;
  if (typeof filter === 'string') return value === filter;
  if ('in' in filter) return value !== null && filter.in.includes(value);
  return value !== null && value.toLowerCase().includes(filter.contains.toLowerCase());
}

function matchRole(row: RoleRecord, where: RoleWhere): boolean {
  if (where.id !== undefined && row.id !== where.id) return false;
  if (!matchString(row.clientId, where.clientId)) return false;
  if (!matchString(row.name, where.name)) return false;
  if (where.kind !== undefined && !where.kind.in.includes(row.kind)) return false;
  if (where.locked !== undefined && row.locked !== where.locked) return false;
  if (where.archivedAt === null && row.archivedAt !== null) return false;
  if (where.description !== undefined && row.description !== where.description) return false;
  if (where.permissions !== undefined && row.permissions !== where.permissions) return false;
  // An unwritten `roles.level` reads the column default, as Postgres answers it.
  if (where.level !== undefined && (row.level ?? 'every_store') !== where.level) return false;
  if (where.OR) {
    const any = where.OR.some(
      (branch) =>
        (branch.name !== undefined && matchString(row.name, branch.name)) ||
        (branch.description !== undefined &&
          matchString(row.description, branch.description)),
    );
    if (!any) return false;
  }
  return true;
}

function matchMembership(row: MembershipRecord, where: MembershipWhere): boolean {
  if (!matchString(row.clientId, where.clientId)) return false;
  if (where.userId !== undefined && !matchString(row.userId, where.userId)) return false;
  if (where.active !== undefined && row.active !== where.active) return false;
  if (where.role !== undefined) {
    if (typeof where.role === 'string') {
      if (row.role !== where.role) return false;
    } else if ('not' in where.role) {
      if (row.role === where.role.not) return false;
    } else if (!where.role.in.includes(row.role)) return false;
  }
  if (where.AND && !where.AND.every((branch) => matchMembership(row, branch))) return false;
  if (where.OR && !where.OR.some((branch) => matchMembership(row, branch))) return false;
  return true;
}

export function createFakeRbacDb(options: FakeRbacDbOptions = {}): {
  db: RbacDb;
  state: FakeRbacState;
  calls: FakeRbacCall[];
} {
  const state: FakeRbacState = {
    roles: [],
    memberships: [],
    membershipRoles: [],
    roleAssignments: [],
    resourceAssignments: [],
  };

  const roleView = (row: RoleRecord): RoleRow => ({
    id: row.id,
    clientId: row.clientId,
    name: row.name,
    permissions: row.permissions,
    description: row.description,
    kind: row.kind,
    locked: row.locked,
  });

  const membershipRoleMatches = (row: MembershipRoleRecord, where: MembershipRoleWhere): boolean => {
    if (where.membershipId !== undefined && row.membershipId !== where.membershipId) {
      return false;
    }
    if (where.roleId !== undefined && row.roleId !== where.roleId) return false;
    const membership = state.memberships.find((m) => m.id === row.membershipId);
    const role = state.roles.find((r) => r.id === row.roleId);
    if (where.membership) {
      if (!membership) return false;
      if (!matchString(membership.userId, where.membership.userId)) return false;
      if (!matchString(membership.clientId, where.membership.clientId)) return false;
    }
    if (where.role) {
      if (!role) return false;
      if (!matchString(role.clientId, where.role.clientId) || role.name !== where.role.name) {
        return false;
      }
    }
    if (where.OR && !where.OR.some((branch) => membershipRoleMatches(row, branch))) return false;
    return true;
  };

  const base: RbacDbClient = {
    role: {
      async findMany({ where, orderBy, skip, take }) {
        const matched = state.roles.filter((row) => matchRole(row, where));
        const [field, direction] = orderBy
          ? (Object.entries(orderBy)[0] as ['name' | 'createdAt', 'asc' | 'desc'])
          : ['name', 'asc' as const];
        const sorted = [...matched].sort((a, b) => {
          const left = field === 'name' ? a.name : a.createdAt.toISOString();
          const right = field === 'name' ? b.name : b.createdAt.toISOString();
          return direction === 'asc' ? left.localeCompare(right) : right.localeCompare(left);
        });
        const paged = sorted.slice(skip ?? 0, take === undefined ? undefined : (skip ?? 0) + take);
        return paged.map(roleView);
      },
      async findFirst({ where }) {
        const row = state.roles.find((candidate) => matchRole(candidate, where));
        return row ? roleView(row) : null;
      },
      async count({ where }) {
        return state.roles.filter((row) => matchRole(row, where)).length;
      },
      async create({ data }) {
        const duplicate = state.roles.some(
          (row) => row.clientId === data.clientId && row.name === data.name,
        );
        if (duplicate) {
          throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
        }
        const row: RoleRecord = {
          id: data.id ?? id(),
          clientId: data.clientId,
          name: data.name,
          permissions: data.permissions,
          description: data.description,
          isTemplate: data.isTemplate,
          kind: data.kind ?? 'CUSTOM',
          locked: data.locked ?? false,
          ...(data.level === undefined ? {} : { level: data.level }),
          archivedAt: null,
          createdAt: nextTimestamp(),
          updatedAt: nextTimestamp(),
        };
        state.roles.push(row);
        return roleView(row);
      },
      async createMany({ data, skipDuplicates }) {
        const created: string[] = [];
        for (const item of data) {
          const duplicate = state.roles.some(
            (row) =>
              row.id === item.id ||
              (row.clientId === item.clientId && row.name === item.name),
          );
          if (duplicate) {
            if (skipDuplicates) continue;
            throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
          }
          const rowId = item.id ?? id();
          state.roles.push({
            id: rowId,
            clientId: item.clientId,
            name: item.name,
            permissions: item.permissions,
            description: item.description,
            isTemplate: item.isTemplate,
            kind: item.kind ?? 'CUSTOM',
            locked: item.locked ?? false,
            ...(item.level === undefined ? {} : { level: item.level }),
            archivedAt: null,
            createdAt: nextTimestamp(),
            updatedAt: nextTimestamp(),
          });
          created.push(rowId);
        }
        return { count: created.length };
      },
      async upsert({ where, create, update }) {
        const existing = state.roles.find(
          (row) =>
            row.clientId === where.clientId_name.clientId &&
            row.name === where.clientId_name.name,
        );
        if (existing) {
          refuseLockedChange(existing, update);
          if (update.name !== undefined) existing.name = update.name;
          if (update.description !== undefined) existing.description = update.description;
          if (update.permissions !== undefined) existing.permissions = update.permissions;
          if (update.kind !== undefined) existing.kind = update.kind;
          existing.updatedAt = nextTimestamp();
          return roleView(existing);
        }
        return this.create({ data: create, select: undefined as never });
      },
      async updateMany({ where, data }) {
        const rows = state.roles.filter((row) => matchRole(row, where));
        // The statement is refused whole, before any row is written, as the trigger's exception aborts it.
        for (const row of rows) refuseLockedChange(row, data);
        for (const row of rows) {
          if (data.clientId !== undefined) row.clientId = data.clientId;
          if (data.name !== undefined) row.name = data.name;
          if (data.description !== undefined) row.description = data.description;
          if (data.permissions !== undefined) row.permissions = data.permissions;
          if (data.kind !== undefined) row.kind = data.kind;
          if (data.level !== undefined) row.level = data.level;
          if (data.archivedAt !== undefined) row.archivedAt = data.archivedAt;
          row.updatedAt = nextTimestamp();
        }
        return { count: rows.length };
      },
      async deleteMany({ where }) {
        const doomed = state.roles.filter((row) => matchRole(row, where));
        state.roles = state.roles.filter((row) => !doomed.includes(row));
        // The FK cascade: a deleted role takes its assignments with it.
        state.membershipRoles = state.membershipRoles.filter(
          (link) => !doomed.some((row) => row.id === link.roleId),
        );
        return { count: doomed.length };
      },
    },
    membership: {
      async findUnique({ where }) {
        const row = state.memberships.find(
          (candidate) =>
            candidate.userId === where.userId_clientId.userId &&
            candidate.clientId === where.userId_clientId.clientId,
        );
        // A detached copy, as Prisma answers — a caller must never observe its
        // own later writes through an earlier read.
        return row ? { ...row } : null;
      },
      async findMany({ where, orderBy, skip, take }) {
        const matched = state.memberships.filter((row) => matchMembership(row, where));
        const [field, direction] = orderBy
          ? (Object.entries(orderBy)[0] as ['role' | 'createdAt', 'asc' | 'desc'])
          : ['createdAt', 'asc' as const];
        const sorted = [...matched].sort((a, b) => {
          const left = field === 'role' ? a.role : a.createdAt.toISOString();
          const right = field === 'role' ? b.role : b.createdAt.toISOString();
          return direction === 'asc' ? left.localeCompare(right) : right.localeCompare(left);
        });
        const paged = sorted.slice(skip ?? 0, take === undefined ? undefined : (skip ?? 0) + take);
        return paged.map((row) => ({ ...row }));
      },
      async count({ where }) {
        return state.memberships.filter((row) => matchMembership(row, where)).length;
      },
      async update({ where, data }) {
        const row = state.memberships.find((candidate) => candidate.id === where.id);
        if (!row) throw new Error(`No membership ${where.id}`);
        row.role = data.role;
        return { ...row };
      },
      async updateMany({ where, data }) {
        const rows = state.memberships.filter((row) => {
          if (row.userId !== where.userId || row.clientId !== where.clientId) return false;
          if (where.role && where.role.notIn.includes(row.role)) return false;
          return true;
        });
        for (const row of rows) row.active = data.active;
        return { count: rows.length };
      },
      async deleteMany({ where }) {
        const doomed = state.memberships.filter(
          (row) => row.userId === where.userId && row.clientId === where.clientId,
        );
        state.memberships = state.memberships.filter((row) => !doomed.includes(row));
        state.membershipRoles = state.membershipRoles.filter(
          (link) => !doomed.some((row) => row.id === link.membershipId),
        );
        return { count: doomed.length };
      },
      async createMany({ data, skipDuplicates }) {
        const created: string[] = [];
        for (const item of data) {
          const duplicate = state.memberships.some(
            (row) => row.userId === item.userId && row.clientId === item.clientId,
          );
          if (duplicate) {
            if (skipDuplicates) continue;
            throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
          }
          const rowId = id();
          state.memberships.push({ id: rowId, ...item, createdAt: nextTimestamp() });
          created.push(rowId);
        }
        return { count: created.length };
      },
      async createManyAndReturn({ data, skipDuplicates }) {
        const created: MembershipRow[] = [];
        for (const item of data) {
          const duplicate = state.memberships.some(
            (row) => row.userId === item.userId && row.clientId === item.clientId,
          );
          if (duplicate) {
            if (skipDuplicates) continue;
            throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
          }
          const row = { id: id(), ...item, createdAt: nextTimestamp() };
          state.memberships.push(row);
          created.push({ ...row });
        }
        return created;
      },
    },
    membershipRole: {
      async findMany({ where, select }) {
        return state.membershipRoles
          .filter((row) => membershipRoleMatches(row, where))
          .flatMap((row) => {
            const membership = state.memberships.find((m) => m.id === row.membershipId);
            const role = state.roles.find((r) => r.id === row.roleId);
            if (!membership || !role) return [];
            return [
              {
                membership: {
                  userId: membership.userId,
                  clientId: membership.clientId,
                  role: membership.role,
                },
                role: selected(role, select.role.select),
              },
            ];
          });
      },
      async createMany({ data, skipDuplicates }) {
        const created: string[] = [];
        for (const item of data) {
          const duplicate = state.membershipRoles.some(
            (row) =>
              row.membershipId === item.membershipId && row.roleId === item.roleId,
          );
          if (duplicate) {
            if (skipDuplicates) continue;
            throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
          }
          const rowId = id();
          state.membershipRoles.push({ id: rowId, ...item });
          created.push(rowId);
        }
        return { count: created.length };
      },
      async deleteMany({ where }) {
        const doomed = state.membershipRoles.filter((row) =>
          membershipRoleMatches(row, where),
        );
        state.membershipRoles = state.membershipRoles.filter((row) => !doomed.includes(row));
        return { count: doomed.length };
      },
    },
    roleAssignment: {
      async findMany({ where }: { where: RoleAssignmentWhere; select: unknown }) {
        return state.roleAssignments
          .filter((row) => {
            if (where.userId !== undefined && row.userId !== where.userId) return false;
            if (where.scope !== undefined && row.scope !== where.scope) return false;
            if (where.roleName !== undefined && !where.roleName.in.includes(row.roleName)) {
              return false;
            }
            return true;
          })
          .map((row) => ({ userId: row.userId, roleName: row.roleName, scope: row.scope }));
      },
      async deleteMany({ where }) {
        const doomed = state.roleAssignments.filter(
          (row) => row.userId === where.userId && row.scope === where.scope,
        );
        state.roleAssignments = state.roleAssignments.filter((row) => !doomed.includes(row));
        return { count: doomed.length };
      },
    },
    resourceAssignment: {
      // Two reads share the delegate: the reach question (one type, at an
      // instant) and the grants load (every type, not yet ended).
      findMany: (async ({ where }: { where: ResourceAssignmentWhere | ResourceAssignmentGrantsWhere }) => {
        if (!('resourceType' in where)) {
          const [, gt] = where.OR;
          return state.resourceAssignments
            .filter((row) => row.userId === where.userId && (row.validTo === null || row.validTo > gt.validTo.gt))
            .map((row) => ({
              resourceType: row.resourceType,
              resourceId: row.resourceId,
              clientId: row.clientId,
              validFrom: row.validFrom,
              validTo: row.validTo,
            }));
        }
        return state.resourceAssignments
          .filter((row) => {
            if (row.userId !== where.userId) return false;
            if (row.resourceType !== where.resourceType) return false;
            if (where.clientId !== undefined && row.clientId !== where.clientId) return false;
            if (row.validFrom > where.validFrom.lte) return false;
            const [, gt] = where.OR;
            if (row.validTo !== null && row.validTo <= gt.validTo.gt) return false;
            return true;
          })
          .map((row) => ({ resourceId: row.resourceId }));
      }) as unknown as RbacDbClient['resourceAssignment']['findMany'],
    },
  };

  const calls: FakeRbacCall[] = [];
  const locks = new Map<string, { holder: number; wake: (() => void)[] }>();
  const transactions = { next: 0 };

  async function acquire(rowId: string, txId: number): Promise<void> {
    for (;;) {
      const held = locks.get(rowId);
      if (!held) {
        locks.set(rowId, { holder: txId, wake: [] });
        return;
      }
      if (held.holder === txId) return;
      options.onLockWait?.(txId, rowId);
      await new Promise<void>((resolve) => held.wake.push(resolve));
    }
  }

  function releaseAll(txId: number): void {
    for (const [rowId, held] of [...locks]) {
      if (held.holder !== txId) continue;
      locks.delete(rowId);
      held.wake.forEach((wake) => wake());
    }
  }

  /** What runs before a statement inside a transaction: its lock, or the hook. */
  async function beforeStatement(op: string, args: unknown, txId: number): Promise<void> {
    if (op === 'role.updateMany') {
      if (options.rowLocks === false) return;
      const { where } = args as { where: RoleWhere };
      const matched = state.roles.filter((row) => matchRole(row, where));
      for (const row of matched) await acquire(row.id, txId);
      return;
    }
    if (WRITES.has(op)) await options.beforeWrite?.(op, txId);
  }

  /** The memberships a statement touches, for the deriving host's hook. */
  function derivedTargets(op: string, args: unknown): string[] {
    if (!options.deriveMembershipRole) return [];
    if (op === 'membership.update') return [(args as { where: { id: string } }).where.id];
    if (op === 'membershipRole.createMany') {
      return (args as { data: { membershipId: string }[] }).data.map((row) => row.membershipId);
    }
    if (op === 'membershipRole.deleteMany') {
      const { where } = args as { where: MembershipRoleWhere };
      return state.membershipRoles
        .filter((row) => membershipRoleMatches(row, where))
        .map((row) => row.membershipId);
    }
    return [];
  }

  /** The delegates as one transaction (or the root client) sees them. */
  function clientFor(txId: number | null): RbacDbClient {
    const wrap = <D extends object>(model: string, delegate: D): D =>
      Object.fromEntries(
        Object.entries(delegate).map(([method, fn]) => [
          method,
          async (args: unknown) => {
            const op = `${model}.${method}`;
            calls.push({ txId, op, args });
            if (txId !== null) await beforeStatement(op, args, txId);
            const touched = derivedTargets(op, args);
            const result: unknown = await (fn as (input: unknown) => Promise<unknown>).call(
              delegate,
              args,
            );
            touched.forEach((membershipId) => options.deriveMembershipRole?.(state, membershipId));
            return result;
          },
        ]),
      ) as D;
    return {
      role: wrap('role', base.role),
      membership: wrap('membership', base.membership),
      membershipRole: wrap('membershipRole', base.membershipRole),
      roleAssignment: wrap('roleAssignment', base.roleAssignment),
      resourceAssignment: wrap('resourceAssignment', base.resourceAssignment),
    };
  }

  const db: RbacDb = {
    ...clientFor(null),
    // No isolation and no rollback in a fake: a transaction reads and writes
    // the same state as the root client, which is exactly what the stores may
    // assume of the seam (Prisma's is stronger). What it adds is the row
    // locks above, released when the callback settles, as a commit or a
    // rollback releases them.
    $transaction: async (fn) => {
      const txId = (transactions.next += 1);
      try {
        return await fn(clientFor(txId));
      } finally {
        releaseAll(txId);
      }
    },
  };

  return { db, state, calls };
}

/** Test helper: seed a tenant custom role row directly. */
export function seedRole(
  state: FakeRbacState,
  input: {
    clientId: string | null;
    name: string;
    permissions: readonly string[] | '*';
    kind?: string;
    locked?: boolean;
    archivedAt?: Date | null;
  },
): string {
  const rowId = id();
  state.roles.push({
    id: rowId,
    clientId: input.clientId,
    name: input.name,
    permissions: input.permissions === '*' ? '*' : JSON.stringify(input.permissions),
    description: null,
    isTemplate: false,
    kind: input.kind ?? 'CUSTOM',
    locked: input.locked ?? false,
    archivedAt: input.archivedAt ?? null,
    createdAt: nextTimestamp(),
    updatedAt: nextTimestamp(),
  });
  return rowId;
}

/** Test helper: enrol a member with a base role, wiring the n:m join. */
export function enrolMember(
  state: FakeRbacState,
  clientId: string,
  userId: string,
  roleName: string,
  opts: { active?: boolean } = {},
): string {
  const membershipId = id();
  state.memberships.push({
    id: membershipId,
    userId,
    clientId,
    role: roleName,
    active: opts.active ?? true,
    createdAt: nextTimestamp(),
  });
  const role = state.roles.find((row) => row.clientId === clientId && row.name === roleName);
  if (role) {
    state.membershipRoles.push({ id: id(), membershipId, roleId: role.id });
  }
  return membershipId;
}

/** Test helper: grant a role name at a scope via a RoleAssignment row. */
export function assignRole(
  state: FakeRbacState,
  userId: string,
  roleName: string,
  scope: string,
): void {
  state.roleAssignments.push({ id: id(), userId, roleName, scope });
}
