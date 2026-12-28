import type { NetworkPlace, NetworkRole, NetworkTeamViewer } from './types';

/**
 * The network's tree, indexed once per read: who is above and below whom, and
 * which roles exist at a place (contract R-Q3, R-Q4).
 */
export interface PlaceTree {
  places: readonly NetworkPlace[];
  byId: ReadonlyMap<string, NetworkPlace>;
  /** The root's id, or null on an empty tree. */
  rootId: string | null;
  /** The place's ancestors, nearest first. */
  ancestorsOf(id: string): string[];
  /** The place and everything below it. */
  subtreeOf(id: string): ReadonlySet<string>;
  /** Whether `placeId` is the place `filterId`, above it or below it (C-Q2). */
  related(placeId: string, filterId: string): boolean;
}

function childrenIndex(places: readonly NetworkPlace[]): Map<string, string[]> {
  const children = new Map<string, string[]>();
  for (const place of places) {
    if (place.parentId === null) continue;
    const list = children.get(place.parentId) ?? [];
    list.push(place.id);
    children.set(place.parentId, list);
  }
  return children;
}

export function buildPlaceTree(places: readonly NetworkPlace[]): PlaceTree {
  const byId = new Map(places.map((place) => [place.id, place]));
  const children = childrenIndex(places);
  const ancestorsOf = (id: string): string[] => {
    const out: string[] = [];
    const seen = new Set<string>([id]);
    let parent = byId.get(id)?.parentId ?? null;
    while (parent !== null && !seen.has(parent)) {
      out.push(parent);
      seen.add(parent);
      parent = byId.get(parent)?.parentId ?? null;
    }
    return out;
  };
  const subtreeOf = (id: string): ReadonlySet<string> => {
    const out = new Set<string>();
    const queue = [id];
    while (queue.length > 0) {
      const next = queue.shift() as string;
      if (out.has(next)) continue;
      out.add(next);
      queue.push(...(children.get(next) ?? []));
    }
    return out;
  };
  return {
    places,
    byId,
    rootId: places.find((place) => place.parentId === null)?.id ?? null,
    ancestorsOf,
    subtreeOf,
    related: (placeId, filterId) =>
      subtreeOf(filterId).has(placeId) || ancestorsOf(filterId).includes(placeId),
  };
}

/** Whether a role exists at a place (contract R-Q4). */
export function roleExistsAt(role: NetworkRole, place: NetworkPlace): boolean {
  const atStore = place.kind === 'store';
  if (role.level === 'management') return !atStore;
  if (role.level === 'store') return atStore && role.storeId === place.id;
  return atStore || !role.onlyAtStore;
}

/**
 * The checkbox groups of one access (contract R-Q3). At the network or a
 * group: the management's roles, then the stores'. At a store: what every
 * store has, then that store's own. A group with nothing in it is dropped.
 */
export interface RoleGroup {
  kind: 'management' | 'stores' | 'store';
  roles: NetworkRole[];
}

export function roleGroupsAt(roles: readonly NetworkRole[], place: NetworkPlace): RoleGroup[] {
  const here = roles.filter((role) => roleExistsAt(role, place));
  const order: RoleGroup['kind'][] =
    place.kind === 'store' ? ['stores', 'store'] : ['management', 'stores'];
  return order
    .map((kind) => ({ kind, roles: here.filter((role) => role.level === kind) }))
    .filter((group) => group.roles.length > 0);
}

/** The places the viewer may give an access at: theirs and below (R-Q5). */
export function offeredPlaces(tree: PlaceTree, viewer: NetworkTeamViewer): NetworkPlace[] {
  const allowed = new Set(viewer.managePlaceIds.flatMap((id) => [...tree.subtreeOf(id)]));
  return tree.places.filter((place) => allowed.has(place.id));
}
