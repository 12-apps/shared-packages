import type { NetworkAccess, NetworkAccessChange } from './types';

/**
 * A set of accesses after `changes` (FUT-8315): the ONE engine both network
 * team ports apply, so the memory port the screen is tested on answers as the
 * HTTP port's `edit` body does. At each place the revokes go first and the
 * grants after, so a role a change names in both lists is kept. A place left
 * with no role is dropped.
 */
export function applyAccessChanges(
  current: readonly NetworkAccess[],
  changes: readonly NetworkAccessChange[],
): NetworkAccess[] {
  const byPlace = new Map(current.map((access) => [access.placeId, new Set(access.roles)]));
  for (const change of changes) {
    const revoked = new Set(change.revoke);
    const kept = [...(byPlace.get(change.placeId) ?? [])].filter((role) => !revoked.has(role));
    byPlace.set(change.placeId, new Set([...kept, ...change.grant]));
  }
  return [...byPlace].filter(([, roles]) => roles.size > 0).map(([placeId, roles]) => ({ placeId, roles: [...roles] }));
}
