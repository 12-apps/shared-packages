/**
 * The network's Papéis (FUT-8315): the read and the three writes behind react
 * `NetworkRolesPort`. Nothing here is a new rule.
 *
 * - The read is the network team's tree, holdings and invites
 *   (`./network-team-tree`), with each role built by `./role-records`, as the
 *   store's chain read builds it.
 * - A write is judged at the place the role lives at: the root for a role of
 *   every store or of the management, and its store for a store's own role.
 *   The writer needs the roles permission there, which a manager above it
 *   holds too (R-P3). Then the existing judges of `./role-level-writes` and the
 *   role store's own writes run, each settled or undone as `/roles` does.
 * - A check (`validateOnly`) runs every judge and writes nothing.
 */
import { LEVEL_OF_PANEL, type PanelLevel } from '../panel-level';

import { CHAIN_ROLE_SELECT, type ChainRoleRow } from './chain-db';
import { RbacApiError, messagesOf, type RbacActor, type RbacServerConfig } from './context';
import type { GrantGovernance } from './grant-governance';
import { networkViewer, ownsAt } from './network-team-judge';
import { scopeOfPlace, type RbacNetworkInvite, type RbacNetworkPlace } from './network-team-port';
import {
  networkGates,
  placesHolding,
  readHoldings,
  readTree,
  viewerPermissions,
  type NetworkTeamCtx,
  type NetworkTree,
} from './network-team-tree';
import { judgeRoleArchive, judgeRoleCreate, judgeRoleUpdate, levelWriteCtx, type LevelWriteCtx } from './role-level-writes';
import { panelRows, peopleHolding, resolvesTo, roleRecordBuilder, type RoleRecordOf } from './role-records';
import { tierNamesOf, type RolesStore } from './roles-store';
import { withInvites, type RoleWriteOptions } from './roles-store-levels';
import { ownerRolesOf } from './roster-policy';

/** One holder of a network role: a person, or a pending invite (react `NetworkRoleHolder`). */
export interface NetworkRolesHolder {
  key: string;
  label: string;
  placeId: string;
  invite: boolean;
}

/** One role of the network (react `NetworkRoleRecord`). */
export type NetworkRolesRecord = RoleRecordOf<NetworkRolesHolder> & {
  /** A role of every store that is given only at a store itself. */
  onlyAtStore?: boolean;
};

/** The wire shape of react's `NetworkRolesSnapshot`. */
export interface NetworkRolesRead {
  places: RbacNetworkPlace[];
  roles: NetworkRolesRecord[];
  viewer: {
    /** The places where the viewer holds the roles permission. */
    managePlaceIds: string[];
    /** The viewer's permissions where they manage roles; `'*'` for an owner of the network. */
    permissions: string[] | '*';
  };
}

/** What a write is asked to do, as the wire's body gives it. */
export interface NetworkRoleWrite {
  validateOnly?: boolean | undefined;
  name: string;
  description: string | null;
  permissions: string[];
  level: PanelLevel;
  storeId?: string | undefined;
}

/** What every write answers: the role, and whether it was only a check (no id for a checked create). */
export interface NetworkRoleWritten {
  id: string | null;
  validateOnly: boolean;
}

/** The role store and the grant rules the writes run through. */
export interface NetworkRolesDeps {
  governance: GrantGovernance;
  roles: RolesStore;
}

export async function readNetworkRoles(ctx: NetworkTeamCtx, actor: RbacActor): Promise<NetworkRolesRead> {
  const tree = await readTree(ctx, actor);
  const permissions = await viewerPermissions(ctx, actor, tree);
  const gates = networkGates(ctx);
  const managed = placesHolding(permissions, gates.manageRoles);
  // People are shown only where the viewer reads the team or manages roles;
  // the places above those are shown without people, as the team read does.
  const readable = new Set([...placesHolding(permissions, gates.readTeam), ...managed]);
  if (readable.size === 0) throw new RbacApiError(403, messagesOf(ctx.config, ctx.locale).forbidden);
  const visible = new Set([...readable].flatMap((id) => [id, ...tree.ancestors(id)]));
  const { holdings: all, roles: live } = await readHoldings(ctx, tree);
  const holdings = all.filter((holding) => readable.has(holding.placeId));
  const [identities, invites] = await Promise.all([
    ctx.config.directory.getUsers([...new Set(holdings.map((holding) => holding.userId))]),
    ctx.port.invites ? ctx.port.invites(tree.places.filter((place) => readable.has(place.id)).map((place) => place.id)) : [],
  ]);
  const names = new Map(identities.map((identity) => [identity.id, identity]));
  const nameOf = (userId: string) => names.get(userId)?.name ?? names.get(userId)?.email ?? userId;
  const record = roleRecordBuilder(ctx, tree);
  const leafOnly = new Set(ctx.config.catalog.governance.leafOnlyRoles);
  const rows = panelRows(tree, live).filter((row) => row.clientId !== null && visible.has(row.clientId));
  const roles = rows.flatMap((row) => {
    const holders = [
      ...peopleHolding(tree, live, holdings, row, nameOf),
      ...inviteHolding(tree, live, invites, row).filter((holder) => readable.has(holder.placeId)),
    ];
    const built: NetworkRolesRecord | null = record(row, holders);
    if (built === null) return [];
    return [built.level === 'stores' && leafOnly.has(row.name) ? { ...built, onlyAtStore: true } : built];
  });
  const viewer = networkViewer(ctx, actor, permissions, all);
  const managedSet = new Set(managed);
  return {
    places: tree.places.filter((place) => visible.has(place.id)),
    roles,
    viewer: {
      managePlaceIds: tree.places.filter((place) => managedSet.has(place.id)).map((place) => place.id),
      permissions: ownsAt(viewer, tree, tree.root.id)
        ? '*'
        : [...new Set(managed.flatMap((placeId) => [...(permissions.get(placeId) ?? [])]))].sort(),
    },
  };
}

/** The pending invites holding this row: each access naming it where it resolves to it. */
function inviteHolding(
  tree: NetworkTree,
  live: readonly ChainRoleRow[],
  invites: readonly RbacNetworkInvite[],
  row: ChainRoleRow,
): NetworkRolesHolder[] {
  return invites.flatMap((invite) =>
    invite.accesses
      .filter((access) => access.roles.some((role) => resolvesTo(tree, live, { placeId: access.placeId, role }, row)))
      .map((access) => ({ key: invite.id, label: invite.email, placeId: access.placeId, invite: true })),
  );
}

/** One write's view: the network, the viewer's permissions per place, and the level judges. */
interface WriteCtx {
  net: NetworkTeamCtx;
  deps: NetworkRolesDeps;
  actor: RbacActor;
  tree: NetworkTree;
  permissions: ReadonlyMap<string, ReadonlySet<string>>;
  levels: LevelWriteCtx;
  /** What the role store's judges add: the network's pending invites as holders. */
  options: RoleWriteOptions;
}

async function writeCtx(net: NetworkTeamCtx, deps: NetworkRolesDeps, actor: RbacActor): Promise<WriteCtx> {
  const tree = await readTree(net, actor);
  const permissions = await viewerPermissions(net, actor, tree);
  const config = net.config as RbacServerConfig;
  const options: RoleWriteOptions = { pendingInvites: networkPendingInvites(net, tree) };
  const levels = config.levels ? levelWriteCtx({ ...config, levels: withInvites(config.levels, options) }, net.locale) : null;
  if (!levels) throw new Error('network roles: the levels port is bound');
  return { net, deps, actor, tree, permissions, levels, options };
}

/**
 * The network's pending invites as the level judges count holders (E-P1,
 * C-P5): one per access, at its place's scope. Read only when a judge asks,
 * which is a delete or a level change.
 */
function networkPendingInvites(net: NetworkTeamCtx, tree: NetworkTree): RoleWriteOptions['pendingInvites'] {
  const invites = net.port.invites?.bind(net.port);
  if (!invites) return undefined;
  return async (roleNames) => {
    const wanted = new Set(roleNames);
    const all = await invites(tree.places.map((place) => place.id));
    return all.flatMap((invite) =>
      invite.accesses.flatMap((access) => {
        const place = tree.byId.get(access.placeId);
        const roles = access.roles.filter((name) => wanted.has(name));
        return place && roles.length > 0 ? [{ email: invite.email, scope: scopeOfPlace(place), roleNames: roles }] : [];
      }),
    );
  };
}

const messages = (w: WriteCtx) => messagesOf(w.net.config, w.net.locale);

/** A refusal about the name, carried on the name field (the panel shows it there). */
function onName(status: number, message: string): RbacApiError {
  return new RbacApiError(status, message, [{ path: 'name', message }]);
}

/**
 * The writer must hold the roles permission at the role's place (at it or
 * above it). A writer who manages roles only below it is a store writing a
 * role of its network (`networkRole`); one who manages none is forbidden.
 */
function authorize(w: WriteCtx, place: RbacNetworkPlace): void {
  const manage = networkGates(w.net).manageRoles;
  if (w.permissions.get(place.id)?.has(manage)) return;
  if (placesHolding(w.permissions, manage).length > 0) throw new RbacApiError(403, w.levels.messages.networkRole);
  throw new RbacApiError(403, messages(w).forbidden);
}

/** The place a role of this level lives at: the root, or its store (404 for a store the network lacks). */
function placeOf(w: WriteCtx, input: Pick<NetworkRoleWrite, 'level' | 'storeId'>): RbacNetworkPlace {
  if (input.level !== 'store') return w.tree.root;
  const store = input.storeId === undefined ? undefined : w.tree.byId.get(input.storeId);
  if (!store || store.kind !== 'store') throw new RbacApiError(404, messages(w).notFound);
  return store;
}

/** A name a custom role may not take: a template's or a membership tier's (409, on the name). */
function assertFreeName(w: WriteCtx, name: string, current?: string): void {
  if (name === current) return;
  const reserved = w.deps.governance.isTemplateRoleName(name) || tierNamesOf(w.net.config).has(name);
  if (reserved) throw onName(409, messages(w).reservedRoleName);
}

/** The governance rules at the place, against the writer's permissions there (escalation, SoD, owner marker). */
async function judgePermissions(w: WriteCtx, place: RbacNetworkPlace, input: NetworkRoleWrite, template: boolean) {
  await w.deps.governance.assertCanWriteRoleAt(
    {
      clientId: place.id,
      permissions: w.permissions.get(place.id) ?? new Set<string>(),
      isLeaf: input.level !== 'management',
      template,
    },
    { name: input.name, permissions: input.permissions },
  );
}

/** A name already taken answers 409 on the name field. */
async function named<T>(w: WriteCtx, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof RbacApiError && error.status === 409 && !error.problems) {
      const message = error.message;
      if (message === w.levels.duplicateRoleName || message === messages(w).reservedRoleName) throw onName(409, message);
    }
    throw error;
  }
}

export async function createNetworkRole(
  net: NetworkTeamCtx,
  deps: NetworkRolesDeps,
  actor: RbacActor,
  input: NetworkRoleWrite,
): Promise<NetworkRoleWritten> {
  const w = await writeCtx(net, deps, actor);
  const place = placeOf(w, input);
  authorize(w, place);
  assertFreeName(w, input.name);
  await judgePermissions(w, place, input, false);
  const level = LEVEL_OF_PANEL[input.level];
  if (input.validateOnly === true) {
    await named(w, () => judgeRoleCreate(w.levels, place.id, { name: input.name, level }));
    return { id: null, validateOnly: true };
  }
  const role = await named(w, () =>
    deps.roles.createTenantRole(place.id, { name: input.name, description: input.description, permissions: input.permissions, level }, net.locale),
  );
  return { id: role.id, validateOnly: false };
}

/** The live role `id` of this network, or the 404. */
async function networkRole(w: WriteCtx, id: string): Promise<{ row: ChainRoleRow; place: RbacNetworkPlace }> {
  const client = await w.net.chain.chainDb();
  const [row] = await client.role.findMany({
    where: { id, archivedAt: null, clientId: { in: w.tree.places.map((place) => place.id) } },
    select: CHAIN_ROLE_SELECT,
  });
  const place = row?.clientId ? w.tree.byId.get(row.clientId) : undefined;
  if (!row || !place) throw new RbacApiError(404, messages(w).roleNotFound);
  return { row, place };
}

/** An owner role is nobody's to change here (R-P5). */
function assertNotOwner(w: WriteCtx, row: ChainRoleRow): void {
  if (ownerRolesOf(w.net.config).includes(row.name)) throw new RbacApiError(403, messages(w).templateNotEditable);
}

export async function updateNetworkRole(
  net: NetworkTeamCtx,
  deps: NetworkRolesDeps,
  actor: RbacActor,
  id: string,
  input: NetworkRoleWrite,
): Promise<NetworkRoleWritten> {
  const w = await writeCtx(net, deps, actor);
  const { row, place } = await networkRole(w, id);
  authorize(w, place);
  assertNotOwner(w, row);
  const level = LEVEL_OF_PANEL[input.level];
  // A role's owner never moves: a store's own role stays that store's, the others the root's.
  if (placeOf(w, input).id !== place.id) throw new RbacApiError(400, w.levels.messages.levelOwner);
  if (deps.governance.isTemplateRoleName(row.name)) return updateSystemRole(w, row, place, input, level);
  assertFreeName(w, input.name, row.name);
  await judgePermissions(w, place, input, false);
  const writeInput = { name: input.name, description: input.description, permissions: input.permissions, level };
  const written =
    input.validateOnly === true
      ? await named(w, () => judgeRoleUpdate({ ...w.levels, known: row }, id, place.id, { name: input.name, level }))
      : await named(w, () => deps.roles.updateTenantRole(id, place.id, writeInput, net.locale, { ...w.options, known: row }));
  if (written === null) throw new RbacApiError(404, messages(w).roleNotFound);
  return { id, validateOnly: input.validateOnly === true };
}

/**
 * A system role keeps its name and its level; its description and permissions
 * are the place's override of the template, judged as one.
 */
async function updateSystemRole(
  w: WriteCtx,
  row: ChainRoleRow,
  place: RbacNetworkPlace,
  input: NetworkRoleWrite,
  level: string,
): Promise<NetworkRoleWritten> {
  if (input.name !== row.name) throw onName(409, messages(w).reservedRoleName);
  if (level !== row.level) throw new RbacApiError(400, messages(w).templateNotEditable);
  w.deps.governance.assertEditableTemplateName(row.name);
  await judgePermissions(w, place, input, true);
  if (input.validateOnly !== true) {
    await w.deps.roles.upsertTemplateOverride(
      place.id,
      row.name,
      { description: input.description, permissions: input.permissions },
      w.net.locale,
    );
  }
  return { id: row.id, validateOnly: input.validateOnly === true };
}

export async function deleteNetworkRole(
  net: NetworkTeamCtx,
  deps: NetworkRolesDeps,
  actor: RbacActor,
  id: string,
  validateOnly: boolean,
): Promise<NetworkRoleWritten> {
  const w = await writeCtx(net, deps, actor);
  const { row, place } = await networkRole(w, id);
  authorize(w, place);
  assertNotOwner(w, row);
  if (deps.governance.isTemplateRoleName(row.name)) throw new RbacApiError(400, messages(w).templateNotEditable);
  const archived = validateOnly
    ? (await judgeRoleArchive({ ...w.levels, known: row }, id, place.id)) !== null
    : await deps.roles.deleteTenantRole(id, place.id, net.locale, { ...w.options, known: row });
  if (!archived) throw new RbacApiError(404, messages(w).roleNotFound);
  return { id, validateOnly };
}
