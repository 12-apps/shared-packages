import { roleExistsAt, type PlaceTree } from './tree';
import type { NetworkRoleHolder, NetworkRoleRecord, NetworkRolesViewer } from './roles-types';
import type { NetworkPlace, NetworkRoleLevel } from './types';

/** What the Papéis tab decides from a snapshot: who may change what, and who a change would strand. */

/** The three blocks, in their order (T-P1). */
export const ROLE_LEVELS: readonly NetworkRoleLevel[] = ['management', 'stores', 'store'];

export interface RoleScope {
  /** `roles:manage` at the root: every level, every store (R-P3). */
  atRoot: boolean;
  /** The stores the viewer may make a role for. */
  stores: readonly NetworkPlace[];
}

export function roleScope(tree: PlaceTree, viewer: NetworkRolesViewer): RoleScope {
  const atRoot = tree.rootId !== null && viewer.managePlaceIds.includes(tree.rootId);
  const reached = new Set(viewer.managePlaceIds.flatMap((id) => [...tree.subtreeOf(id)]));
  return { atRoot, stores: tree.places.filter((place) => place.kind === 'store' && reached.has(place.id)) };
}

/** Who may create a role: at the root, or at a group with a store to give it to. */
export function canCreateRole(scope: RoleScope): boolean {
  return scope.atRoot || scope.stores.length > 0;
}

/**
 * Whether the role opens to change ("Editar") or only to read ("Ver"): R-P3 and R-P5.
 * Below the root, a role is changed by whoever manages the store that OWNS it,
 * at whatever level it is (FUT-8315 F1): whose a role is reads from its owner.
 */
export function canEditRole(role: NetworkRoleRecord, scope: RoleScope): boolean {
  if (role.owner) return false;
  if (scope.atRoot) return true;
  return role.storeId !== undefined && scope.stores.some((store) => store.id === role.storeId);
}

/** How many people have the role; a pending invite is not a person yet. */
export function peopleCount(role: NetworkRoleRecord): number {
  return new Set(role.holders.filter((holder) => !holder.invite).map((holder) => holder.key)).size;
}

/**
 * Who has the role where it would no longer exist at the new level (E-P1),
 * by name or invite e-mail, each once.
 */
export function strandedBy(
  role: NetworkRoleRecord,
  level: NetworkRoleLevel,
  storeId: string | undefined,
  tree: PlaceTree,
): string[] {
  const moved = { name: role.name, label: role.label, level, storeId, onlyAtStore: role.onlyAtStore };
  const stranded = (holder: NetworkRoleHolder): boolean => {
    const place = tree.byId.get(holder.placeId);
    return place !== undefined && !roleExistsAt(moved, place);
  };
  const byKey = new Map(role.holders.filter(stranded).map((holder) => [holder.key, holder.label]));
  return [...byKey.values()];
}
