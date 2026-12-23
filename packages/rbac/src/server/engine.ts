import { createRbac, type Rbac } from '../core/engine';
import type { AuthzContext, RoleAssignment } from '../core/types';

import { GLOBAL_SCOPE, type RbacServerConfig } from './context';
import {
  MEMBERSHIP_ROLE_SELECT,
  RESOURCE_ASSIGNMENT_GRANT_SELECT,
  type RbacDbProvider,
} from './db';
import { chainMembershipAssignments, chainOrgAssignments } from './chain-grants';
import { activeResourceIds, type RbacMembershipGrant, type RbacSubjectGrants } from './grants';
import { parseRolePermissions, tenantRoleKey } from './permissions-format';
import type { ChainDeps } from './role-chain';

/**
 * The DB-backed engine wiring (12-13) — ported from the origin host's
 * `lib/rbac/rbac.ts`, with every origin-host domain name turned into config.
 * The resolver reads ONLY the tables this package owns, which is what lets it
 * live here rather than in every host.
 */

/** Whether a scope key is an org scope (`'org:<id>'`). */
/** The chain deps of a config whose `levels` port is bound, else null. */
function levelDeps(config: SubjectConfig): ChainDeps | null {
  if (!config.levels) return null;
  return {
    chainDb: config.levels.db,
    ...(config.scopeParent ? { scopeParent: config.scopeParent } : {}),
    ...(config.warmScope ? { warmScope: config.warmScope } : {}),
  };
}

export function isOrgScope(scope: string): boolean {
  return scope.startsWith('org:');
}

/** Whether a scope is a LEAF tenant (not GLOBAL, not an org chain). */
export function isTenantScope(scope: string): boolean {
  return scope !== GLOBAL_SCOPE && !isOrgScope(scope);
}

/**
 * Load the LIVE tenant roles matching the `(clientId, name)` pairs, keyed by
 * {@link tenantRoleKey}. `archivedAt: null` is SECURITY-CRITICAL: a
 * soft-deleted custom role must NOT grant at runtime — excluding it makes an
 * archived role resolve to zero permissions, exactly like a hard delete.
 */
export async function getTenantRolesByName(
  db: RbacDbProvider,
  requests: readonly { clientId: string; name: string }[],
): Promise<Map<string, readonly string[] | '*'>> {
  const resolved = new Map<string, readonly string[] | '*'>();
  if (requests.length === 0) return resolved;

  const clientIds = [...new Set(requests.map((r) => r.clientId))];
  const names = [...new Set(requests.map((r) => r.name))];
  const wanted = new Set(requests.map((r) => tenantRoleKey(r.clientId, r.name)));

  const client = await db();
  const rows = await client.role.findMany({
    where: { clientId: { in: clientIds }, name: { in: names }, archivedAt: null },
    select: {
      id: true,
      clientId: true,
      name: true,
      permissions: true,
      description: true,
      kind: true,
      locked: true,
    },
  });

  for (const row of rows) {
    // A template row (clientId NULL) is never a per-tenant override.
    if (row.clientId === null) continue;
    const key = tenantRoleKey(row.clientId, row.name);
    if (wanted.has(key)) resolved.set(key, parseRolePermissions(row.permissions));
  }
  return resolved;
}

/**
 * Resolve a DB user id to its role assignments. Two sources, unioned:
 *
 *   - `Membership` rows and their `membership_roles` n:m join — the
 *     authoritative per-tenant source: every role a membership holds becomes
 *     `{ role, scope: clientId, permissions }` with the role's DB permissions
 *     attached INLINE, so tenant permissions derive entirely from `Role` rows.
 *     Only ACTIVE memberships grant — the soft "Desativar" really revokes.
 *   - `RoleAssignment` rows — platform/GLOBAL grants, `org:` grants, and the
 *     roster's additive tenant custom-role grants. A tenant-scoped grant at an
 *     explicitly soft-disabled membership's tenant is NOT honored.
 */
/** What reading a subject's grants needs: the seam, and the chain when levels are on. */
type SubjectConfig = Pick<RbacServerConfig, 'db' | 'scopeParent' | 'warmScope' | 'levels'>;

async function resolveAssignments(
  config: SubjectConfig,
  actorId: string,
): Promise<RoleAssignment[]> {
  return (await resolveSubject(config, actorId)).assignments;
}

/** {@link resolveAssignments}, with the memberships it read beside it. */
async function resolveSubject(
  config: SubjectConfig,
  actorId: string,
): Promise<{ assignments: RoleAssignment[]; memberships: RbacMembershipGrant[] }> {
  const client = await config.db();
  const [memberships, joinRows, roleAssignments] = await Promise.all([
    client.membership.findMany({
      where: { userId: actorId },
      select: { id: true, userId: true, clientId: true, role: true, active: true, createdAt: true },
    }),
    // The joined roles of the actor's memberships; each role's permission
    // string is read inline from its Role row below (one batched read).
    client.membershipRole.findMany({
      where: { membership: { userId: actorId } },
      select: MEMBERSHIP_ROLE_SELECT,
    }),
    client.roleAssignment.findMany({
      where: { userId: actorId },
      select: { userId: true, roleName: true, scope: true },
    }),
  ]);

  const activeTenants = new Set(
    memberships.filter((m) => m.active).map((m) => m.clientId),
  );

  const wantedRoles = joinRows
    .filter((row) => activeTenants.has(row.membership.clientId))
    .map((row) => ({ clientId: row.membership.clientId, name: row.role.name }));
  const tenantRoles = await getTenantRolesByName(config.db, wantedRoles);

  const fromMemberships: RoleAssignment[] = joinRows
    .filter((row) => activeTenants.has(row.membership.clientId))
    .flatMap((row) => {
      const permissions = tenantRoles.get(
        tenantRoleKey(row.membership.clientId, row.role.name),
      );
      // A join row whose Role is archived resolves to nothing — deny-by-default.
      if (permissions === undefined) return [];
      return [{ role: row.role.name, scope: row.membership.clientId, permissions }];
    });

  // Grants at an EXPLICITLY disabled membership's tenant are not honored;
  // assignment-only grants (no membership row at all) stay honored.
  const disabledTenants = new Set(
    memberships.filter((m) => !m.active).map((m) => m.clientId),
  );
  const honored = roleAssignments.filter((r) => !disabledTenants.has(r.scope));
  const tenantScoped = honored.filter((r) => isTenantScope(r.scope));
  const assignmentRoles = await getTenantRolesByName(
    config.db,
    tenantScoped.map((r) => ({ clientId: r.scope, name: r.roleName })),
  );
  const fromAssignments: RoleAssignment[] = honored.map((r) => {
    const permissions = assignmentRoles.get(tenantRoleKey(r.scope, r.roleName));
    return permissions === undefined
      ? { role: r.roleName, scope: r.scope }
      : { role: r.roleName, scope: r.scope, permissions };
  });
  const levels = levelDeps(config);
  if (levels) {
    const [chainMemberships, chainOrg] = await Promise.all([
      chainMembershipAssignments(levels, actorId, activeTenants),
      chainOrgAssignments(levels, actorId),
    ]);
    return {
      assignments: [...chainMemberships, ...fromAssignments.filter((a) => !isOrgScope(a.scope)), ...chainOrg],
      memberships: memberships.map((m) => ({ clientId: m.clientId, role: m.role, active: m.active })),
    };
  }
  return {
    assignments: [...fromMemberships, ...fromAssignments],
    memberships: memberships.map((m) => ({ clientId: m.clientId, role: m.role, active: m.active })),
  };
}

/** The tenant narrowing for the assignment relation: a bare tenant scope IS
 * the tenant id; GLOBAL and `org:` stay unfiltered (an org grant spans its
 * member tenants by design). */
function assignmentTenantFilter(scope: AuthzContext['scope']): { clientId?: string } {
  return typeof scope === 'string' && isTenantScope(scope) ? { clientId: scope } : {};
}

/**
 * The resource ids of `resourceType` the subject holds an ACTIVE claim on.
 * The temporal filter lives HERE, once: active = `validFrom <= now AND
 * (validTo IS NULL OR validTo > now)`, so a future-dated revocation keeps
 * granting until its scheduled instant.
 */
async function activeAssignmentIds(
  db: RbacDbProvider,
  subject: string,
  resourceType: string,
  tenantFilter: { clientId?: string },
  now: Date,
): Promise<string[]> {
  const client = await db();
  const rows = await client.resourceAssignment.findMany({
    where: {
      userId: subject,
      resourceType,
      validFrom: { lte: now },
      OR: [{ validTo: null }, { validTo: { gt: now } }],
      ...tenantFilter,
    },
    select: { resourceId: true },
  });
  return rows.map((row) => row.resourceId);
}

/**
 * Load a subject's grants in one batch: the role assignments
 * {@link resolveAssignments} reads, and every resource assignment not yet
 * ended. What a host's {@link RbacServerConfig.grants} port keeps.
 */
export async function loadSubjectGrants(
  config: SubjectConfig,
  subject: string,
  now: Date = new Date(),
): Promise<RbacSubjectGrants> {
  const client = await config.db();
  const [{ assignments, memberships }, rows] = await Promise.all([
    resolveSubject(config, subject),
    client.resourceAssignment.findMany({
      where: { userId: subject, OR: [{ validTo: null }, { validTo: { gt: now } }] },
      select: RESOURCE_ASSIGNMENT_GRANT_SELECT,
    }),
  ]);
  return {
    assignments,
    memberships,
    resources: rows.map((row) => ({
      resourceType: row.resourceType,
      resourceId: row.resourceId,
      clientId: row.clientId,
      validFrom: row.validFrom.toISOString(),
      validTo: row.validTo === null ? null : row.validTo.toISOString(),
    })),
  };
}

/** The direct resource ids, from the host's grants when it keeps them. */
async function directResourceIds(
  config: RbacServerConfig,
  subject: string,
  resourceType: string,
  tenantFilter: { clientId?: string },
): Promise<string[]> {
  const now = new Date();
  if (!config.grants) return activeAssignmentIds(config.db, subject, resourceType, tenantFilter, now);
  const grants = await config.grants.get(subject, () => loadSubjectGrants(config, subject, now));
  return activeResourceIds(grants, resourceType, tenantFilter, now);
}

/** Build the shared engine for a config — one per `createApiRbac` call. */
export function createDbEngine<P extends string>(config: RbacServerConfig<P>): Rbac<P> {
  const grants = config.grants;
  return createRbac<P>({
    permissions: config.catalog.permissions,
    roles: config.catalog.roleTemplates,
    resolver: grants
      ? async (actorId) =>
          [...(await grants.get(actorId, () => loadSubjectGrants(config, actorId))).assignments]
      : (actorId) => resolveAssignments(config, actorId),
    globalScope: GLOBAL_SCOPE,
    ...(config.scopeParent ? { scopeParent: config.scopeParent } : {}),
    ...(config.ownership ? { ownership: config.ownership } : {}),
    assignmentResolver: async (subject, resourceType, context) => {
      const tenantFilter = assignmentTenantFilter(context.scope);
      const direct = await directResourceIds(config, subject, resourceType, tenantFilter);
      if (!config.expandAssignments) return direct;
      return config.expandAssignments(direct, resourceType, context);
    },
  });
}
