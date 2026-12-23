/**
 * The chain seam (FUT-8301): the slice of a Prisma-shaped client the role
 * levels read and write, beside the five-model seam in `./db`. Separate and
 * OPTIONAL on purpose: it names two columns (`roles.level`,
 * `role_assignments.role_client_id`) that only a host running role levels has,
 * so a host without them never has to satisfy it and keeps compiling. Closed,
 * like `./db`: every shape below is one this package passes.
 */

/** The columns every chain read of a role selects. */
export const CHAIN_ROLE_SELECT = {
  id: true,
  clientId: true,
  name: true,
  permissions: true,
  level: true,
} as const;

export interface ChainRoleRow {
  id: string;
  clientId: string | null;
  name: string;
  /** The DB string: a JSON array of permission strings, or the literal '*'. */
  permissions: string;
  /** `every_store` | `management` | `one_store`; any other value grants nothing. */
  level: string;
}

export interface ChainRoleWhere {
  id?: string;
  clientId?: string | { in: string[] };
  name?: string | { in: string[] } | { equals: string; mode: 'insensitive' };
  archivedAt: null;
}

export interface ChainRoleDelegate {
  findMany(args: { where: ChainRoleWhere; select: typeof CHAIN_ROLE_SELECT }): Promise<ChainRoleRow[]>;
  updateMany(args: {
    where: { id: string; archivedAt: null };
    data: { level: string };
  }): Promise<{ count: number }>;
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
  scope?: { startsWith: 'org:' };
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
    where: ChainAssignmentKey;
    data: { roleClientId: string | null };
  }): Promise<{ count: number }>;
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

export interface ChainMembershipRoleDelegate {
  findMany(args: {
    where: { membership: { userId: string } } | { roleId: string };
    select: typeof CHAIN_MEMBERSHIP_ROLE_SELECT;
  }): Promise<ChainMembershipRoleRow[]>;
}

/** The chain delegates. A host's Prisma client satisfies it once it has the columns. */
export interface RbacChainDb {
  role: ChainRoleDelegate;
  roleAssignment: ChainAssignmentDelegate;
  membershipRole: ChainMembershipRoleDelegate;
}

/** Deferred like `RbacDbProvider`. */
export type RbacChainDbProvider = () => Promise<RbacChainDb>;
