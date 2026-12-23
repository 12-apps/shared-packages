/**
 * Who may give or take which role where in a network (FUT-8305), shared by the
 * read (the viewer's `grantableRoles`) and the save. The rules are FUT-8301's
 * own: the role resolves by the chain rule (`resolveChainRoles`, R2-2), and
 * {@link judgeChainGrant} judges it at the place (the place ceiling, the owner
 * rule, the level, then the permission ceiling). Nothing here is a second
 * resolution rule.
 */
import type { ChainRoleRow } from './chain-db';
import type { RbacActor } from './context';
import type { NetworkHolding, NetworkTeamCtx, NetworkTree } from './network-team-tree';
import { networkGates } from './network-team-tree';
import type { RbacNetworkMessages, RbacNetworkPlace } from './network-team-port';
import { scopeOfPlace } from './network-team-port';
import { judgeChainGrant } from './role-chain';
import { ownerRolesOf } from './roster-policy';

/** What the viewer is, read once per request: permissions per place and what they hold. */
export interface NetworkViewer {
  actor: RbacActor;
  permissions: ReadonlyMap<string, ReadonlySet<string>>;
  /** The places where the viewer holds an owner role, at the place itself. */
  ownedPlaces: ReadonlySet<string>;
}

/** The viewer of a request, from the permissions per place and the tree's holdings. */
export function networkViewer(
  ctx: NetworkTeamCtx,
  actor: RbacActor,
  permissions: ReadonlyMap<string, ReadonlySet<string>>,
  holdings: readonly NetworkHolding[],
): NetworkViewer {
  const ownerRoles = new Set(ownerRolesOf(ctx.config));
  const ownedPlaces = new Set(
    holdings
      .filter((holding) => holding.userId === actor.userId && ownerRoles.has(holding.role))
      .map((holding) => holding.placeId),
  );
  return { actor, permissions, ownedPlaces };
}

/** Whether the viewer counts as an owner at a place: the platform, or an owner role at it or above, unpreviewed. */
function ownsAt(viewer: NetworkViewer, tree: NetworkTree, placeId: string): boolean {
  if (viewer.actor.isSuper) return true;
  if (viewer.actor.permissionCeiling) return false;
  return [placeId, ...tree.ancestors(placeId)].some((id) => viewer.ownedPlaces.has(id));
}

/** Whether the viewer may manage the team at a place (at it or above it). */
export function managesAt(ctx: NetworkTeamCtx, viewer: NetworkViewer, placeId: string): boolean {
  return viewer.permissions.get(placeId)?.has(networkGates(ctx).manageTeam) ?? false;
}

/**
 * The refusal for giving or taking `role` at `place`, or null. `role` is what
 * the chain rule resolved there; null is the E-Q4 refusal.
 */
export function judgeAtPlace(
  ctx: NetworkTeamCtx,
  tree: NetworkTree,
  viewer: NetworkViewer,
  input: { place: RbacNetworkPlace; roleName: string; role: ChainRoleRow | null },
): string | null {
  const { place, roleName, role } = input;
  const words = ctx.words;
  const isStore = place.kind === 'store';
  const missing = isStore ? words.roleMissingAtStores(roleName) : words.roleMissingHere(roleName);
  if (role === null) return missing;
  const refusal = judgeChainGrant(
    {
      scope: scopeOfPlace(place),
      catalog: ctx.config.catalog.governance,
      granter: {
        permissions: viewer.permissions.get(place.id) ?? new Set<string>(),
        reaches: managesAt(ctx, viewer, place.id),
        isOwner: ownsAt(viewer, tree, place.id),
      },
    },
    role,
    isStore,
  );
  if (refusal === null || refusal.ok) return null;
  return refusalWords(words, refusal.reason, roleName, missing);
}

/** The host's words for a {@link judgeChainGrant} reason code. */
function refusalWords(words: RbacNetworkMessages, reason: string, roleName: string, missing: string): string {
  if (reason.startsWith('PLACE_CEILING')) return words.placeNotReached;
  if (reason.startsWith('OWNER_PROTECTED')) return words.ownerOnly(roleName);
  // A level that does not fit the place is a role that is not there (E-Q4).
  if (reason.startsWith('SCOPE_CEILING')) return missing;
  return words.roleNotHeld(roleName);
}

/**
 * The person's access at a place above `placeId` that the viewer does not
 * manage, if any: a store's manager never edits a network person (item 15).
 */
export function heldFromAbove(
  ctx: NetworkTeamCtx,
  tree: NetworkTree,
  viewer: NetworkViewer,
  holdings: readonly NetworkHolding[],
  change: { userId: string; placeId: string },
): boolean {
  const above = new Set(tree.ancestors(change.placeId));
  return holdings.some(
    (holding) =>
      holding.userId === change.userId && above.has(holding.placeId) && !managesAt(ctx, viewer, holding.placeId),
  );
}
