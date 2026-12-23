import { createRbac, type Rbac } from '../core/engine';
import type { AuthzContext, RoleAssignment } from '../core/types';

import { GLOBAL_SCOPE, type RbacServerConfig } from './context';
import {
  MEMBERSHIP_ROLE_SELECT,
  RESOURCE_ASSIGNMENT_GRANT_SELECT,
  type RbacDbProvider,
} from './db';
import { CHAIN_ASSIGNMENT_SELECT, CHAIN_MEMBERSHIP_ROLE_SELECT } from './chain-db';
import { chainMembershipAssignments, chainOrgAssignments } from './chain-grants';
import { activeResourceIds, type RbacMembershipGrant, type RbacSubjectGrants } from './grants';
import { parseRolePermissions, tenantRoleKey } from './permissions-format';
import type { ChainDeps } from './role-chain';

/** What reading a subject's grants needs: the seam, and the chain when levels are on. */
type SubjectConfig = Pick<RbacServerConfig, 'db' | 'scopeParent' | 'warmScope' | 'levels'>;

interface SubjectGrants {
  assignments: RoleAssignment[];
  memberships: RbacMembershipGrant[];
}

/**
 * The DB-backed engine wiring (12-13) — ported from the origin host's
 * `lib/rbac/rbac.ts`, with every origin-host domain name turned into config.
 * The resolver reads ONLY the tables this package owns, which is what lets it
 * live here rather than in every host.
 */

/** The chain deps of a config whose `levels` port is bound, else null. */
function levelDeps(config: SubjectConfig): ChainDeps | null {
  if (!config.levels) return null;
  return {
    chainDb: config.levels.db,
    ...(config.scopeParent ? { scopeParent: config.scopeParent } : {}),
    ...(config.warmScope ? { warmScope: config.warmScope } : {}),
  };
}

/** Whether a scope key is an org scope (`'org:<id>'`). */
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
 *
 * With the `levels` port bound, both sources are read through the chain seam
 * instead (once, with `roles.level` and `role_assignments.role_client_id`),
 * and `./chain-grants` judges the membership roles and the `org:` grants.
 */
async function resolveAssignments(
  config: SubjectConfig,
  actorId: string,
): Promise<RoleAssignment[]> {
  return (await resolveSubject(config, actorId)).assignments;
}

/** {@link resolveAssignments}, with the memberships it read beside it. */
async function resolveSubject(config: SubjectConfig, actorId: string): Promise<SubjectGrants> {
  const levels = levelDeps(config);
  return levels ? resolveChainSubject(config, levels, actorId) : resolvePlainSubject(config, actorId);
}

interface SubjectMembership {
  clientId: string;
  role: string;
  active: boolean;
}

async function readMemberships(db: RbacDbProvider, actorId: string): Promise<SubjectMembership[]> {
  const client = await db();
  return client.membership.findMany({
    where: { userId: actorId },
    select: { id: true, userId: true, clientId: true, role: true, active: true, createdAt: true },
  });
}

function tenantsOf(memberships: readonly SubjectMembership[], active: boolean): Set<string> {
  return new Set(memberships.filter((m) => m.active === active).map((m) => m.clientId));
}

function membershipGrants(memberships: readonly SubjectMembership[]): RbacMembershipGrant[] {
  return memberships.map((m) => ({ clientId: m.clientId, role: m.role, active: m.active }));
}

/**
 * The subject's `RoleAssignment` rows, minus those at an EXPLICITLY disabled
 * membership's tenant; a tenant-scoped row reads its tenant's live role of
 * that name, any other reads the template.
 */
async function assignmentGrants(
  db: RbacDbProvider,
  rows: readonly { roleName: string; scope: string }[],
  disabledTenants: ReadonlySet<string>,
): Promise<RoleAssignment[]> {
  const honored = rows.filter((r) => !disabledTenants.has(r.scope));
  const assignmentRoles = await getTenantRolesByName(
    db,
    honored.filter((r) => isTenantScope(r.scope)).map((r) => ({ clientId: r.scope, name: r.roleName })),
  );
  return honored.map((r) => {
    const permissions = assignmentRoles.get(tenantRoleKey(r.scope, r.roleName));
    return permissions === undefined
      ? { role: r.roleName, scope: r.scope }
      : { role: r.roleName, scope: r.scope, permissions };
  });
}

/** The subject's grants with the `levels` port unbound: the five-model seam only. */
async function resolvePlainSubject(config: SubjectConfig, actorId: string): Promise<SubjectGrants> {
  const client = await config.db();
  const [memberships, joinRows, roleAssignments] = await Promise.all([
    readMemberships(config.db, actorId),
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
  const activeTenants = tenantsOf(memberships, true);
  const activeRows = joinRows.filter((row) => activeTenants.has(row.membership.clientId));
  const tenantRoles = await getTenantRolesByName(
    config.db,
    activeRows.map((row) => ({ clientId: row.membership.clientId, name: row.role.name })),
  );
  const fromMemberships: RoleAssignment[] = activeRows.flatMap((row) => {
    const permissions = tenantRoles.get(tenantRoleKey(row.membership.clientId, row.role.name));
    // A join row whose Role is archived resolves to nothing — deny-by-default.
    if (permissions === undefined) return [];
    return [{ role: row.role.name, scope: row.membership.clientId, permissions }];
  });
  const fromAssignments = await assignmentGrants(config.db, roleAssignments, tenantsOf(memberships, false));
  return { assignments: [...fromMemberships, ...fromAssignments], memberships: membershipGrants(memberships) };
}

/**
 * The subject's grants with the `levels` port bound. The membership links and
 * the `RoleAssignment` rows are read ONCE, through the chain seam (it carries
 * the level and the stored owner the five-model seam does not); the rows read
 * are what `./chain-grants` judges, and no tenant role is looked up for a row
 * the chain judges.
 */
async function resolveChainSubject(
  config: SubjectConfig,
  levels: ChainDeps,
  actorId: string,
): Promise<SubjectGrants> {
  const chain = await levels.chainDb();
  const [memberships, links, grants] = await Promise.all([
    readMemberships(config.db, actorId),
    chain.membershipRole.findMany({ where: { membership: { userId: actorId } }, select: CHAIN_MEMBERSHIP_ROLE_SELECT }),
    chain.roleAssignment.findMany({ where: { userId: actorId }, select: CHAIN_ASSIGNMENT_SELECT }),
  ]);
  const disabledTenants = tenantsOf(memberships, false);
  const [fromLinks, fromAssignments, fromOrg] = await Promise.all([
    chainMembershipAssignments(levels, links, tenantsOf(memberships, true)),
    assignmentGrants(config.db, grants.filter((g) => !isOrgScope(g.scope)), disabledTenants),
    chainOrgAssignments(levels, grants.filter((g) => isOrgScope(g.scope))),
  ]);
  return { assignments: [...fromLinks, ...fromAssignments, ...fromOrg], memberships: membershipGrants(memberships) };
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
