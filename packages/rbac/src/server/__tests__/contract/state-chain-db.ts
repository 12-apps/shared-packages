/**
 * FUT-8301 integration contract (R1 code review): ONE in-memory database seen
 * through both seams, the way one Postgres row carries both columns. The
 * package's five-model seam (`../fake-db`) owns the rows; this file serves the
 * chain seam (`roles.level`, `role_assignments.role_client_id`) over the SAME
 * rows, so a role written through the role routes is the role the chain reads.
 *
 * Written in the R1 review to load on main's engine too (where `levels` was
 * ignored and the NEW cases failed by assertion); typed against the chain seam
 * now that it lives beside it.
 */
import type { RbacChainDb, RbacChainReads, RbacChainTx } from '../../chain-db';
import type { RbacDb } from '../../db';
import type { FakeRbacState } from '../fake-db';

type Level = 'every_store' | 'management' | 'one_store';

interface RoleWhere {
  id?: string | { in: string[] };
  clientId?: string | { in: string[] };
  name?: string | { in: string[] } | { equals: string; mode: 'insensitive' };
  archivedAt: null;
}

interface AssignmentWhere {
  userId?: string;
  roleName?: { in: string[] };
  roleClientId?: string;
  scope?: { startsWith: string } | { in: string[] };
}

interface Key {
  userId: string;
  roleName: string;
  scope: string;
}

export interface StateChain {
  /** The chain seam over `state`. */
  db: RbacChainDb;
  /**
   * `roles.level` of a row, read and seeded on the five-model row itself (one
   * column, one write); a row no write gave a level reads the DB default.
   */
  levels: { get(id: string): Level | undefined; set(id: string, level: Level): void };
  /** `role_assignments.role_client_id` by `userId|roleName|scope`. */
  owners: Map<string, string | null>;
  ownerOf: (key: Key) => string | null | undefined;
  /**
   * Every read through a transaction's `chainReads` (FUT-9038), in order: a
   * read the root client answers is not here, so a test tells the two apart.
   */
  txReads: { op: string; args: unknown }[];
}

const notBound = (): Promise<never> => Promise.reject(new Error('stateChainDb: pass the five-model fake as `rows`'));
const NO_ROWS = {
  role: { findMany: notBound, createMany: notBound, updateMany: notBound },
  membership: { findMany: notBound, createManyAndReturn: notBound },
  membershipRole: { findMany: notBound, createMany: notBound, deleteMany: notBound },
};

type LinkWhere = Parameters<RbacChainDb['membershipRole']['findMany']>[0]['where'];

/**
 * The host's set-based rename (`UPDATE roles SET name = v.name FROM (VALUES …)`):
 * one statement, refused whole on a taken name, as the unique key on
 * `(client_id, name)` (archived rows included) refuses it.
 */
function renameRoles(state: FakeRbacState): NonNullable<RbacChainTx['renameRoles']> {
  return async (renames) => {
    const next = new Map(renames.map((r) => [r.id, r.name]));
    // The host's locked-role trigger: a store's locked row is never renamed.
    const locked = state.roles.find((role) => role.locked && role.clientId !== null && (next.get(role.id) ?? role.name) !== role.name);
    if (locked) throw new Error(`role ${locked.id} is locked and cannot be changed`);
    const after = state.roles.map((role) => ({ clientId: role.clientId, name: next.get(role.id) ?? role.name }));
    const keys = after.map((role) => `${role.clientId}|${role.name}`);
    if (new Set(keys).size !== keys.length) throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
    const renamed = state.roles.map((role) => {
      const name = next.get(role.id);
      return name === undefined ? role : { ...role, name };
    });
    state.roles.splice(0, state.roles.length, ...renamed);
    return renames.filter((r) => state.roles.some((role) => role.id === r.id)).length;
  };
}

/** Prisma's P2003 through the pg driver adapter, the shape the save matches. */
export function foreignKeyViolation(index: string): Error {
  return Object.assign(new Error(`Foreign key constraint violated on the constraint: \`${index}\``), {
    code: 'P2003',
    meta: { driverAdapterError: { cause: { kind: 'ForeignKeyConstraintViolation', constraint: { index } } } },
  });
}

const keyOf = (k: Key): string => `${k.userId}|${k.roleName}|${k.scope}`;

function matches(value: string | null, filter: RoleWhere['clientId'] | RoleWhere['name']): boolean {
  if (filter === undefined) return true;
  if (value === null) return false;
  if (typeof filter === 'string') return value === filter;
  if ('in' in filter) return filter.in.includes(value);
  return value.toLowerCase() === filter.equals.toLowerCase();
}

/**
 * `rows` is the five-model fake over the same `state`: a chain transaction
 * writes its memberships and links through it (the network save, FUT-8305),
 * the way one Prisma transaction client carries every model. Without it a
 * chain transaction can only move `org:` grants.
 *
 * `users`, when given, is the `users` table: a membership or a grant a chain
 * transaction inserts for anyone else fails on its user key the way Postgres
 * does through the driver adapter (P2003, FUT-8306), and so does a link on a
 * membership that is gone (its membership key).
 */
export function stateChainDb(
  state: FakeRbacState,
  rows?: RbacDb,
  users?: (userId: string) => boolean,
  /** `rename`: bind the set-based `renameRoles` and roll the role rows back with the rest. */
  options: { rename?: boolean } = {},
): StateChain {
  const owners = new Map<string, string | null>();
  const levelOf = (r: FakeRbacState['roles'][number]): Level => (r.level as Level | undefined) ?? 'every_store';
  const levels: StateChain['levels'] = {
    get: (id) => {
      const row = state.roles.find((r) => r.id === id);
      return row ? levelOf(row) : undefined;
    },
    set: (id, level) => {
      const row = state.roles.find((r) => r.id === id);
      if (row) row.level = level;
    },
  };
  const roleRow = (r: FakeRbacState['roles'][number]) => ({
    id: r.id,
    clientId: r.clientId,
    name: r.name,
    description: r.description,
    permissions: r.permissions,
    level: levelOf(r),
  });
  const refuseStrangers = (data: readonly { userId: string }[], index: string): void => {
    if (users && data.some((row) => !users(row.userId))) throw foreignKeyViolation(index);
  };
  const checkedMemberships = <M extends { createManyAndReturn: (args: never) => unknown }>(membership: M): M => ({
    ...membership,
    createManyAndReturn: ((args: { data: { userId: string }[] }) => {
      refuseStrangers(args.data, 'memberships_user_id_fkey');
      return (membership.createManyAndReturn as (a: typeof args) => unknown)(args);
    }) as M['createManyAndReturn'],
  });
  // The link's membership key, enforced with the user keys: a link on a deleted membership fails.
  const checkedLinks = <L extends { createMany: (args: never) => unknown }>(links: L): L => ({
    ...links,
    createMany: ((args: { data: { membershipId: string }[] }) => {
      if (users && args.data.some((row) => !state.memberships.some((m) => m.id === row.membershipId))) {
        throw foreignKeyViolation('membership_roles_membership_id_fkey');
      }
      return (links.createMany as (a: typeof args) => unknown)(args);
    }) as L['createMany'],
  });
  const assignmentRow = (a: Key) => ({
    userId: a.userId,
    roleName: a.roleName,
    scope: a.scope,
    roleClientId: owners.get(keyOf(a)) ?? null,
  });
  const assignmentMatches = (a: Key, where: AssignmentWhere): boolean =>
    (where.userId === undefined || a.userId === where.userId) &&
    (where.roleName === undefined || where.roleName.in.includes(a.roleName)) &&
    (where.roleClientId === undefined || (owners.get(keyOf(a)) ?? null) === where.roleClientId) &&
    (where.scope === undefined ||
      ('in' in where.scope ? where.scope.in.includes(a.scope) : a.scope.startsWith(where.scope.startsWith)));

  const db: RbacChainDb = {
    role: {
      findMany: async ({ where }: { where: RoleWhere }) =>
        state.roles
          .filter(
            (r) =>
              r.archivedAt === null &&
              (where.id === undefined || (typeof where.id === 'string' ? r.id === where.id : where.id.in.includes(r.id))) &&
              matches(r.clientId, where.clientId) &&
              matches(r.name, where.name),
          )
          .map(roleRow),
    },
    roleAssignment: {
      findMany: async ({ where }: { where: AssignmentWhere }) =>
        state.roleAssignments.filter((a) => assignmentMatches(a, where)).map(assignmentRow),
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { userId_roleName_scope: Key };
        create: Key & { roleClientId: string | null };
        update: { roleClientId: string | null };
      }) => {
        const key = where.userId_roleName_scope;
        const found = state.roleAssignments.find((a) => keyOf(a) === keyOf(key));
        if (!found) {
          state.roleAssignments.push({ id: `ra-${state.roleAssignments.length + 1}`, ...key });
          owners.set(keyOf(key), create.roleClientId);
        } else {
          owners.set(keyOf(key), update.roleClientId);
        }
        return assignmentRow(key);
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { roleName: string; scope: { in: string[] } };
        data: { roleClientId: string | null };
      }) => {
        const hits = state.roleAssignments.filter((a) => a.roleName === where.roleName && where.scope.in.includes(a.scope));
        for (const hit of hits) owners.set(keyOf(hit), data.roleClientId);
        return { count: hits.length };
      },
      createMany: async ({ data }: { data: (Key & { roleClientId: string | null })[] }) => {
        refuseStrangers(data, 'role_assignments_user_id_fkey');
        const fresh = data.filter((row) => !state.roleAssignments.some((a) => keyOf(a) === keyOf(row)));
        for (const row of fresh) {
          state.roleAssignments.push({
            id: `ra-${state.roleAssignments.length + 1}`,
            userId: row.userId,
            roleName: row.roleName,
            scope: row.scope,
          });
          owners.set(keyOf(row), row.roleClientId);
        }
        return { count: fresh.length };
      },
      deleteMany: async ({ where }: { where: { OR: Key[] } }) => {
        const doomed = new Set(where.OR.map(keyOf));
        const before = state.roleAssignments.length;
        state.roleAssignments = state.roleAssignments.filter((a) => !doomed.has(keyOf(a)));
        for (const key of doomed) owners.delete(key);
        return { count: before - state.roleAssignments.length };
      },
    },
    // Rolls the rows it writes back when `fn` throws, as Postgres does.
    $transaction: async (fn) => {
      const before = new Map(owners);
      const [memberships, membershipRoles, roleAssignments] = [[...state.memberships], [...state.membershipRoles], [...state.roleAssignments]];
      // Role rows roll back only in the role-move worlds: elsewhere a role edit
      // stands for another transaction's commit, which a rollback never undoes.
      const roles = options.rename ? state.roles.map((role) => ({ ...role })) : state.roles;
      try {
        if (!rows) return await fn({ ...NO_ROWS, roleAssignment: db.roleAssignment });
        return await rows.$transaction((tx) =>
          fn({
            ...tx,
            membership: checkedMemberships(tx.membership),
            membershipRole: checkedLinks(tx.membershipRole),
            roleAssignment: db.roleAssignment,
            chainReads,
            ...(options.rename ? { renameRoles: renameRoles(state) } : {}),
          }),
        );
      } catch (error) {
        owners.clear();
        for (const [key, owner] of before) owners.set(key, owner);
        Object.assign(state, { memberships, membershipRoles, roleAssignments, roles });
        throw error;
      }
    },
    membershipRole: {
      // Both reads of links: the joined one (the engine, the role writes) and the flat one (the network team).
      findMany: (async ({ where, select }: { where: LinkWhere; select: object }) =>
        state.membershipRoles.flatMap((link): object[] => {
          const membership = state.memberships.find((m) => m.id === link.membershipId);
          const role = state.roles.find((r) => r.id === link.roleId);
          if (!membership || !role) return [];
          const wanted =
            'roleId' in where
              ? link.roleId === where.roleId
              : 'userId' in where.membership
                ? membership.userId === where.membership.userId
                : where.membership.clientId.in.includes(membership.clientId) &&
                  (!('role' in where) || (role.archivedAt ?? null) === where.role.archivedAt);
          if (!wanted) return [];
          if ('membershipId' in select) return [{ membershipId: link.membershipId, roleId: link.roleId }];
          return [
            {
              membership: { userId: membership.userId, clientId: membership.clientId, active: membership.active },
              role: { ...roleRow(role), archivedAt: role.archivedAt },
            },
          ];
        })) as never,
    },
  };
  // The chain's reads through a transaction: the same rows, through the root
  // delegates as built (a test's spy on `db` sees only the root's own reads),
  // each recorded in `txReads`.
  const txReads: StateChain['txReads'] = [];
  const throughTx = <M extends 'role' | 'roleAssignment' | 'membershipRole'>(model: M): RbacChainDb[M] => {
    const findMany = db[model].findMany.bind(db[model]) as (args: unknown) => Promise<unknown>;
    return {
      ...db[model],
      findMany: ((args: unknown) => {
        txReads.push({ op: `${model}.findMany`, args });
        return findMany(args);
      }) as never,
    };
  };
  const chainReads: RbacChainReads = {
    role: throughTx('role'),
    roleAssignment: throughTx('roleAssignment'),
    membershipRole: throughTx('membershipRole'),
  };
  return { db, levels, owners, ownerOf: (key) => owners.get(keyOf(key)), txReads };
}

/**
 * The contract's tree. R is a network root: group G holds stores S1 and S2,
 * store S3 sits straight under R. Q is ANOTHER network with store T1. Z is a
 * standalone store (its own root).
 */
const PARENTS: Record<string, string> = {
  S1: 'org:G',
  S2: 'org:G',
  S3: 'org:R',
  G: 'org:R',
  'org:G': 'org:R',
  T1: 'org:Q',
};

export const scopeParent = (scope: string): string | null => PARENTS[scope] ?? null;
