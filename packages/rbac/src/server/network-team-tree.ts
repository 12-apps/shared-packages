/**
 * The network's tree and what the network-team read and save share: the
 * context one request runs in, and the walk of a place to the root. The walk
 * is the host's tree (`RbacNetworkPort.places`), so a place outside it is no
 * place of the network.
 */
import { resolveRbacCopy } from '../core/copy';

import { CHAIN_ASSIGNMENT_SELECT } from './chain-db';
import { RbacApiError, gatesOf, messagesOf, type RbacActor, type RbacServerConfig } from './context';
import { MEMBERSHIP_ROLE_SELECT, MEMBERSHIP_SELECT } from './db';
import type { RbacGuards } from './guards';
import { scopeOfPlace, type RbacNetworkMessages, type RbacNetworkPlace, type RbacNetworkPort } from './network-team-port';
import { chainDepsOf, chainPlace, type ChainDeps } from './role-chain';

/** One request's view of the network team: the config, the ports and the reader's words. */
export interface NetworkTeamCtx<P extends string = string> {
  config: RbacServerConfig<P>;
  guards: RbacGuards<P>;
  port: RbacNetworkPort;
  chain: ChainDeps;
  words: RbacNetworkMessages;
  locale?: string;
}

/** The network-team context of a config, or null unless both `network` and `levels` are bound. */
export function networkTeamCtx<P extends string>(
  config: RbacServerConfig<P>,
  guards: RbacGuards<P>,
  locale?: string,
): NetworkTeamCtx<P> | null {
  const port = config.network;
  const chain = chainDepsOf(config);
  if (!port || !chain) return null;
  return {
    config,
    guards,
    port,
    chain,
    words: resolveRbacCopy(port.messages, locale),
    ...(locale === undefined ? {} : { locale }),
  };
}

export interface NetworkTree {
  /** In the host's order: root first, a place after its parent. */
  places: readonly RbacNetworkPlace[];
  root: RbacNetworkPlace;
  byId: ReadonlyMap<string, RbacNetworkPlace>;
  /** The ids above a place, nearest first; the root last. */
  ancestors(placeId: string): string[];
}

/** The deepest a walk goes before the tree is taken for a cycle. */
const MAX_DEPTH = 64;

/** The actor's network, or the 404 when the tenant is in none. */
export async function readTree(ctx: NetworkTeamCtx, actor: RbacActor): Promise<NetworkTree> {
  const places = await ctx.port.places(actor.tenantId);
  const root = places.find((place) => place.parentId === null);
  if (!root) throw new RbacApiError(404, messagesOf(ctx.config, ctx.locale).notFound);
  const byId = new Map(places.map((place) => [place.id, place]));
  const ancestors = (placeId: string): string[] => {
    const out: string[] = [];
    let current = byId.get(placeId)?.parentId ?? null;
    while (current !== null && out.length < MAX_DEPTH && byId.has(current)) {
      out.push(current);
      current = byId.get(current)?.parentId ?? null;
    }
    return out;
  };
  return { places, root, byId, ancestors };
}

/** The viewer's permissions at every place of the tree, read once per place. */
export async function viewerPermissions(
  ctx: NetworkTeamCtx,
  actor: RbacActor,
  tree: NetworkTree,
): Promise<Map<string, ReadonlySet<string>>> {
  const sets = await Promise.all(
    tree.places.map((place) => ctx.guards.getActorPermissions(actor, scopeOfPlace(place))),
  );
  return new Map(tree.places.map((place, index) => [place.id, sets[index] as ReadonlySet<string>]));
}

/** The places where the viewer holds `permission`. */
export function placesHolding(
  permissions: ReadonlyMap<string, ReadonlySet<string>>,
  permission: string,
): string[] {
  return [...permissions].filter(([, set]) => set.has(permission)).map(([placeId]) => placeId);
}

/** The gate permissions in force, for this module's callers. */
export const networkGates = (ctx: NetworkTeamCtx) => gatesOf(ctx.config);

/** One role held at one place: an access's unit, as stored. */
export interface NetworkHolding {
  userId: string;
  placeId: string;
  role: string;
}

/** The memberships at the tree's stores, the save's enrolment check. */
interface NetworkHoldings {
  holdings: NetworkHolding[];
  /** `"<userId> <storeId>"` of every active membership at a store of the tree. */
  members: ReadonlySet<string>;
  /** `"<userId> <storeId>"` of every disabled membership: the store's own call, never the network's. */
  disabled: ReadonlySet<string>;
}

const memberKey = (userId: string, storeId: string): string => `${userId} ${storeId}`;

/**
 * Who holds what in the tree: the membership links at its stores (an active
 * membership, never the customer tier) and the `org:` grants at its groups and
 * root, with the disabled memberships the save refuses to grant on. Three
 * reads, whatever the tree's size.
 */
export async function readHoldings(ctx: NetworkTeamCtx, tree: NetworkTree): Promise<NetworkHoldings> {
  const storeIds = tree.places.filter((place) => place.kind === 'store').map((place) => place.id);
  const orgPlaces = tree.places.filter((place) => place.kind !== 'store');
  const [db, chain] = await Promise.all([ctx.config.db(), ctx.chain.chainDb()]);
  const [memberships, links, grants] = await Promise.all([
    storeIds.length === 0
      ? Promise.resolve([])
      : db.membership.findMany({ where: { clientId: { in: storeIds } }, select: MEMBERSHIP_SELECT }),
    storeIds.length === 0
      ? Promise.resolve([])
      : db.membershipRole.findMany({
          where: { membership: { clientId: { in: storeIds } } },
          select: MEMBERSHIP_ROLE_SELECT,
        }),
    orgPlaces.length === 0
      ? Promise.resolve([])
      : chain.roleAssignment.findMany({
          where: { scope: { in: orgPlaces.map(scopeOfPlace) } },
          select: CHAIN_ASSIGNMENT_SELECT,
        }),
  ]);
  const keysOf = (active: boolean) =>
    new Set(memberships.filter((row) => row.active === active).map((row) => memberKey(row.userId, row.clientId)));
  const members = keysOf(true);
  const customer = ctx.config.customerRole;
  const atStores = links
    .filter((link) => members.has(memberKey(link.membership.userId, link.membership.clientId)))
    .filter((link) => link.role.name !== customer)
    .map((link) => ({ userId: link.membership.userId, placeId: link.membership.clientId, role: link.role.name }));
  const atOrgs = grants.map((grant) => ({
    userId: grant.userId,
    placeId: chainPlace(grant.scope) ?? grant.scope,
    role: grant.roleName,
  }));
  return { holdings: [...atStores, ...atOrgs], members, disabled: keysOf(false) };
}
