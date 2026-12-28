/**
 * The network's tree and what the network-team read and save share: the
 * context one request runs in, and the walk of a place to the root. The walk
 * is the host's tree (`RbacNetworkPort.places`), so a place outside it is no
 * place of the network.
 */
import { resolveRbacCopy } from '../core/copy';

import { CHAIN_ASSIGNMENT_SELECT, CHAIN_LINK_SELECT, CHAIN_ROLE_SELECT, type ChainRoleRow, type RbacChainReads, type RbacChainTx } from './chain-db';
import { RbacApiError, gatesOf, messagesOf, type RbacActor, type RbacServerConfig } from './context';
import { MEMBERSHIP_SELECT, type MembershipRow } from './db';
import type { RbacGuards } from './guards';
import {
  scopeOfPlace,
  type RbacNetworkInvite,
  type RbacNetworkMessages,
  type RbacNetworkPlace,
  type RbacNetworkPort,
} from './network-team-port';
import { chainDepsOf, chainPlace, pickChainRole, type ChainDeps } from './role-chain';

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
  const tree = treeOf(await ctx.port.places(actor.tenantId));
  if (!tree) throw new RbacApiError(404, messagesOf(ctx.config, ctx.locale).notFound);
  return tree;
}

/** The tree of the host's places, or null when they hold no root (a tenant in no network). */
export function treeOf(places: readonly RbacNetworkPlace[]): NetworkTree | null {
  const root = places.find((place) => place.parentId === null);
  if (!root) return null;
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

/** What a network read shows: people only where the viewer reads, places above those without them. */
interface ReadableView {
  /** The places whose people and invites the viewer reads. */
  readable: ReadonlySet<string>;
  /** Those places and every place above them, the places the read answers. */
  visible: ReadonlySet<string>;
  /** The pending invites at the readable places; none when the host binds no invites. */
  invites: () => Promise<readonly RbacNetworkInvite[]>;
}

/**
 * The one rule both network reads apply (FUT-8305, FUT-8315): 403 where the
 * viewer reads nowhere; else the readable places, those with every place
 * above them, and the invites at the readable places only.
 */
export function readableView(ctx: NetworkTeamCtx, tree: NetworkTree, readablePlaces: Iterable<string>): ReadableView {
  const readable = new Set(readablePlaces);
  if (readable.size === 0) throw new RbacApiError(403, messagesOf(ctx.config, ctx.locale).forbidden);
  const visible = new Set([...readable].flatMap((id) => [id, ...tree.ancestors(id)]));
  const ids = tree.places.filter((place) => readable.has(place.id)).map((place) => place.id);
  const invites = () => (ctx.port.invites ? ctx.port.invites(ids) : Promise.resolve([]));
  return { readable, visible, invites };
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
export interface NetworkHoldings {
  holdings: NetworkHolding[];
  /** `"<userId> <storeId>"` of every active membership at a store of the tree, to its id. */
  members: ReadonlyMap<string, string>;
  /** `"<userId> <storeId>"` of every disabled membership: the store's own call, never the network's. */
  disabled: ReadonlySet<string>;
  /** Every user with a membership at a store of the tree, active or not: their user row exists. */
  enrolled: ReadonlySet<string>;
  /** The live roles owned at the tree's places: what the panel lists and a grant resolves to. */
  roles: ChainRoleRow[];
  /** Every membership at the tree's stores, as read: what a host's `roleGrantsCheck` is handed (FUT-9038). */
  memberships: MembershipRow[];
}

/**
 * The chain's reads through `tx` (`RbacChainTx.chainReads`, FUT-9038). A host
 * that set `roleGrantsCheckIsolation` without binding them is refused here,
 * before the save reads or writes anything: reading on the root client would
 * leave who holds what outside the transaction the level is asked for.
 */
export function chainReadsOf(tx: RbacChainTx): RbacChainReads {
  if (!tx.chainReads) {
    throw new Error(
      'rbac network save: roleGrantsCheckIsolation is set, but the chain transaction does not bind chainReads (RbacChainTx.chainReads)',
    );
  }
  return tx.chainReads;
}

export const memberKey = (userId: string, storeId: string): string => `${userId} ${storeId}`;

/**
 * Who holds what in the tree: the membership links at its stores (an active
 * membership, never the customer tier, a live role) and the `org:` grants at
 * its groups and root, with the disabled memberships the save refuses to grant
 * on, and the live roles of the tree's places. Four flat statements at once,
 * whatever the tree's size (FUT-8306); a fifth only for a link to a live role
 * owned outside the tree. With `tx`, all of them through it: the network
 * save's one transaction (`roleGrantsCheckIsolation`, FUT-9038).
 */
export async function readHoldings(ctx: NetworkTeamCtx, tree: NetworkTree, tx?: RbacChainTx): Promise<NetworkHoldings> {
  const storeIds = tree.places.filter((place) => place.kind === 'store').map((place) => place.id);
  const orgPlaces = tree.places.filter((place) => place.kind !== 'store');
  const [db, chain] = tx ? [tx, chainReadsOf(tx)] : await Promise.all([ctx.config.db(), ctx.chain.chainDb()]);
  const [memberships, links, grants, roles] = await Promise.all([
    storeIds.length === 0
      ? Promise.resolve([])
      : db.membership.findMany({ where: { clientId: { in: storeIds } }, select: MEMBERSHIP_SELECT }),
    storeIds.length === 0
      ? Promise.resolve([])
      : chain.membershipRole.findMany({
          // A link to an archived role is no holding (archiving keeps its links),
          // so the join leaves it out here, never in a read of its own (R1 F3).
          where: { membership: { clientId: { in: storeIds } }, role: { archivedAt: null } },
          select: CHAIN_LINK_SELECT,
        }),
    orgPlaces.length === 0
      ? Promise.resolve([])
      : chain.roleAssignment.findMany({
          where: { scope: { in: orgPlaces.map(scopeOfPlace) } },
          select: CHAIN_ASSIGNMENT_SELECT,
        }),
    chain.role.findMany({
      where: { clientId: { in: tree.places.map((place) => place.id) }, archivedAt: null },
      select: CHAIN_ROLE_SELECT,
    }),
  ]);
  const active = memberships.filter((row) => row.active);
  const members = new Map(active.map((row) => [memberKey(row.userId, row.clientId), row.id]));
  const byMembership = new Map(active.map((row) => [row.id, row]));
  const roleById = new Map(roles.map((role) => [role.id, role]));
  const outside = [...new Set(links.map((link) => link.roleId).filter((id) => !roleById.has(id)))];
  if (outside.length > 0) {
    const others = await chain.role.findMany({ where: { id: { in: outside }, archivedAt: null }, select: CHAIN_ROLE_SELECT });
    others.forEach((role) => roleById.set(role.id, role));
  }
  const customer = ctx.config.customerRole;
  const atStores = links.flatMap((link) => {
    const membership = byMembership.get(link.membershipId);
    const role = roleById.get(link.roleId);
    if (!membership || !role || role.name === customer) return [];
    return [{ userId: membership.userId, placeId: membership.clientId, role: role.name }];
  });
  const atOrgs = grants.map((grant) => ({
    userId: grant.userId,
    placeId: chainPlace(grant.scope) ?? grant.scope,
    role: grant.roleName,
  }));
  const disabled = new Set(
    memberships.filter((row) => !row.active).map((row) => memberKey(row.userId, row.clientId)),
  );
  const enrolled = new Set(memberships.map((row) => row.userId));
  return { holdings: [...atStores, ...atOrgs], members, disabled, enrolled, roles, memberships };
}

/** The role a name resolves to at a place of the tree: the place's own, else the root's (R2-2). */
export function treeRole(tree: NetworkTree, roles: readonly ChainRoleRow[], name: string, place: RbacNetworkPlace) {
  return pickChainRole(roles, name, { place: place.id, root: tree.root.id });
}
