/**
 * Who may give or take which role where in a network (FUT-8305), shared by the
 * read (the viewer's `grantableRoles`) and the save. The rules are FUT-8301's
 * own: the role resolves by the chain rule (`resolveChainRoles`, R2-2), and
 * {@link judgePlacedGrant} judges it at the place (the place ceiling, the owner
 * rule, the level, then the permission ceiling). Nothing here is a second
 * resolution rule.
 */
import { isCatalogTemplate } from '../governance';
import type { ChainRoleRow } from './chain-db';
import { messagesOf, type RbacActor } from './context';
import type { NetworkHolding, NetworkTeamCtx, NetworkTree } from './network-team-tree';
import { networkGates } from './network-team-tree';
import type { RbacNetworkPlace } from './network-team-port';
import { scopeOfPlace } from './network-team-port';
import { createRoleDisplay } from './role-display';
import { judgePlacedGrant } from './role-chain';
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
export function ownsAt(viewer: NetworkViewer, tree: NetworkTree, placeId: string): boolean {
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
 * the chain rule resolved there; null is the E-Q4 refusal. An owner role
 * follows the store's own rules ({@link judgeOwnerRole}); every other role is
 * judged by {@link judgePlacedGrant}, the same for a grant and a revoke (item 14).
 */
export function judgeAtPlace(
  ctx: NetworkTeamCtx,
  tree: NetworkTree,
  viewer: NetworkViewer,
  input: { kind: 'grant' | 'revoke'; place: RbacNetworkPlace; roleName: string; role: ChainRoleRow | null },
): string | null {
  const { place, roleName, role } = input;
  const words = ctx.words;
  const isStore = place.kind === 'store';
  const label = roleLabelOf(ctx, roleName);
  const missing = isStore ? words.roleMissingAtStores(label) : words.roleMissingHere(label);
  if (role === null) return missing;
  if (ownerRolesOf(ctx.config).includes(roleName)) return judgeOwnerRole(ctx, tree, viewer, input);
  const refusal = judgePlacedGrant(
    {
      scope: scopeOfPlace(place),
      catalog: ctx.config.catalog.governance,
      belowRoot: place.parentId !== null,
      granter: {
        permissions: viewer.permissions.get(place.id) ?? new Set<string>(),
        reaches: managesAt(ctx, viewer, place.id),
        isOwner: ownsAt(viewer, tree, place.id),
      },
    },
    role,
  );
  if (refusal === null) return null;
  return refusalWords(ctx, refusal.reason, roleName, missing);
}

/**
 * An owner role, by the store's rules and no wider. Nobody gives one here: a
 * store's own grant route refuses every owner role to every caller
 * (`validateGrant`'s OWNER_PROTECTED), and an ownership move is the host's.
 * Taking one needs the team gate at the place; at a store the write then runs
 * the store's own ownership rules under its lock (`network-team-write`), and at
 * a group or the root the viewer is an owner there or above, unpreviewed.
 */
function judgeOwnerRole(
  ctx: NetworkTeamCtx,
  tree: NetworkTree,
  viewer: NetworkViewer,
  input: { kind: 'grant' | 'revoke'; place: RbacNetworkPlace; roleName: string },
): string | null {
  if (input.kind === 'grant') return messagesOf(ctx.config, ctx.locale).governance.ownerProtected;
  if (!managesAt(ctx, viewer, input.place.id)) return ctx.words.placeNotReached;
  if (input.place.kind === 'store' || ownsAt(viewer, tree, input.place.id)) return null;
  return ctx.words.ownerOnly(roleLabelOf(ctx, input.roleName));
}

/** The host's words for a {@link judgePlacedGrant} reason code. */
function refusalWords(ctx: NetworkTeamCtx, reason: string, roleName: string, missing: string): string {
  if (reason.startsWith('PLACE_CEILING')) return ctx.words.placeNotReached;
  // An owner-marker or wildcard set: the store's own sentence for it.
  if (reason.startsWith('OWNER_PROTECTED')) return messagesOf(ctx.config, ctx.locale).governance.ownerProtected;
  // A level that does not fit the place is a role that is not there (E-Q4).
  if (reason.startsWith('SCOPE_CEILING')) return missing;
  return ctx.words.roleNotHeld(roleLabelOf(ctx, roleName));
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

/**
 * The words a refusal names a role by: a seeded role's label in the reader's
 * language (the one the roster shows), a store's own role by its own name.
 */
export function roleLabelOf(ctx: NetworkTeamCtx, roleName: string): string {
  const catalog = ctx.config.catalog;
  const kind = isCatalogTemplate({ roles: catalog.roleTemplates }, roleName) ? 'SYSTEM' : 'CUSTOM';
  return createRoleDisplay(catalog, catalog.tenantRoleSeeds, ctx.locale)({ name: roleName, description: null, kind })
    .displayName;
}
