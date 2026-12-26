import { roleExistsAt, type PlaceTree } from './tree';
import type { NetworkAccess, NetworkAccessChange, NetworkRole } from './types';

/**
 * The panel's draft: one block per access, "Onde" and its roles (contract
 * C-Q4, C-Q5, E-Q4, R-Q6), and the save it turns into (ADR 0267). Pure.
 */

/** A role that came off a block when "Onde" moved, and where it went (E-Q4). */
export interface DroppedRole {
  label: string;
  /** Moved to a store (`stores`), or to the network or a group (`here`). */
  where: 'stores' | 'here';
}

export interface AccessBlock {
  /** Stable across renders, for React's keys and the test ids. */
  key: string;
  placeId: string;
  roles: readonly string[];
  dropped: readonly DroppedRole[];
}

let nextKey = 0;

function blockKey(): string {
  nextKey += 1;
  return `access-${nextKey}`;
}

/** The blocks a person's or an invite's accesses open on. */
export function blocksOf(accesses: readonly NetworkAccess[]): AccessBlock[] {
  return accesses.map((access) => ({
    key: blockKey(),
    placeId: access.placeId,
    roles: [...access.roles],
    dropped: [],
  }));
}

/**
 * A new block (C-Q5): at `placeId`, with the host's default role ticked when
 * the viewer may give it there, otherwise nothing ticked.
 */
export function newBlock(
  placeId: string,
  defaultRole: string | null,
  roles: readonly NetworkRole[],
  grantable: readonly string[],
  tree: PlaceTree,
): AccessBlock {
  const place = tree.byId.get(placeId);
  const role = roles.find((candidate) => candidate.name === defaultRole);
  const ticks =
    place && role && grantable.includes(role.name) && roleExistsAt(role, place) ? [role.name] : [];
  return { key: blockKey(), placeId, roles: ticks, dropped: [] };
}

/**
 * "Onde" moved (E-Q4): a role that does not exist at the new place comes off,
 * and the block says which.
 */
export function moveBlock(
  block: AccessBlock,
  placeId: string,
  roles: readonly NetworkRole[],
  tree: PlaceTree,
): AccessBlock {
  const place = tree.byId.get(placeId);
  if (!place) return block;
  const byName = new Map(roles.map((role) => [role.name, role]));
  const kept: string[] = [];
  const dropped: DroppedRole[] = [];
  for (const name of block.roles) {
    const role = byName.get(name);
    if (!role || roleExistsAt(role, place)) kept.push(name);
    else dropped.push({ label: role.label, where: place.kind === 'store' ? 'stores' : 'here' });
  }
  return { ...block, placeId, roles: kept, dropped };
}

/** A role ticked or unticked. The block's error lines stay until "Onde" moves again. */
export function toggleRole(block: AccessBlock, role: string, checked: boolean): AccessBlock {
  const roles = block.roles.filter((name) => name !== role);
  return { ...block, roles: checked ? [...roles, role] : roles };
}

/**
 * Whether the panel may save: every block has a role (E-Q2), and there is
 * something to write. A panel whose every block is locked can change nothing
 * but a removal, so with no change it has nothing to save (FUT-8315).
 */
export function draftIsComplete(
  blocks: readonly AccessBlock[],
  locked: readonly boolean[] = [],
  changed = true,
): boolean {
  const onlyLocked = locked.length > 0 && locked.every(Boolean);
  if (onlyLocked && !changed) return false;
  return blocks.length > 0 && blocks.every((block) => block.roles.length > 0);
}

/** The same place twice is one access with the roles of both (R-Q6). */
export function mergeAccesses(blocks: readonly AccessBlock[]): NetworkAccess[] {
  const merged = new Map<string, Set<string>>();
  for (const block of blocks) {
    const roles = merged.get(block.placeId) ?? new Set<string>();
    block.roles.forEach((role) => roles.add(role));
    merged.set(block.placeId, roles);
  }
  return [...merged].map(([placeId, roles]) => ({ placeId, roles: [...roles] }));
}

/**
 * The save, as grants and revokes per place (ADR 0267): what the panel holds
 * against what it opened on. A place with no change is left out.
 */
export function diffAccesses(
  before: readonly NetworkAccess[],
  after: readonly NetworkAccess[],
): NetworkAccessChange[] {
  const was = new Map(before.map((access) => [access.placeId, new Set(access.roles)]));
  const now = new Map(after.map((access) => [access.placeId, new Set(access.roles)]));
  const places = [...new Set([...was.keys(), ...now.keys()])];
  return places
    .map((placeId) => {
      const held = was.get(placeId) ?? new Set<string>();
      const wanted = now.get(placeId) ?? new Set<string>();
      return {
        placeId,
        grant: [...wanted].filter((role) => !held.has(role)),
        revoke: [...held].filter((role) => !wanted.has(role)),
      };
    })
    .filter((change) => change.grant.length > 0 || change.revoke.length > 0);
}
