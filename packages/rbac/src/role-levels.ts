/**
 * Role levels (FUT-8301, contract R-Q4 / C-P2): WHERE a role exists, never where
 * it is placed. The place of the access decides the reach (Gerente at a group
 * is Gerente of every store of it); the level only decides at which places the
 * role may be given at all.
 *
 * - `every_store` ("Todas as lojas"): a role of every store, the network and its
 *   groups. Every role written before levels existed is one, so a standalone
 *   store reads exactly as before.
 * - `management` ("Só a gerência"): exists only at the network and its groups,
 *   the `org:` scopes. Never at a store.
 * - `one_store` ("Só uma loja"): exists only at the store that owns it.
 *
 * Everything here is pure: the server half (`./server/role-chain`) reads the
 * rows and the tree, then asks these functions.
 */

/** The three levels, in the order a screen lists them. */
export const ROLE_LEVELS = ['every_store', 'management', 'one_store'] as const;

export type RoleLevel = (typeof ROLE_LEVELS)[number];

/** The level of a role written without one: the column's database default. */
export const DEFAULT_ROLE_LEVEL: RoleLevel = 'every_store';

export function isRoleLevel(value: unknown): value is RoleLevel {
  return typeof value === 'string' && (ROLE_LEVELS as readonly string[]).includes(value);
}

/** Where a role would be given, relative to the place that owns it. */
export interface GrantPlace {
  /** A store (a bare tenant scope), not an `org:` scope. */
  isLeaf: boolean;
  /** The place IS the role's owner (a store's own role at that store). */
  ownerIsPlace: boolean;
}

/** Whether a role of `level` exists at `place`. */
export function levelFitsPlace(level: RoleLevel, place: GrantPlace): boolean {
  if (level === 'every_store') return true;
  if (level === 'management') return !place.isLeaf;
  return place.isLeaf && place.ownerIsPlace;
}

/** The deepest a scope walk goes before it is taken for a cycle. */
const MAX_DEPTH = 64;

/**
 * Whether `target` is `place` or below it: no reach upward, none sideways.
 * Scopes compare as strings, so `org:X` is never `X`. A cycle in the walk
 * answers false.
 */
export function placeWithin(
  target: string,
  place: string,
  scopeParent: (scope: string) => string | null,
): boolean {
  let current: string | null = target;
  for (let depth = 0; current !== null && depth < MAX_DEPTH; depth += 1) {
    if (current === place) return true;
    current = scopeParent(current);
  }
  return false;
}

/** The verdict of a placed grant; `reason` starts with a stable code. */
export type PlaceGrantResult = { ok: true } | { ok: false; reason: string };

export interface PlaceGrantInput {
  roleName: string;
  level: RoleLevel;
  place: GrantPlace;
  /** The granter holds the gate permission at this place or above it (R-Q5). */
  granterReaches: boolean;
  /** The granter holds an owner role there. */
  granterIsOwner: boolean;
  ownerRoles: readonly string[];
}

/**
 * A grant of a role at a place, in order: the granter reaches the place
 * (PLACE_CEILING), only an owner gives an owner role (OWNER_PROTECTED), the
 * role exists there (SCOPE_CEILING). The permission ceiling (ESCALATION) is
 * {@link validateGrant}'s, run beside this one.
 */
export function validatePlaceGrant(input: PlaceGrantInput): PlaceGrantResult {
  if (!input.granterReaches) {
    return { ok: false, reason: 'PLACE_CEILING: the granter holds no access at or above this place' };
  }
  if (input.ownerRoles.includes(input.roleName) && !input.granterIsOwner) {
    return {
      ok: false,
      reason: `OWNER_PROTECTED: only an owner gives the role "${input.roleName}"`,
    };
  }
  if (!levelFitsPlace(input.level, input.place)) {
    return {
      ok: false,
      reason: `SCOPE_CEILING: a "${input.level}" role does not exist at this place`,
    };
  }
  return { ok: true };
}

/** Where the person writing a role holds `roles:manage`. */
export type RoleWriter = 'root' | 'group' | 'store';

export interface RoleWriteAuthorityInput {
  writer: RoleWriter;
  level: RoleLevel;
  /** Whether the role belongs to the root or to one store. */
  owner: 'root' | 'store';
  /** The owner is the writer's place or below it. */
  ownerReachable: boolean;
}

export type RoleWriteRefusal = 'ROOT_ONLY' | 'NETWORK_ROLE' | 'LEVEL_OWNER';

/**
 * Who may create or change a role (R-P3, R-P9). A one_store role belongs to a
 * store; the other two to the root. The root writes any. A group writes only
 * one_store roles of its own stores. A store writes only its own one_store
 * roles, and a role of the network is refused to it (`NETWORK_ROLE`).
 */
export function checkRoleWriteAuthority(
  input: RoleWriteAuthorityInput,
): { ok: true } | { ok: false; code: RoleWriteRefusal } {
  const storeOwned = input.level === 'one_store';
  if (storeOwned !== (input.owner === 'store')) return { ok: false, code: 'LEVEL_OWNER' };
  if (input.writer === 'store' && input.owner === 'root') {
    return { ok: false, code: 'NETWORK_ROLE' };
  }
  if (input.writer !== 'root' && !storeOwned) return { ok: false, code: 'ROOT_ONLY' };
  return input.ownerReachable ? { ok: true } : { ok: false, code: 'ROOT_ONLY' };
}

/** A role a name is compared against (live roles only, never the one being written). */
export interface NamedRole {
  name: string;
  level: RoleLevel;
  ownerIsRoot: boolean;
  /** Owned by the same place as the role being written. */
  sameOwner: boolean;
}

function sameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * R-P4: a name is taken by a role at the same place, whatever the capitals. A
 * role of every store also exists at each store, so it may not share a name
 * with a store's own role, either way round. A management role never exists at
 * a store and collides with none of theirs; two stores share names freely.
 */
export function roleNameTaken(
  candidate: { name: string; level: RoleLevel; ownerIsRoot: boolean },
  others: readonly NamedRole[],
): boolean {
  return others.some((other) => {
    if (!sameName(candidate.name, other.name)) return false;
    if (other.sameOwner) return true;
    if (candidate.ownerIsRoot) return candidate.level === 'every_store' && !other.ownerIsRoot;
    return other.ownerIsRoot && other.level === 'every_store';
  });
}

/** Someone who holds a role, or a pending invite that carries it. */
export interface RoleHolder extends GrantPlace {
  /** Their name, or the invite's e-mail. */
  label: string;
}

/**
 * E-P1: the holders a change to `level` would leave with a role that no longer
 * exists at their place, each named once, in order.
 */
export function holdersOutsideLevel(level: RoleLevel, holders: readonly RoleHolder[]): string[] {
  const outside = holders.filter((holder) => !levelFitsPlace(level, holder));
  return [...new Set(outside.map((holder) => holder.label))];
}
