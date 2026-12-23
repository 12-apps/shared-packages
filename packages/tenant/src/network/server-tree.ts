/**
 * `GET /network/tree`: every place the caller may read, capped.
 *
 * One `placesBelow` per place the caller holds the read permission at (each
 * is one port read, run side by side), merged without repeats. The answer is
 * shallowest first, so a cut at the cap keeps the tree connected: every place
 * answered has its parent answered too, or holds a grant itself.
 */
import type { TenantPlace, TenantPlaceKind } from '../port';
import { depthOf } from '../tree/path';
import { covers, type TenantNetworkAccess } from './access';
import { TENANT_NETWORK_MANAGE, TENANT_NETWORK_READ } from './permissions';
import { TenantPlaceError, type TenantPlaces } from './places-types';

/** One place as the tree answers it: no path (the parent ids give the shape). */
export interface TenantNetworkTreePlace {
  id: string;
  parentId: string | null;
  kind: TenantPlaceKind;
  name: string;
  address: string;
  code: string | null;
  /** Whether the caller holds the manage permission here (at this place or above it). */
  canManage: boolean;
}

export interface TenantNetworkTree {
  places: TenantNetworkTreePlace[];
  /** True when more places were readable than the cap answers. */
  truncated: boolean;
}

/** A granted place that no longer exists reads as nothing: the host's grant outlived it. */
async function belowOrNothing<Tx>(places: TenantPlaces<Tx>, id: string): Promise<TenantPlace[]> {
  try {
    return await places.placesBelow(id);
  } catch (error) {
    if (error instanceof TenantPlaceError && error.code === 'unknown-place') return [];
    throw error;
  }
}

function byDepthThenId(a: TenantPlace, b: TenantPlace): number {
  return depthOf(a.path) - depthOf(b.path) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export async function readTree<Tx>(
  places: TenantPlaces<Tx>,
  access: TenantNetworkAccess,
  limit: number,
): Promise<TenantNetworkTree> {
  const lists = await Promise.all([...access.at(TENANT_NETWORK_READ)].map((id) => belowOrNothing(places, id)));
  const byId = new Map<string, TenantPlace>();
  for (const place of lists.flat()) byId.set(place.id, place);
  const all = [...byId.values()].sort(byDepthThenId);
  const manage = access.at(TENANT_NETWORK_MANAGE);
  return {
    places: all.slice(0, limit).map((place) => ({
      id: place.id,
      parentId: place.parentId,
      kind: place.kind,
      name: place.name,
      address: place.address,
      code: place.code,
      canManage: covers(manage, place),
    })),
    truncated: all.length > limit,
  };
}
