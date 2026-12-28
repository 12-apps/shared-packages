/**
 * The permission AT A PLACE: what the host resolved, narrowed by the package.
 *
 * The host resolves the caller (its session, its roles) and answers, once per
 * request, the places at which the caller holds each network permission id
 * (`access`). The package computes nothing about roles: it only narrows. A
 * permission held at a place covers that place and every place below it,
 * which on a materialized path is "one of the place's own path segments is a
 * granted place". No read is needed to decide it.
 */
import type { TenantPlace } from '../port';
import { parsePath } from '../tree/path';
import type { TenantNetworkPermission } from './permissions';

/** One place at which the caller holds some network permission ids, as the host resolved it. */
export interface TenantNetworkGrant {
  placeId: string;
  permissions: readonly string[];
}

/** The caller's grants, sorted by permission: each id's set of granted places. */
export interface TenantNetworkAccess {
  /** The places at which the caller holds `permission`; empty when it holds it nowhere. */
  at(permission: TenantNetworkPermission): ReadonlySet<string>;
}

/** Why the host's `access` answer cannot be used: a host bug, answered as a logged 500. */
class TenantNetworkAccessShapeError extends Error {
  constructor(detail: string) {
    super(`@12-apps/tenant: network.access answered ${detail}`);
    this.name = 'TenantNetworkAccessShapeError';
  }
}

function assertGrant(grant: unknown, index: number): asserts grant is TenantNetworkGrant {
  if (grant === null || typeof grant !== 'object') {
    throw new TenantNetworkAccessShapeError(`a grant at [${index}] that is not an object`);
  }
  const { placeId, permissions } = grant as {
    placeId?: unknown;
    permissions?: unknown;
  };
  if (typeof placeId !== 'string' || placeId === '' || placeId.includes('/')) {
    throw new TenantNetworkAccessShapeError(`a grant at [${index}] whose placeId is not a place id`);
  }
  if (!Array.isArray(permissions) || permissions.some((id) => typeof id !== 'string')) {
    throw new TenantNetworkAccessShapeError(`a grant at [${index}] whose permissions are not a list of ids`);
  }
}

/** Hold the host's answer to its shape and index it by permission id. */
export function accessOf(grants: unknown): TenantNetworkAccess {
  if (!Array.isArray(grants)) throw new TenantNetworkAccessShapeError('something that is not a list');
  const byPermission = new Map<string, Set<string>>();
  grants.forEach((grant: unknown, index) => {
    assertGrant(grant, index);
    for (const permission of grant.permissions) {
      const places = byPermission.get(permission) ?? new Set<string>();
      places.add(grant.placeId);
      byPermission.set(permission, places);
    }
  });
  const none: ReadonlySet<string> = new Set();
  return { at: (permission) => byPermission.get(permission) ?? none };
}

/** Whether a grant at one of `granted` covers `place`: the place itself or any place above it. */
export function covers(granted: ReadonlySet<string>, place: Pick<TenantPlace, 'path'>): boolean {
  return parsePath(place.path).some((id) => granted.has(id));
}

/** The network a place belongs to: the root of its path. */
export function networkOf(place: Pick<TenantPlace, 'path'>): string {
  return parsePath(place.path)[0] as string;
}
