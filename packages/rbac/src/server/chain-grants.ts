/**
 * The read side of role levels (FUT-8301): what a subject's stored roles grant
 * once the chain seam is bound. Two reads, one rule each:
 *
 * - An `org:` grant reads the role its `roleClientId` names. Set and found, the
 *   role's stored permissions apply where its level exists at the place (a
 *   `one_store` role at an `org:` scope grants nothing). Set and gone (archived
 *   or deleted), it grants nothing: no template fallback. Null, it is a legacy
 *   grant and reads as before, by the template name.
 * - A membership's role grants at that store when the store owns it (any level
 *   but `management`), or when an ancestor of the store owns it and it is an
 *   `every_store` role. An archived role grants nothing.
 *
 * Who writes `roleClientId` is {@link ./role-chain}; this file only reads it.
 */
import type { RoleAssignment } from '../core/types';
import { isRoleLevel, levelFitsPlace, placeWithin } from '../role-levels';

import {
  CHAIN_ASSIGNMENT_SELECT,
  CHAIN_MEMBERSHIP_ROLE_SELECT,
  CHAIN_ROLE_SELECT,
  type ChainMembershipRoleRow,
  type ChainRoleRow,
} from './chain-db';
import { parseRolePermissions } from './permissions-format';
import { chainPlace, chainRootOf, type ChainDeps } from './role-chain';

const NOTHING: readonly string[] = [];

/**
 * The root of each scope, every chain walked at once (each walk warms its own
 * edges). A cold edge stops its walk early: the root then reads as the place
 * itself, which only narrows what a grant may name (deny-safe).
 */
export async function chainRootsOf(scopes: Iterable<string>, deps: ChainDeps): Promise<Map<string, string>> {
  const unique = [...new Set(scopes)];
  const roots = await Promise.all(unique.map((scope) => chainRootOf(scope, deps)));
  return new Map(unique.map((scope, index) => [scope, roots[index] as string]));
}

/**
 * What an `org:` grant's stored role gives at its scope. The stored owner must
 * be the scope's own place or its network root (R2-2 resolves nowhere else):
 * an owner outside the chain (another network's root, a store) grants nothing,
 * whatever wrote it.
 */
function orgGrantPermissions(
  role: ChainRoleRow | undefined,
  scope: string,
  root: string | undefined,
): readonly string[] | '*' {
  if (role === undefined || !isRoleLevel(role.level)) return NOTHING;
  const place = chainPlace(scope);
  const owners = new Set([place, chainPlace(root ?? scope)]);
  if (!owners.has(role.clientId)) return NOTHING;
  return levelFitsPlace(role.level, { isLeaf: false, ownerIsPlace: role.clientId === place })
    ? parseRolePermissions(role.permissions)
    : NOTHING;
}

/** The subject's `org:` grants, read through `roleClientId`. */
export async function chainOrgAssignments(deps: ChainDeps, actorId: string): Promise<RoleAssignment[]> {
  const client = await deps.chainDb();
  const grants = await client.roleAssignment.findMany({
    where: { userId: actorId, scope: { startsWith: 'org:' } },
    select: CHAIN_ASSIGNMENT_SELECT,
  });
  const owned = grants.filter((grant) => grant.roleClientId !== null);
  const [roots, roles] = await Promise.all([
    chainRootsOf(
      owned.map((grant) => grant.scope),
      deps,
    ),
    owned.length === 0
      ? Promise.resolve([])
      : client.role.findMany({
          where: {
            clientId: { in: [...new Set(owned.map((grant) => grant.roleClientId as string))] },
            name: { in: [...new Set(owned.map((grant) => grant.roleName))] },
            archivedAt: null,
          },
          select: CHAIN_ROLE_SELECT,
        }),
  ]);
  return grants.map((grant) => {
    if (grant.roleClientId === null) return { role: grant.roleName, scope: grant.scope };
    const role = roles.find((row) => row.clientId === grant.roleClientId && row.name === grant.roleName);
    const permissions = orgGrantPermissions(role, grant.scope, roots.get(grant.scope));
    return { role: grant.roleName, scope: grant.scope, permissions };
  });
}

function membershipRoleGrants(row: ChainMembershipRoleRow, deps: ChainDeps): boolean {
  const { role, membership } = row;
  if (role.archivedAt !== null || role.clientId === null || !isRoleLevel(role.level)) return false;
  if (role.clientId === membership.clientId) return role.level !== 'management';
  if (role.level !== 'every_store' || !deps.scopeParent) return false;
  return placeWithin(membership.clientId, `org:${role.clientId}`, deps.scopeParent);
}

/**
 * The roles of the subject's ACTIVE memberships, each judged by where its owner
 * sits. Each store is warmed before its chain is walked.
 */
export async function chainMembershipAssignments(
  deps: ChainDeps,
  actorId: string,
  activeTenants: ReadonlySet<string>,
): Promise<RoleAssignment[]> {
  const client = await deps.chainDb();
  const rows = (
    await client.membershipRole.findMany({
      where: { membership: { userId: actorId } },
      select: CHAIN_MEMBERSHIP_ROLE_SELECT,
    })
  ).filter((row) => row.membership.active && activeTenants.has(row.membership.clientId));
  // Walking to the root warms every edge `placeWithin` reads below.
  for (const store of new Set(rows.map((row) => row.membership.clientId))) await chainRootOf(store, deps);
  return rows
    .filter((row) => membershipRoleGrants(row, deps))
    .map((row) => ({
      role: row.role.name,
      scope: row.membership.clientId,
      permissions: parseRolePermissions(row.role.permissions),
    }));
}
