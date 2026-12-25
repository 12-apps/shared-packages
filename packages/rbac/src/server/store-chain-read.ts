/**
 * A store's read of the chain above it (FUT-8315): what its Equipe and Papéis
 * show under "Da rede" (react `StoreChainSnapshot`). The store's own manager
 * reads the accesses given above the store, although they cannot read those
 * places in the network team (`./network-team-read`): who works HERE is the
 * store's business; who works elsewhere is not, and it never rides along.
 *
 * A store in no network reads `null`, and both screens stay as they are.
 */
import { isCatalogTemplate } from '../governance';
import type { ChainRoleRow } from './chain-db';
import { RbacApiError, messagesOf, type RbacActor, type RbacUserIdentity } from './context';
import type { RbacNetworkAccess, RbacNetworkPlace } from './network-team-port';
import {
  networkGates,
  readHoldings,
  treeOf,
  treeRole,
  type NetworkHolding,
  type NetworkTeamCtx,
  type NetworkTree,
} from './network-team-tree';
import { parseRolePermissions } from './permissions-format';
import { createRoleDisplay } from './role-display';
import { ownerRolesOf } from './roster-policy';

type ChainLevel = 'stores' | 'management' | 'store';

const CHAIN_LEVEL: Record<string, ChainLevel> = {
  every_store: 'stores',
  management: 'management',
  one_store: 'store',
};

export interface StoreChainRoleHolder {
  key: string;
  label: string;
  placeId: string;
  invite: false;
}

export interface StoreChainRole {
  id: string;
  name: string;
  label: string;
  description: string | null;
  system: boolean;
  owner: boolean;
  level: ChainLevel;
  storeId?: string;
  permissions: readonly string[] | '*';
  holders: StoreChainRoleHolder[];
}

export interface StoreChainPerson {
  userId: string;
  name: string;
  email: string;
  /** The accesses given above the store, in the tree's order. */
  accesses: RbacNetworkAccess[];
}

/** The wire shape of react's `StoreChainSnapshot`. */
export interface StoreChainRead {
  storeId: string;
  places: RbacNetworkPlace[];
  roles: StoreChainRole[];
  viewer: { permissions: readonly string[] };
  people: StoreChainPerson[];
  elsewhere: string[];
  rolesContact: string;
}

export async function readStoreChain(ctx: NetworkTeamCtx, actor: RbacActor): Promise<StoreChainRead | null> {
  const storeId = actor.tenantId;
  const permissions = await ctx.guards.getActorPermissions(actor, storeId);
  if (!permissions.has(networkGates(ctx).readTeam as never)) {
    throw new RbacApiError(403, messagesOf(ctx.config, ctx.locale).forbidden);
  }
  const tree = treeOf(await ctx.port.places(storeId));
  const store = tree?.byId.get(storeId);
  if (!tree || !store || store.kind !== 'store' || store.parentId === null) return null;
  const above = tree.ancestors(storeId);
  const reach = new Set([storeId, ...above]);
  const { holdings, roles: live } = await readHoldings(ctx, tree);
  const here = holdings.filter((holding) => reach.has(holding.placeId));
  const people = new Set(here.map((holding) => holding.userId));
  const contacts = rolesManagers(ctx, tree, live, holdings);
  const identities = await ctx.config.directory.getUsers([...new Set([...people, ...contacts])]);
  const names = new Map(identities.map((identity) => [identity.id, identity]));
  const nameOf = (userId: string) => names.get(userId)?.name ?? names.get(userId)?.email ?? userId;
  return {
    storeId,
    places: tree.places.filter((place) => reach.has(place.id)),
    roles: chainRoles(ctx, tree, storeId, live, here, nameOf),
    viewer: { permissions: [...permissions] },
    people: peopleAbove(tree, new Set(above), here, names, nameOf),
    elsewhere: [
      ...new Set(
        holdings
          .filter((holding) => people.has(holding.userId) && !reach.has(holding.placeId))
          .map((holding) => holding.userId),
      ),
    ],
    rolesContact: contacts.map(nameOf).sort((a, b) => a.localeCompare(b, 'pt-BR'))[0] ?? '',
  };
}

/** The roles the store may see by name: the root's, and the store's own `one_store` ones. */
function chainRoles(
  ctx: NetworkTeamCtx,
  tree: NetworkTree,
  storeId: string,
  live: readonly ChainRoleRow[],
  here: readonly NetworkHolding[],
  nameOf: (userId: string) => string,
): StoreChainRole[] {
  const catalog = ctx.config.catalog;
  const display = createRoleDisplay(catalog, catalog.tenantRoleSeeds, ctx.locale);
  const templates = { roles: catalog.roleTemplates };
  const owners = new Set(ownerRolesOf(ctx.config));
  return live.flatMap((row) => {
    const level = CHAIN_LEVEL[row.level];
    const own = row.clientId === storeId && row.level === 'one_store';
    if (level === undefined || (row.clientId !== tree.root.id && !own)) return [];
    const system = isCatalogTemplate(templates, row.name);
    const holders = here
      .filter((holding) => holding.role === row.name && heldRoleIs(tree, live, holding, row))
      .map((holding) => ({ key: holding.userId, label: nameOf(holding.userId), placeId: holding.placeId, invite: false as const }));
    return [
      {
        id: row.id,
        name: row.name,
        label: display({ name: row.name, description: row.description, kind: system ? 'SYSTEM' : 'CUSTOM' }).displayName,
        description: row.description,
        system,
        owner: owners.has(row.name),
        level,
        ...(own ? { storeId } : {}),
        permissions: parseRolePermissions(row.permissions),
        holders,
      },
    ];
  });
}

/** A holding is of this row when its name resolves to the row at its place (R2-2: the place's own, else the root's). */
function heldRoleIs(tree: NetworkTree, live: readonly ChainRoleRow[], holding: NetworkHolding, row: ChainRoleRow): boolean {
  const place = tree.byId.get(holding.placeId);
  return place !== undefined && treeRole(tree, live, holding.role, place)?.id === row.id;
}

/** Who holds the roles-managing permission at the root: whom a store asks about a chain role. */
function rolesManagers(
  ctx: NetworkTeamCtx,
  tree: NetworkTree,
  live: readonly ChainRoleRow[],
  holdings: readonly NetworkHolding[],
): string[] {
  const manage = networkGates(ctx).manageRoles;
  const holders = holdings.filter((holding) => {
    if (holding.placeId !== tree.root.id) return false;
    const role = treeRole(tree, live, holding.role, tree.root);
    if (!role) return false;
    const granted = parseRolePermissions(role.permissions);
    return granted === '*' || granted.includes(manage);
  });
  return [...new Set(holders.map((holding) => holding.userId))];
}

function peopleAbove(
  tree: NetworkTree,
  above: ReadonlySet<string>,
  here: readonly NetworkHolding[],
  names: ReadonlyMap<string, RbacUserIdentity>,
  nameOf: (userId: string) => string,
): StoreChainPerson[] {
  const byUser = new Map<string, NetworkHolding[]>();
  for (const holding of here) {
    if (above.has(holding.placeId)) byUser.set(holding.userId, [...(byUser.get(holding.userId) ?? []), holding]);
  }
  return [...byUser]
    .map(([userId, held]) => ({
      userId,
      name: nameOf(userId),
      email: names.get(userId)?.email ?? '',
      accesses: tree.places.flatMap((place) => {
        const roles = [...new Set(held.filter((holding) => holding.placeId === place.id).map((h) => h.role))];
        return roles.length === 0 ? [] : [{ placeId: place.id, roles }];
      }),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
