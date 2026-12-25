/**
 * The chain seam (FUT-8301): the slice of a Prisma-shaped client the role
 * levels read and write, beside the five-model seam in `./db`. Separate and
 * OPTIONAL on purpose: it names two columns (`roles.level`,
 * `role_assignments.role_client_id`) that only a host running role levels has,
 * so a host without them never has to satisfy it and keeps compiling. Closed,
 * like `./db`: every shape below is one this package passes.
 */

import type { MembershipDelegate, MembershipRoleDelegate, RbacTransactionOptions, RoleDelegate } from './db';

/** The columns every chain read of a role selects. */
export const CHAIN_ROLE_SELECT = {
  id: true,
  clientId: true,
  name: true,
  description: true,
  permissions: true,
  level: true,
} as const;

export interface ChainRoleRow {
  id: string;
  clientId: string | null;
  name: string;
  /** Read so a failed rename can be undone whole (R3-code-1). */
  description: string | null;
  /** The DB string: a JSON array of permission strings, or the literal '*'. */
  permissions: string;
  /** `every_store` | `management` | `one_store`; any other value grants nothing. */
  level: string;
}

export interface ChainRoleWhere {
  /** One role, or the roles a read of links named (the network team's holdings, FUT-8306). */
  id?: string | { in: string[] };
  clientId?: string | { in: string[] };
  name?: string | { in: string[] } | { equals: string; mode: 'insensitive' };
  archivedAt: null;
}

export interface ChainRoleDelegate {
  /** Read only: a role's level is written by the role write itself (`./db`). */
  findMany(args: { where: ChainRoleWhere; select: typeof CHAIN_ROLE_SELECT }): Promise<ChainRoleRow[]>;
}

export const CHAIN_ASSIGNMENT_SELECT = {
  userId: true,
  roleName: true,
  scope: true,
  roleClientId: true,
} as const;

export interface ChainAssignmentRow {
  userId: string;
  roleName: string;
  scope: string;
  roleClientId: string | null;
}

export interface ChainAssignmentKey {
  userId: string;
  roleName: string;
  scope: string;
}

export interface ChainAssignmentWhere {
  userId?: string;
  roleName?: { in: string[] };
  roleClientId?: string;
  /** `org:` grants anywhere, or the grants at a network's places (FUT-8305). */
  scope?: { startsWith: 'org:' } | { in: string[] };
}

export interface ChainAssignmentDelegate {
  findMany(args: {
    where: ChainAssignmentWhere;
    select: typeof CHAIN_ASSIGNMENT_SELECT;
  }): Promise<ChainAssignmentRow[]>;
  upsert(args: {
    where: { userId_roleName_scope: ChainAssignmentKey };
    create: ChainAssignmentKey & { roleClientId: string | null };
    update: { roleClientId: string | null };
    select: typeof CHAIN_ASSIGNMENT_SELECT;
  }): Promise<ChainAssignmentRow>;
  updateMany(args: {
    where: ChainAssignmentGroup;
    data: { roleClientId: string | null };
  }): Promise<{ count: number }>;
  /** The network save's grants, one statement (FUT-8305); a grant already there is left. */
  createMany(args: {
    data: (ChainAssignmentKey & { roleClientId: string | null })[];
    skipDuplicates: boolean;
  }): Promise<{ count: number }>;
  /** The network save's revokes, one statement (FUT-8305). */
  deleteMany(args: { where: { OR: ChainAssignmentKey[] } }): Promise<{ count: number }>;
}

/** The `org:` grants of one role name at some scopes: the unit a re-resolve moves in one statement. */
interface ChainAssignmentGroup {
  roleName: string;
  scope: { in: string[] };
}

/** A membership's link to a role, with what the chain needs of each side. */
export const CHAIN_MEMBERSHIP_ROLE_SELECT = {
  membership: { select: { userId: true, clientId: true, active: true } },
  role: { select: { ...CHAIN_ROLE_SELECT, archivedAt: true } },
} as const;

export interface ChainMembershipRoleRow {
  membership: { userId: string; clientId: string; active: boolean };
  role: ChainRoleRow & { archivedAt: Date | null };
}

/**
 * A link's two ids and nothing joined: the network team's holdings read
 * (FUT-8306). A nested select costs Prisma one statement per relation; this
 * one is one statement, the relation filter a join inside it.
 */
export const CHAIN_LINK_SELECT = { membershipId: true, roleId: true } as const;

interface ChainLinkRow {
  membershipId: string;
  roleId: string;
}

/**
 * A link's member and nothing of its role: a role's holders (C-P5, E-P1,
 * FUT-8315), where the role is already known. Two statements, not three.
 */
export const CHAIN_LINK_MEMBER_SELECT = { membership: CHAIN_MEMBERSHIP_ROLE_SELECT.membership } as const;

interface ChainLinkMemberRow {
  membership: ChainMembershipRoleRow['membership'];
}

type ChainLinkSelect =
  | typeof CHAIN_MEMBERSHIP_ROLE_SELECT
  | typeof CHAIN_LINK_SELECT
  | typeof CHAIN_LINK_MEMBER_SELECT;

/** What a read of links selects answers: the two ids, the member, or both joined sides. */
type ChainLinkRowOf<S extends ChainLinkSelect> = S extends typeof CHAIN_LINK_SELECT
  ? ChainLinkRow
  : S extends typeof CHAIN_MEMBERSHIP_ROLE_SELECT
    ? ChainMembershipRoleRow
    : ChainLinkMemberRow;

export interface ChainMembershipRoleDelegate {
  findMany<S extends ChainLinkSelect>(args: {
    where:
      | { membership: { userId: string } }
      | { roleId: string }
      | { membership: { clientId: { in: string[] } }; role: { archivedAt: null } };
    select: S;
  }): Promise<ChainLinkRowOf<S>[]>;
}

/** The chain delegates. A host's Prisma client satisfies it once it has the columns. */
export interface RbacChainDb {
  role: ChainRoleDelegate;
  roleAssignment: ChainAssignmentDelegate;
  membershipRole: ChainMembershipRoleDelegate;
  /**
   * Every statement of `fn` commits together or not at all: a re-resolve moves
   * all its grants or none. A Prisma client's interactive `$transaction` fits.
   *
   * `options` is passed only when a write asks for something other than the
   * database's default, which today is a host's own `roleGrantsCheck`
   * (FUT-8996). A binding written by hand must forward it: one that takes `fn`
   * alone still type-checks and runs that check at the default level.
   */
  $transaction<T>(fn: (tx: RbacChainTx) => Promise<T>, options?: RbacTransactionOptions): Promise<T>;
}

/**
 * What a chain transaction reads and writes through: the `org:` grants, and the
 * five-model rows the network save writes in the same act (FUT-8305). One
 * Prisma transaction client carries all of them.
 */
export interface RbacChainTx {
  roleAssignment: Pick<ChainAssignmentDelegate, 'findMany' | 'updateMany' | 'createMany' | 'deleteMany'>;
  role: Pick<RoleDelegate, 'findMany' | 'createMany' | 'updateMany'>;
  membership: Pick<MembershipDelegate, 'findMany' | 'createManyAndReturn'>;
  membershipRole: Pick<MembershipRoleDelegate, 'findMany' | 'createMany' | 'deleteMany'>;
  /**
   * The chain's own reads (`RbacChainDb`'s `role`, `roleAssignment` and
   * `membershipRole`) through THIS transaction (FUT-9038): the network save
   * reads who holds what in its one transaction with them. A Prisma
   * transaction client binds it as `{ role: tx.role, roleAssignment:
   * tx.roleAssignment, membershipRole: tx.membershipRole }`. Optional:
   * required only when `roleGrantsCheckIsolation` is set; a save without it
   * is refused before it reads or writes anything.
   */
  chainReads?: RbacChainReads;
  /**
   * Renames roles by id in ONE set-based statement (FUT-8308): a host binds it
   * to `UPDATE roles SET name = v.name FROM (VALUES (id, name), …) v WHERE
   * roles.id = v.id`, answering the rows it renamed. A store joining a network
   * renames its colliding roles in place with it, so their ids, links and every
   * host row keyed by the role id stay. Optional: a host without it gets the
   * join refused (`RbacRoleMoveError` `RENAME_NOT_BOUND`), never a partial one.
   */
  renameRoles?: (renames: readonly RbacRoleRename[]) => Promise<number>;
}

/** The chain delegates a transaction reads through, `RbacChainTx.chainReads`. */
export type RbacChainReads = Pick<RbacChainDb, 'role' | 'roleAssignment' | 'membershipRole'>;

/** One role's new name, for `RbacChainTx.renameRoles`. */
export interface RbacRoleRename {
  id: string;
  name: string;
}

/** Deferred like `RbacDbProvider`. */
export type RbacChainDbProvider = () => Promise<RbacChainDb>;
