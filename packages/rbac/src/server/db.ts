/**
 * The database seam (12-13) — the exact, narrow slice of a Prisma-shaped
 * client this surface reads and writes on the five models the package owns
 * (`prisma/rbac.prisma`). Structural on purpose, never generated: a real host
 * passes its Prisma client; a harness passes hand-written SQL, and the routes
 * cannot tell.
 *
 * Every argument type below is CLOSED — the union of the shapes this package's
 * own stores actually pass — so a non-Prisma implementation has a finite,
 * documented surface to satisfy instead of "all of Prisma".
 */

/** The columns every role read selects. */
export const ROLE_SELECT = {
  id: true,
  clientId: true,
  name: true,
  permissions: true,
  description: true,
  kind: true,
  locked: true,
} as const;

export interface RoleRow {
  id: string;
  clientId: string | null;
  name: string;
  /** The DB string: a JSON array of permission strings, or the literal '*'. */
  permissions: string;
  description: string | null;
  kind: string;
  locked: boolean;
}

/** The closed set of role filters the stores use. */
export interface RoleWhere {
  id?: string;
  clientId?: string | { in: string[] };
  name?: string | { in: string[]; mode?: undefined } | { contains: string; mode: 'insensitive' };
  kind?: { in: string[] };
  locked?: boolean;
  archivedAt?: null;
  /** Exact matches: a compare-and-set names the row as its own write left it. */
  description?: string | null;
  permissions?: string;
  level?: string;
  OR?: readonly {
    name?: { contains: string; mode: 'insensitive' };
    description?: { contains: string; mode: 'insensitive' };
  }[];
}

export interface RoleCreateData {
  id?: string;
  clientId: string;
  name: string;
  permissions: string;
  description: string | null;
  isTemplate: boolean;
  kind?: string;
  locked?: boolean;
  /**
   * `roles.level` (FUT-8301), written in the same statement as the row. The
   * package sends it only when the host binds the `levels` port, so a host
   * without the column never receives it.
   */
  level?: string;
}

export interface RoleUpdateData {
  /** Moves the row to another owner: a network made from a store takes its roles (R-P13, FUT-8308). */
  clientId?: string;
  name?: string;
  description?: string | null;
  permissions?: string;
  kind?: string;
  /**
   * `roles.level` (FUT-8301), written in the same statement as the row. The
   * package sends it only when the host binds the `levels` port, so a host
   * without the column never receives it.
   */
  level?: string;
  /** Set by the archive write (the soft delete); never cleared here. */
  archivedAt?: Date;
}

export type RoleOrderBy = { name: 'asc' | 'desc' } | { createdAt: 'asc' | 'desc' };

export interface RoleDelegate {
  findMany(args: {
    where: RoleWhere;
    orderBy?: RoleOrderBy;
    skip?: number;
    take?: number;
    select: typeof ROLE_SELECT;
  }): Promise<RoleRow[]>;
  findFirst(args: { where: RoleWhere; select: typeof ROLE_SELECT }): Promise<RoleRow | null>;
  count(args: { where: RoleWhere }): Promise<number>;
  create(args: { data: RoleCreateData; select: typeof ROLE_SELECT }): Promise<RoleRow>;
  createMany(args: {
    data: RoleCreateData[];
    skipDuplicates: boolean;
  }): Promise<{ count: number }>;
  upsert(args: {
    where: { clientId_name: { clientId: string; name: string } };
    create: RoleCreateData;
    update: RoleUpdateData;
    select: typeof ROLE_SELECT;
  }): Promise<RoleRow>;
  updateMany(args: { where: RoleWhere; data: RoleUpdateData }): Promise<{ count: number }>;
  deleteMany(args: { where: RoleWhere }): Promise<{ count: number }>;
}

/** The columns every membership read selects. */
export const MEMBERSHIP_SELECT = {
  id: true,
  userId: true,
  clientId: true,
  role: true,
  active: true,
  createdAt: true,
} as const;

export interface MembershipRow {
  id: string;
  userId: string;
  clientId: string;
  role: string;
  active: boolean;
  createdAt: Date;
}

export interface MembershipWhere {
  clientId?: string | { in: string[] };
  userId?: string | { in: string[] };
  role?: string | { not: string } | { in: string[] };
  active?: boolean;
  AND?: readonly MembershipWhere[];
  OR?: readonly MembershipWhere[];
}

export type MembershipOrderBy =
  | { createdAt: 'asc' | 'desc' }
  | { role: 'asc' | 'desc' };

export interface MembershipDelegate {
  findUnique(args: {
    where: { userId_clientId: { userId: string; clientId: string } };
    select: typeof MEMBERSHIP_SELECT;
  }): Promise<MembershipRow | null>;
  findMany(args: {
    where: MembershipWhere;
    orderBy?: MembershipOrderBy;
    skip?: number;
    take?: number;
    select: typeof MEMBERSHIP_SELECT;
  }): Promise<MembershipRow[]>;
  count(args: { where: MembershipWhere }): Promise<number>;
  update(args: {
    where: { id: string };
    data: { role: string };
    select: typeof MEMBERSHIP_SELECT;
  }): Promise<MembershipRow>;
  updateMany(args: {
    where: { userId: string; clientId: string; role?: { notIn: string[] } };
    data: { active: boolean };
  }): Promise<{ count: number }>;
  deleteMany(args: { where: { userId: string; clientId: string } }): Promise<{ count: number }>;
  /**
   * The network save's enrolment (FUT-8305): one statement for every (person,
   * store) pair a store access needs a membership for. `skipDuplicates`, so a
   * pair enrolled since the save read is left as it is.
   */
  createMany(args: {
    data: { userId: string; clientId: string; role: string; active: boolean }[];
    skipDuplicates: boolean;
  }): Promise<{ count: number }>;
  /**
   * The same enrolment answering the rows it created (FUT-8306), so the link
   * write that follows needs no read of them. A pair skipped as a duplicate is
   * not in the answer.
   */
  createManyAndReturn(args: {
    data: { userId: string; clientId: string; role: string; active: boolean }[];
    skipDuplicates: boolean;
    select: typeof MEMBERSHIP_SELECT;
  }): Promise<MembershipRow[]>;
}

/** The joined columns every membership-role read selects. */
export const MEMBERSHIP_ROLE_SELECT = {
  membership: { select: { userId: true, clientId: true, role: true } },
  role: { select: { id: true, name: true, kind: true } },
} as const;

export interface MembershipRoleRow {
  membership: { userId: string; clientId: string; role: string };
  /**
   * `kind` tells a tenant's own role from the system role of the same name.
   * Prisma always answers it. It is optional for a binding written by hand
   * before it existed: without it, a role named like the member's tier is
   * read as that tier.
   */
  role: { id: string; name: string; kind?: string };
}

export interface MembershipRoleWhere {
  membershipId?: string;
  roleId?: string;
  membership?: { userId?: string; clientId?: string | { in: string[] } };
  /** A store's write names one owner; the network save names the store or its root. */
  role?: { clientId: string | { in: string[] }; name: string };
  /** The network save's revokes, one statement for all of them (FUT-8305). */
  OR?: readonly MembershipRoleWhere[];
}

export interface MembershipRoleDelegate {
  findMany(args: {
    where: MembershipRoleWhere;
    select: typeof MEMBERSHIP_ROLE_SELECT;
  }): Promise<MembershipRoleRow[]>;
  createMany(args: {
    data: { membershipId: string; roleId: string }[];
    skipDuplicates: boolean;
  }): Promise<{ count: number }>;
  deleteMany(args: { where: MembershipRoleWhere }): Promise<{ count: number }>;
}

export const ROLE_ASSIGNMENT_SELECT = {
  userId: true,
  roleName: true,
  scope: true,
} as const;

export interface RoleAssignmentRow {
  userId: string;
  roleName: string;
  scope: string;
}

export interface RoleAssignmentWhere {
  userId?: string;
  scope?: string;
  roleName?: { in: string[] };
}

export interface RoleAssignmentDelegate {
  findMany(args: {
    where: RoleAssignmentWhere;
    select: typeof ROLE_ASSIGNMENT_SELECT;
  }): Promise<RoleAssignmentRow[]>;
  deleteMany(args: { where: { userId: string; scope: string } }): Promise<{ count: number }>;
}

export interface ResourceAssignmentWhere {
  userId: string;
  resourceType: string;
  validFrom: { lte: Date };
  OR: readonly [{ validTo: null }, { validTo: { gt: Date } }];
  clientId?: string;
}

/** Every assignment of a subject not yet ended, for the grants port's load (`./grants`). */
export interface ResourceAssignmentGrantsWhere {
  userId: string;
  OR: readonly [{ validTo: null }, { validTo: { gt: Date } }];
}

export const RESOURCE_ASSIGNMENT_GRANT_SELECT = {
  resourceType: true,
  resourceId: true,
  clientId: true,
  validFrom: true,
  validTo: true,
} as const;

interface ResourceAssignmentGrantRow {
  resourceType: string;
  resourceId: string;
  clientId: string | null;
  validFrom: Date;
  validTo: Date | null;
}

export interface ResourceAssignmentDelegate {
  findMany(args: {
    where: ResourceAssignmentWhere;
    select: { resourceId: true };
  }): Promise<{ resourceId: string }[]>;
  findMany(args: {
    where: ResourceAssignmentGrantsWhere;
    select: typeof RESOURCE_ASSIGNMENT_GRANT_SELECT;
  }): Promise<ResourceAssignmentGrantRow[]>;
}

/** The model delegates — what both a live client and a transaction expose. */
export interface RbacDbClient {
  role: RoleDelegate;
  membership: MembershipDelegate;
  membershipRole: MembershipRoleDelegate;
  roleAssignment: RoleAssignmentDelegate;
  resourceAssignment: ResourceAssignmentDelegate;
}

/**
 * The full seam: delegates plus interactive transactions. Prisma's own
 * `$transaction(fn)` satisfies this structurally — its transaction client
 * carries the same delegates.
 *
 * `options` is passed only when a write asks for something other than the
 * database's default, which today is a host's own `roleGrantCheck`. A binding
 * written by hand must forward it: one that takes `fn` alone still type-checks
 * and runs that check at the default level.
 */
export interface RbacDb extends RbacDbClient {
  $transaction<T>(
    fn: (tx: RbacDbClient) => Promise<T>,
    options?: RbacTransactionOptions,
  ): Promise<T>;
}

/** The slice of Prisma's interactive-transaction options the package names. */
export interface RbacTransactionOptions {
  isolationLevel?: 'ReadCommitted' | 'RepeatableRead' | 'Serializable';
}

/** Deferred so hosts with an async client bootstrap can pass it directly. */
export type RbacDbProvider = () => Promise<RbacDb>;

/** The user keys whose violation means "this person does not exist" (FUT-8306). */
const USER_FOREIGN_KEYS: ReadonlySet<string> = new Set(['memberships_user_id_fkey', 'role_assignments_user_id_fkey']);

/** The constraint a Prisma foreign-key violation (P2003, through the driver adapter) names, else null. */
function violatedForeignKey(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || (error as { code?: string }).code !== 'P2003') return null;
  const meta = (error as { meta?: { driverAdapterError?: { cause?: { constraint?: { index?: unknown } } } } }).meta;
  const index = meta?.driverAdapterError?.cause?.constraint?.index;
  return typeof index === 'string' ? index : null;
}

/**
 * Whether an error is Prisma's foreign-key violation (P2003) on a user key of a
 * membership or a role assignment: the write's own check that a person exists.
 * Any other key, or any other error, is not it, and still reaches the caller.
 */
export function isUserForeignKeyViolation(error: unknown): boolean {
  const index = violatedForeignKey(error);
  return index !== null && USER_FOREIGN_KEYS.has(index);
}

/**
 * Whether an error is the link's membership key failing: a membership the
 * save read was deleted before its link was written (FUT-8306, 409).
 */
export function isLinkMembershipViolation(error: unknown): boolean {
  return violatedForeignKey(error) === 'membership_roles_membership_id_fkey';
}

/** Whether an error is Prisma's unique violation (P2002) — the 409 signal. */
export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: string }).code === 'P2002'
  );
}
