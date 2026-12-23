/**
 * The network team's read (FUT-8305): who has which access at each place the
 * viewer may read, by person or by place, in one answer. An access is shown at
 * its origin, the place it was given at (R-Q2); a place's block counts the
 * people given an access above it (T-Q2). Invites ride along and count in no
 * number (R-Q12).
 */
import { CHAIN_ROLE_SELECT, type ChainRoleRow } from './chain-db';
import { RbacApiError, messagesOf, type RbacActor, type RbacUserIdentity } from './context';
import { judgeAtPlace, managesAt, networkViewer, type NetworkViewer } from './network-team-judge';
import type {
  NetworkTeamBlock,
  NetworkTeamPerson,
  NetworkTeamRole,
  NetworkTeamSnapshot,
  RbacNetworkAccess,
} from './network-team-port';
import { scopeOfPlace } from './network-team-port';
import {
  networkGates,
  placesHolding,
  readHoldings,
  readTree,
  viewerPermissions,
  type NetworkHolding,
  type NetworkTeamCtx,
  type NetworkTree,
} from './network-team-tree';
import { chainRoleKey, resolveChainRoles } from './role-chain';
import { createRoleDisplay } from './role-display';

export type NetworkTeamView = 'person' | 'place';

const PANEL_LEVEL: Record<string, NetworkTeamRole['level']> = {
  every_store: 'stores',
  management: 'management',
  one_store: 'store',
};

/** How many first names a block's "from above" line carries. */
const FROM_ABOVE_NAMES = 2;

export async function readNetworkTeam(
  ctx: NetworkTeamCtx,
  actor: RbacActor,
  view: NetworkTeamView,
): Promise<NetworkTeamSnapshot> {
  const tree = await readTree(ctx, actor);
  const permissions = await viewerPermissions(ctx, actor, tree);
  const readable = new Set(placesHolding(permissions, networkGates(ctx).readTeam));
  if (readable.size === 0) throw new RbacApiError(403, messagesOf(ctx.config, ctx.locale).forbidden);
  const visible = new Set([...readable].flatMap((id) => [id, ...tree.ancestors(id)]));
  const { holdings } = await readHoldings(ctx, tree);
  const viewer = networkViewer(ctx, actor, permissions, holdings);
  const [roleRows, identities, invites] = await Promise.all([
    readRoles(ctx, tree),
    ctx.config.directory.getUsers([...new Set(holdings.map((holding) => holding.userId))]),
    ctx.port.invites ? ctx.port.invites(tree.places.filter((p) => readable.has(p.id)).map((p) => p.id)) : [],
  ]);
  const roles = panelRoles(ctx, tree, roleRows);
  const names = new Map(identities.map((identity) => [identity.id, identity]));
  const shown = holdings.filter((holding) => readable.has(holding.placeId));
  const snapshot: NetworkTeamSnapshot = {
    places: tree.places.filter((place) => visible.has(place.id)),
    roles,
    people: peopleOf(tree, shown, names),
    invites: [...invites],
    viewer: {
      managePlaceIds: tree.places.filter((place) => managesAt(ctx, viewer, place.id)).map((place) => place.id),
      grantableRoles: await grantableRoles(ctx, tree, viewer, roles),
    },
  };
  if (view === 'place') snapshot.blocks = blocksOf(tree, readable, holdings, names);
  return snapshot;
}

/** The live roles owned at the tree's places: the root's, and each store's own `one_store` role. */
async function readRoles(ctx: NetworkTeamCtx, tree: NetworkTree): Promise<ChainRoleRow[]> {
  const client = await ctx.chain.chainDb();
  const rows = await client.role.findMany({
    where: { clientId: { in: tree.places.map((place) => place.id) }, archivedAt: null },
    select: CHAIN_ROLE_SELECT,
  });
  return rows.filter((row) => row.clientId === tree.root.id || row.level === 'one_store');
}

function panelRoles(ctx: NetworkTeamCtx, tree: NetworkTree, rows: readonly ChainRoleRow[]): NetworkTeamRole[] {
  const catalog = ctx.config.catalog;
  const display = createRoleDisplay(catalog, catalog.tenantRoleSeeds, ctx.locale);
  const templates = new Set(catalog.roleTemplates.map((role) => role.name));
  return rows.flatMap((row) => {
    const level = PANEL_LEVEL[row.level];
    if (level === undefined) return [];
    const kind = templates.has(row.name) ? 'SYSTEM' : 'CUSTOM';
    const label = display({ name: row.name, description: row.description, kind }).displayName;
    const own = row.clientId !== tree.root.id && row.clientId !== null;
    return [{ name: row.name, label, level, ...(own ? { storeId: row.clientId as string } : {}) }];
  });
}

/** The roles the viewer may give at one of the places they manage at least (one read). */
async function grantableRoles(
  ctx: NetworkTeamCtx,
  tree: NetworkTree,
  viewer: NetworkViewer,
  roles: readonly NetworkTeamRole[],
): Promise<string[]> {
  const managed = tree.places.filter((place) => managesAt(ctx, viewer, place.id));
  const names = [...new Set(roles.map((role) => role.name))];
  const requests = managed.flatMap((place) => names.map((name) => ({ name, scope: scopeOfPlace(place) })));
  if (requests.length === 0) return [];
  const resolved = await resolveChainRoles(ctx.chain, requests);
  return names.filter((name) =>
    managed.some((place) => {
      const role = resolved.get(chainRoleKey({ name, scope: scopeOfPlace(place) })) ?? null;
      return role !== null && judgeAtPlace(ctx, tree, viewer, { kind: 'grant', place, roleName: name, role }) === null;
    }),
  );
}

function accessesOf(tree: NetworkTree, held: readonly NetworkHolding[]): RbacNetworkAccess[] {
  return tree.places.flatMap((place) => {
    const roles = [...new Set(held.filter((holding) => holding.placeId === place.id).map((h) => h.role))];
    return roles.length === 0 ? [] : [{ placeId: place.id, roles }];
  });
}

function peopleOf(
  tree: NetworkTree,
  shown: readonly NetworkHolding[],
  names: ReadonlyMap<string, RbacUserIdentity>,
): NetworkTeamPerson[] {
  const byUser = new Map<string, NetworkHolding[]>();
  for (const holding of shown) byUser.set(holding.userId, [...(byUser.get(holding.userId) ?? []), holding]);
  return [...byUser]
    .map(([userId, held]) => {
      const identity = names.get(userId);
      return {
        userId,
        name: identity?.name ?? identity?.email ?? userId,
        email: identity?.email ?? '',
        accesses: accessesOf(tree, held),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function blocksOf(
  tree: NetworkTree,
  readable: ReadonlySet<string>,
  holdings: readonly NetworkHolding[],
  names: ReadonlyMap<string, RbacUserIdentity>,
): NetworkTeamBlock[] {
  const usersAt = (placeIds: ReadonlySet<string>): string[] => [
    ...new Set(holdings.filter((holding) => placeIds.has(holding.placeId)).map((holding) => holding.userId)),
  ];
  const firstName = (userId: string): string => {
    const identity = names.get(userId);
    return (identity?.name ?? identity?.email ?? userId).split(' ')[0] ?? userId;
  };
  return tree.places
    .filter((place) => readable.has(place.id))
    .map((place) => {
      const above = nearestFirst(tree.ancestors(place.id), holdings, firstName);
      return {
        placeId: place.id,
        userIds: usersAt(new Set([place.id])),
        fromAbove: { count: above.length, names: above.slice(0, FROM_ABOVE_NAMES).map(firstName) },
      };
    });
}

/** The people with an access above a place: the nearest place first, then by name (C-Q9's two names). */
function nearestFirst(
  ancestors: readonly string[],
  holdings: readonly NetworkHolding[],
  nameOf: (userId: string) => string,
): string[] {
  const depth = new Map(ancestors.map((placeId, index) => [placeId, index]));
  const nearest = new Map<string, number>();
  for (const holding of holdings) {
    const at = depth.get(holding.placeId);
    if (at === undefined) continue;
    nearest.set(holding.userId, Math.min(at, nearest.get(holding.userId) ?? at));
  }
  return [...nearest.keys()].sort(
    (a, b) => (nearest.get(a) ?? 0) - (nearest.get(b) ?? 0) || nameOf(a).localeCompare(nameOf(b), 'pt-BR'),
  );
}
