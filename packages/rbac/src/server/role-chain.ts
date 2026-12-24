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
import { catalogTemplate, validateGrant, type GovernanceCatalog } from '../governance';
import { isRoleLevel, validatePlaceGrant } from '../role-levels';

import {
  CHAIN_ASSIGNMENT_SELECT,
  CHAIN_ROLE_SELECT,
  type ChainAssignmentRow,
  type ChainRoleRow,
  type RbacChainDbProvider,
} from './chain-db';
import { GLOBAL_SCOPE } from './context';
import { parseRolePermissions } from './permissions-format';

/** What a chain read needs: the chain seam and the host's parent walk. */
export interface ChainDeps {
  chainDb: RbacChainDbProvider;
  scopeParent?: (scope: string) => string | null;
  warmScope?: (scope: string) => Promise<void>;
}

/**
 * The chain deps of a config, or null when the host bound no `levels` port:
 * then every role resolves at its store alone, as before FUT-8301.
 */
export function chainDepsOf(config: {
  levels?: { db: RbacChainDbProvider };
  scopeParent?: (scope: string) => string | null;
  warmScope?: (scope: string) => Promise<void>;
}): ChainDeps | null {
  if (!config.levels) return null;
  return {
    chainDb: config.levels.db,
    ...(config.scopeParent ? { scopeParent: config.scopeParent } : {}),
    ...(config.warmScope ? { warmScope: config.warmScope } : {}),
  };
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

/**
 * The root of each scope, every chain walked at once and each scope once (each
 * walk warms its own edges). A cold edge stops its walk early: the root then
 * reads as the place itself, which only narrows (deny-safe).
 */
export async function chainRootsOf(scopes: Iterable<string>, deps: ChainDeps): Promise<Map<string, string>> {
  const unique = [...new Set(scopes)];
  const roots = await Promise.all(unique.map((scope) => chainRootOf(scope, deps)));
  return new Map(unique.map((scope, index) => [scope, roots[index] as string]));
}

/** A role named at a place, the unit {@link resolveChainRoles} answers. */
export interface ChainRoleRequest {
  name: string;
  scope: string;
}

/** The key {@link resolveChainRoles} answers a request under. */
export function chainRoleKey(request: ChainRoleRequest): string {
  return `${request.scope} ${request.name}`;
}

/** The place and root owner ids of a scope, or null at GLOBAL. */
function ownersOf(scope: string, roots: ReadonlyMap<string, string>): { place: string; root: string } | null {
  const place = chainPlace(scope);
  if (place === null) return null;
  return { place, root: chainPlace(roots.get(scope) ?? scope) ?? place };
}

/** R2-2 over rows already read: the role named at the place, else the one at its root. */
export function pickChainRole(
  rows: readonly ChainRoleRow[],
  name: string,
  owners: { place: string; root: string },
): ChainRoleRow | null {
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
  const placed = requests.filter((request) => chainPlace(request.scope) !== null);
  const roots = await chainRootsOf(
    placed.map((request) => request.scope),
    deps,
  );
  for (const request of requests) {
    const owners = ownersOf(request.scope, roots);
    if (owners === null) resolved.set(chainRoleKey(request), null);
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
    resolved.set(chainRoleKey(request), pickChainRole(rows, request.name, owners));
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
  return (await resolveChainRoles(deps, [request])).get(chainRoleKey(request)) ?? null;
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

/** Where a grant is judged: the place, who gives it, and the catalogue. */
export interface PlacedGrant {
  /** A store id, or an `org:` scope. */
  scope: string;
  granter: ChainGranter;
  catalog: GovernanceCatalog;
  /**
   * The place is KNOWN to sit below a root. A grant there never confers the
   * catalogue's root-only ids, so the granter need not hold them to give a
   * role that lists them. Unknown counts as a root: the granter must hold them.
   */
  belowRoot?: boolean;
}

/**
 * Is `scope` known to sit below a root? Only a parent the walk can name says
 * so; a `null` (a root, or an edge not read) keeps the stricter judgement.
 */
export function belowRootOf(scope: string, scopeParent?: (scope: string) => string | null): boolean {
  if (scope === GLOBAL_SCOPE || !scopeParent) return false;
  return scopeParent(scope) !== null;
}

/** The role's permission list as a grant at this place would confer it. */
function conferredAt(grant: PlacedGrant, role: ChainRoleRow): readonly string[] | '*' {
  const permissions = parseRolePermissions(role.permissions);
  const rootOnly = grant.catalog.rootGrantOnlyPermissions;
  if (!grant.belowRoot || !rootOnly?.length || permissions === '*') return permissions;
  return permissions.filter((permission) => !rootOnly.includes(permission));
}

/**
 * The ONE judge of giving a resolved role at a place, a store or an `org:`
 * scope: the place, owner and level rules ({@link validatePlaceGrant}), then
 * the permission ceiling ({@link validateGrant}). Null when it may be given;
 * the refusal's reason leads with its code (`PLACE_CEILING: …`). Chain grants,
 * invites and their acceptance all judge through it.
 */
export function judgePlacedGrant(grant: PlacedGrant, role: ChainRoleRow): { ok: false; reason: string } | null {
  if (!isRoleLevel(role.level)) {
    return { ok: false, reason: `SCOPE_CEILING: the role "${role.name}" has no known level` };
  }
  const place = { isLeaf: !grant.scope.startsWith(ORG_PREFIX), ownerIsPlace: role.clientId === chainPlace(grant.scope) };
  const placed = validatePlaceGrant({
    roleName: role.name,
    level: role.level,
    place,
    granterReaches: grant.granter.reaches,
    granterIsOwner: grant.granter.isOwner,
    ownerRoles: grant.catalog.ownerRoles,
  });
  if (!placed.ok) return placed;
  const verdict = validateGrant({
    granterPermissions: grant.granter.permissions,
    roleBeingGranted: { name: role.name, permissions: conferredAt(grant, role) },
    targetScope: place,
    level: role.level,
    catalog: grant.catalog,
    // A seeded template is curated here as at a store (FUT-9012): its markers
    // are judged against its seed, never as an inline custom role's.
    curatedTemplate: catalogTemplate(grant.catalog, role.name) !== undefined,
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
  const refusal = judgePlacedGrant({ ...input, belowRoot: belowRootOf(input.scope, deps.scopeParent) }, role);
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

/** The grants a re-resolve moves, grouped by role name and the owner they land on. */
function groupMoves(
  grants: readonly ChainAssignmentRow[],
  resolved: ReadonlyMap<string, ChainRoleRow | null>,
): { groups: Map<string, { roleName: string; roleClientId: string | null; scopes: Set<string> }>; moved: number } {
  const groups = new Map<string, { roleName: string; roleClientId: string | null; scopes: Set<string> }>();
  let moved = 0;
  for (const grant of grants) {
    const role = resolved.get(chainRoleKey({ name: grant.roleName, scope: grant.scope })) ?? null;
    if (role === null || role.clientId === grant.roleClientId) continue;
    const key = `${grant.roleName} ${role.clientId ?? ''}`;
    const group = groups.get(key) ?? { roleName: grant.roleName, roleClientId: role.clientId, scopes: new Set() };
    group.scopes.add(grant.scope);
    groups.set(key, group);
    moved += 1;
  }
  return { groups, moved };
}

/**
 * Recompute `roleClientId` of every `org:` grant naming one of `names`, after a
 * role of that name was created, renamed, archived or deleted. A grant whose
 * role resolves to nothing keeps its owner (it grants nothing). The grants move
 * in one statement per name and owner, all in one transaction: all of them or
 * none. Answers how many grants moved.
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
  const { groups, moved } = groupMoves(grants, resolved);
  if (moved === 0) return 0;
  await client.$transaction(async (tx) => {
    for (const group of groups.values()) {
      await tx.roleAssignment.updateMany({
        where: { roleName: group.roleName, scope: { in: [...group.scopes] } },
        data: { roleClientId: group.roleClientId },
      });
    }
  });
  return moved;
}
