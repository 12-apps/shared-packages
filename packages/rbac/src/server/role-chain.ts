/**
 * The chain resolution of stored roles (FUT-8301). ONE rule, used everywhere
 * the package resolves a role by name at a place (R2-2):
 *
 *   1. the LIVE role of that name owned by the place;
 *   2. else the LIVE role of that name owned by the place's root;
 *   3. an archived role never resolves and never shadows.
 *
 * The owner it lands on is stored in `role_assignments.role_client_id` of an
 * `org:` grant: {@link grantChainRole} sets it on every write, and
 * {@link reresolveChainGrants} recomputes it when a role of that name is
 * created, archived or deleted at the place or the root. A grant whose role is
 * gone keeps the owner it had, so it grants nothing; it never falls back to a
 * template.
 */
import { validateGrant, type GovernanceCatalog } from '../governance';
import { isRoleLevel, validatePlaceGrant } from '../role-levels';

import { CHAIN_ASSIGNMENT_SELECT, CHAIN_ROLE_SELECT, type ChainRoleRow, type RbacChainDbProvider } from './chain-db';
import { GLOBAL_SCOPE } from './context';
import { parseRolePermissions } from './permissions-format';

/** What a chain read needs: the chain seam and the host's parent walk. */
export interface ChainDeps {
  chainDb: RbacChainDbProvider;
  scopeParent?: (scope: string) => string | null;
  warmScope?: (scope: string) => Promise<void>;
}

const ORG_PREFIX = 'org:';
/** The deepest a chain walk goes before it is taken for a cycle. */
const MAX_DEPTH = 64;

/** The place id a scope names: `org:X` is X, a store is itself, GLOBAL none. */
export function chainPlace(scope: string): string | null {
  if (scope === GLOBAL_SCOPE) return null;
  return scope.startsWith(ORG_PREFIX) ? scope.slice(ORG_PREFIX.length) : scope;
}

/**
 * The top scope of `scope`'s chain, warming each edge before it is read. A cold
 * edge reads as the top, so the walk can only stop short: deny-safe.
 */
export async function chainRootOf(scope: string, deps: ChainDeps): Promise<string> {
  let current = scope;
  for (let depth = 0; depth < MAX_DEPTH; depth += 1) {
    if (deps.warmScope) await deps.warmScope(current);
    const parent = deps.scopeParent ? deps.scopeParent(current) : null;
    if (parent === null) return current;
    current = parent;
  }
  return current;
}

/** A role named at a place, the unit {@link resolveChainRoles} answers. */
export interface ChainRoleRequest {
  name: string;
  scope: string;
}

function requestKey(request: ChainRoleRequest): string {
  return `${request.scope} ${request.name}`;
}

/** The place and root owner ids of a scope, or null at GLOBAL. */
async function ownersOf(scope: string, deps: ChainDeps): Promise<{ place: string; root: string } | null> {
  const place = chainPlace(scope);
  if (place === null) return null;
  const root = chainPlace(await chainRootOf(scope, deps)) ?? place;
  return { place, root };
}

function pick(rows: readonly ChainRoleRow[], name: string, owners: { place: string; root: string }): ChainRoleRow | null {
  const named = rows.filter((row) => row.name === name);
  return (
    named.find((row) => row.clientId === owners.place) ??
    named.find((row) => row.clientId === owners.root) ??
    null
  );
}

/**
 * The R2-2 rule over many requests in one read. The answer maps
 * `"<scope> <name>"` to the role it resolves to, or null.
 */
export async function resolveChainRoles(
  deps: ChainDeps,
  requests: readonly ChainRoleRequest[],
): Promise<Map<string, ChainRoleRow | null>> {
  const resolved = new Map<string, ChainRoleRow | null>();
  const owned: { request: ChainRoleRequest; owners: { place: string; root: string } }[] = [];
  for (const request of requests) {
    const owners = await ownersOf(request.scope, deps);
    if (owners === null) resolved.set(requestKey(request), null);
    else owned.push({ request, owners });
  }
  if (owned.length === 0) return resolved;

  const clientIds = [...new Set(owned.flatMap(({ owners }) => [owners.place, owners.root]))];
  const names = [...new Set(owned.map(({ request }) => request.name))];
  const client = await deps.chainDb();
  const rows = await client.role.findMany({
    where: { clientId: { in: clientIds }, name: { in: names }, archivedAt: null },
    select: CHAIN_ROLE_SELECT,
  });
  for (const { request, owners } of owned) {
    resolved.set(requestKey(request), pick(rows, request.name, owners));
  }
  return resolved;
}

/** The R2-2 rule for one role at one place. */
export async function resolveChainRole(
  deps: ChainDeps,
  name: string,
  scope: string,
): Promise<ChainRoleRow | null> {
  const request = { name, scope };
  return (await resolveChainRoles(deps, [request])).get(requestKey(request)) ?? null;
}

/** Who gives a chain grant, as the host's guards see them at the place. */
export interface ChainGranter {
  /** The granter's effective permissions at the place. */
  permissions: Iterable<string>;
  /** The granter holds the gate permission at the place or above it. */
  reaches: boolean;
  /** The granter holds an owner role there. */
  isOwner: boolean;
}

export interface ChainGrantInput {
  userId: string;
  roleName: string;
  /** An `org:` scope; a store's grant stays on the tenant path. */
  scope: string;
  granter: ChainGranter;
  catalog: GovernanceCatalog;
}

export type ChainGrantResult = { ok: true; roleClientId: string | null } | { ok: false; reason: string };

function judgeChainGrant(input: ChainGrantInput, role: ChainRoleRow): ChainGrantResult | null {
  if (!isRoleLevel(role.level)) {
    return { ok: false, reason: `SCOPE_CEILING: the role "${role.name}" has no known level` };
  }
  const place = { isLeaf: false, ownerIsPlace: role.clientId === chainPlace(input.scope) };
  const placed = validatePlaceGrant({
    roleName: role.name,
    level: role.level,
    place,
    granterReaches: input.granter.reaches,
    granterIsOwner: input.granter.isOwner,
    ownerRoles: input.catalog.ownerRoles,
  });
  if (!placed.ok) return placed;
  const verdict = validateGrant({
    granterPermissions: input.granter.permissions,
    roleBeingGranted: { name: role.name, permissions: parseRolePermissions(role.permissions) },
    targetScope: place,
    level: role.level,
    catalog: input.catalog,
    curatedTemplate: input.catalog.ownerRoles.includes(role.name),
  });
  return verdict.ok ? null : { ok: false, reason: verdict.reason };
}

/**
 * Give `roleName` to a user at an `org:` scope: resolve it by the R2-2 rule,
 * judge it (the place, owner and level rules, then the permission ceiling),
 * and write the grant with `roleClientId` set to the role's owner.
 */
export async function grantChainRole(deps: ChainDeps, input: ChainGrantInput): Promise<ChainGrantResult> {
  if (!input.scope.startsWith(ORG_PREFIX)) {
    return { ok: false, reason: 'NOT_CHAIN_SCOPE: a chain grant is given at an org: scope' };
  }
  const role = await resolveChainRole(deps, input.roleName, input.scope);
  if (role === null) {
    return { ok: false, reason: `UNKNOWN_ROLE: no live role "${input.roleName}" at this place or its root` };
  }
  const refusal = judgeChainGrant(input, role);
  if (refusal) return refusal;

  const key = { userId: input.userId, roleName: input.roleName, scope: input.scope };
  const client = await deps.chainDb();
  await client.roleAssignment.upsert({
    where: { userId_roleName_scope: key },
    create: { ...key, roleClientId: role.clientId },
    update: { roleClientId: role.clientId },
    select: CHAIN_ASSIGNMENT_SELECT,
  });
  return { ok: true, roleClientId: role.clientId };
}

/**
 * Recompute `roleClientId` of every `org:` grant naming one of `names`, after a
 * role of that name was created, renamed, archived or deleted. A grant whose
 * role resolves to nothing keeps its owner (it grants nothing). Answers how
 * many grants moved.
 */
export async function reresolveChainGrants(deps: ChainDeps, names: readonly string[]): Promise<number> {
  if (names.length === 0) return 0;
  const client = await deps.chainDb();
  const grants = await client.roleAssignment.findMany({
    where: { roleName: { in: [...new Set(names)] }, scope: { startsWith: 'org:' } },
    select: CHAIN_ASSIGNMENT_SELECT,
  });
  const resolved = await resolveChainRoles(
    deps,
    grants.map((grant) => ({ name: grant.roleName, scope: grant.scope })),
  );
  let moved = 0;
  for (const grant of grants) {
    const role = resolved.get(requestKey({ name: grant.roleName, scope: grant.scope })) ?? null;
    if (role === null || role.clientId === grant.roleClientId) continue;
    const key = { userId: grant.userId, roleName: grant.roleName, scope: grant.scope };
    await client.roleAssignment.updateMany({ where: key, data: { roleClientId: role.clientId } });
    moved += 1;
  }
  return moved;
}
