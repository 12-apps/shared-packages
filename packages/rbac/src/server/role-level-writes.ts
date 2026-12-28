/**
 * The role writes under role levels (FUT-8301), for a host whose `levels` port
 * is bound. Each check runs BEFORE the write it guards and throws the host's
 * sentence:
 *
 * - R-P3 / R-P9: who may write a role of a level, and a store's write to a
 *   role of its network refused (`networkRole`, 403).
 * - R-P4: a name taken at the same place, whatever the capitals, and a role of
 *   every store against a store's own role, either way round (409).
 * - E-P1: a level change that leaves holders where the role no longer exists,
 *   holders named (409). C-P5: archiving a role anybody holds, pending invites
 *   included (409).
 *
 * After a create, rename or archive the `org:` grants naming the role are
 * re-resolved by the one rule in `./role-chain`.
 */
import { messagesOf, RbacApiError, type RbacServerConfig } from './context';
import type { RbacLevelMessages, RbacLevelsPort } from './levels';
import { resolveRbacCopy } from '../core/copy';
import {
  checkRoleWriteAuthority,
  DEFAULT_ROLE_LEVEL,
  holdersOutsideLevel,
  isRoleLevel,
  placeWithin,
  roleNameTaken,
  type NamedRole,
  type RoleHolder,
  type RoleLevel,
  type RoleWriter,
} from '../role-levels';

import { CHAIN_ASSIGNMENT_SELECT, CHAIN_LINK_MEMBER_SELECT, CHAIN_ROLE_SELECT, type ChainRoleRow } from './chain-db';
import {
  chainPlace,
  chainRoleKey,
  chainRootOf,
  chainRootsOf,
  reresolveChainGrants,
  resolveChainRoles,
  type ChainDeps,
} from './role-chain';

type LevelConfig = Pick<RbacServerConfig, 'levels' | 'scopeParent' | 'warmScope' | 'directory' | 'messages'>;

/** One call's view of the level writes: the chain, the port and the reader's words. */
export interface LevelWriteCtx {
  deps: ChainDeps;
  port: RbacLevelsPort;
  messages: RbacLevelMessages;
  duplicateRoleName: string;
  directory: RbacServerConfig['directory'];
  /** The live row this call's caller already read, so the judge does not read it again. */
  known?: ChainRoleRow;
}

/** The level-write context of a config, or null when the port is unbound. */
export function levelWriteCtx(config: LevelConfig, locale?: string): LevelWriteCtx | null {
  const port = config.levels;
  if (!port) return null;
  return {
    deps: {
      chainDb: port.db,
      ...(config.scopeParent ? { scopeParent: config.scopeParent } : {}),
      ...(config.warmScope ? { warmScope: config.warmScope } : {}),
    },
    port,
    messages: resolveRbacCopy(port.messages, locale),
    duplicateRoleName: messagesOf(config, locale).duplicateRoleName,
    directory: config.directory,
  };
}

/** Where a role writer stands: its kind, its place id and its root's. */
interface WriterPlace {
  writer: RoleWriter;
  placeId: string;
  rootId: string;
}

async function writerPlace(ctx: LevelWriteCtx, scope: string): Promise<WriterPlace> {
  const root = await chainRootOf(scope, ctx.deps);
  const placeId = chainPlace(scope) ?? scope;
  const rootId = chainPlace(root) ?? placeId;
  if (root === scope) return { writer: 'root', placeId, rootId };
  return { writer: scope.startsWith('org:') ? 'group' : 'store', placeId, rootId };
}

function refuseAuthority(ctx: LevelWriteCtx, code: 'ROOT_ONLY' | 'NETWORK_ROLE' | 'LEVEL_OWNER'): never {
  if (code === 'NETWORK_ROLE') throw new RbacApiError(403, ctx.messages.networkRole);
  if (code === 'ROOT_ONLY') throw new RbacApiError(403, ctx.messages.rootOnly);
  throw new RbacApiError(400, ctx.messages.levelOwner);
}

function parseLevel(ctx: LevelWriteCtx, raw: unknown, fallback: RoleLevel): RoleLevel {
  if (raw === undefined) return fallback;
  if (!isRoleLevel(raw)) throw new RbacApiError(400, ctx.messages.invalidLevel);
  return raw;
}

/** The roles a candidate name is compared against (R-P4), the one being written left out. */
async function namedRoles(
  ctx: LevelWriteCtx,
  name: string,
  owner: { id: string; isRoot: boolean; rootId: string },
  excludeId?: string,
): Promise<NamedRole[]> {
  const client = await ctx.deps.chainDb();
  const rows = await client.role.findMany({
    where: { name: { equals: name, mode: 'insensitive' }, archivedAt: null },
    select: CHAIN_ROLE_SELECT,
  });
  const candidates = rows.filter(
    (row): row is ChainRoleRow & { clientId: string; level: RoleLevel } =>
      row.id !== excludeId && row.clientId !== null && isRoleLevel(row.level),
  );
  // A store elsewhere in the network matters only to a role of the root: its
  // chains are walked once each, all at once.
  const elsewhere = candidates.filter((row) => row.clientId !== owner.id && row.clientId !== owner.rootId);
  const roots = owner.isRoot ? await chainRootsOf(elsewhere.map((row) => row.clientId), ctx.deps) : new Map<string, string>();
  const named: NamedRole[] = [];
  for (const row of candidates) {
    const sameOwner = row.clientId === owner.id;
    const ownerIsRoot = row.clientId === owner.rootId;
    const inNetwork = sameOwner || ownerIsRoot || roots.get(row.clientId) === `org:${owner.rootId}`;
    if (inNetwork) named.push({ name: row.name, level: row.level, ownerIsRoot, sameOwner });
  }
  return named;
}

async function assertNameFree(
  ctx: LevelWriteCtx,
  candidate: { name: string; level: RoleLevel },
  place: WriterPlace,
  excludeId?: string,
): Promise<void> {
  const ownerIsRoot = place.writer === 'root';
  const others = await namedRoles(ctx, candidate.name, { id: place.placeId, isRoot: ownerIsRoot, rootId: place.rootId }, excludeId);
  if (roleNameTaken({ ...candidate, ownerIsRoot }, others)) {
    throw new RbacApiError(409, ctx.duplicateRoleName);
  }
}

function judgeAuthority(ctx: LevelWriteCtx, place: WriterPlace, level: RoleLevel): void {
  // Below the root only one-store roles are written (R-P3).
  if (place.writer !== 'root' && level !== 'one_store') refuseAuthority(ctx, 'ROOT_ONLY');
  const verdict = checkRoleWriteAuthority({
    writer: place.writer,
    level,
    // A role written at the writer's own place: the root's, or that store's.
    owner: place.writer === 'store' ? 'store' : 'root',
    ownerReachable: place.writer !== 'group',
  });
  if (!verdict.ok) refuseAuthority(ctx, verdict.code);
}

/**
 * Judge a role about to be created at `scope`, and answer its level. Absent,
 * the level is the one this place creates: a role of every store at the root,
 * a store's own role elsewhere.
 */
export async function judgeRoleCreate(
  ctx: LevelWriteCtx,
  scope: string,
  input: { name: string; level?: unknown },
): Promise<RoleLevel> {
  const place = await writerPlace(ctx, scope);
  const level = parseLevel(ctx, input.level, place.writer === 'root' ? DEFAULT_ROLE_LEVEL : 'one_store');
  judgeAuthority(ctx, place, level);
  await assertNameFree(ctx, { name: input.name, level }, place);
  return level;
}

async function liveRole(ctx: LevelWriteCtx, id: string): Promise<ChainRoleRow | null> {
  if (ctx.known?.id === id) return ctx.known;
  const client = await ctx.deps.chainDb();
  const [row] = await client.role.findMany({ where: { id, archivedAt: null }, select: CHAIN_ROLE_SELECT });
  return row ?? null;
}

/**
 * The role `id` as the writer at `scope` may change it, or null when it is not
 * theirs to see (the caller's 404). A role of the writer's network is refused.
 */
async function ownRole(ctx: LevelWriteCtx, id: string, scope: string, place: WriterPlace): Promise<ChainRoleRow | null> {
  const row = await liveRole(ctx, id);
  if (row === null || row.clientId === null) return null;
  if (row.clientId === place.placeId) return row;
  const above = row.clientId === place.rootId || placeWithin(scope, `org:${row.clientId}`, ctx.deps.scopeParent ?? (() => null));
  if (above) refuseAuthority(ctx, place.writer === 'store' ? 'NETWORK_ROLE' : 'ROOT_ONLY');
  return null;
}

async function userLabels(ctx: LevelWriteCtx, ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const users = await ctx.directory.getUsers([...new Set(ids)]);
  return new Map(users.map((user) => [user.id, user.name ?? user.email]));
}

async function inviteHolders(ctx: LevelWriteCtx, role: ChainRoleRow): Promise<RoleHolder[]> {
  if (!ctx.port.pendingInvites) return [];
  const invites = (await ctx.port.pendingInvites([role.name])).filter((invite) => invite.roleNames.includes(role.name));
  if (invites.length === 0) return [];
  // One read for every invite: each holds `role` only where it resolves to it.
  const resolved = await resolveChainRoles(
    ctx.deps,
    invites.map((invite) => ({ name: role.name, scope: invite.scope })),
  );
  return invites
    .filter((invite) => resolved.get(chainRoleKey({ name: role.name, scope: invite.scope }))?.id === role.id)
    .map((invite) => ({
      label: invite.email,
      isLeaf: !invite.scope.startsWith('org:'),
      ownerIsPlace: chainPlace(invite.scope) === role.clientId,
    }));
}

/** Everybody who holds `role`: members, `org:` grants, and pending invites. */
async function roleHolders(ctx: LevelWriteCtx, role: ChainRoleRow): Promise<RoleHolder[]> {
  const client = await ctx.deps.chainDb();
  const [links, grants] = await Promise.all([
    client.membershipRole.findMany({ where: { roleId: role.id }, select: CHAIN_LINK_MEMBER_SELECT }),
    client.roleAssignment.findMany({
      where: { roleName: { in: [role.name] }, roleClientId: role.clientId ?? '', scope: { startsWith: 'org:' } },
      select: CHAIN_ASSIGNMENT_SELECT,
    }),
  ]);
  const active = links.filter((link) => link.membership.active);
  const labels = await userLabels(ctx, [...active.map((l) => l.membership.userId), ...grants.map((g) => g.userId)]);
  const label = (userId: string): string => labels.get(userId) ?? userId;
  return [
    ...active.map((link) => ({
      label: label(link.membership.userId),
      isLeaf: true,
      ownerIsPlace: link.membership.clientId === role.clientId,
    })),
    ...grants.map((grant) => ({
      label: label(grant.userId),
      isLeaf: false,
      ownerIsPlace: chainPlace(grant.scope) === role.clientId,
    })),
    ...(await inviteHolders(ctx, role)),
  ];
}

/** What an update needs after its write: the role before, and the level to store. */
interface RoleUpdatePlan {
  before: ChainRoleRow;
  level: RoleLevel;
}

/**
 * Judge an update of role `id` at `scope`: who may change it, its new name,
 * and a level change against its holders (E-P1). Null when the role is not
 * the writer's (the caller answers 404).
 */
export async function judgeRoleUpdate(
  ctx: LevelWriteCtx,
  id: string,
  scope: string,
  input: { name: string; level?: unknown },
): Promise<RoleUpdatePlan | null> {
  const place = await writerPlace(ctx, scope);
  const before = await ownRole(ctx, id, scope, place);
  if (before === null) return null;
  const current = isRoleLevel(before.level) ? before.level : DEFAULT_ROLE_LEVEL;
  // A store's own role in a network is a one-store role; an older row still
  // stored with the default level is moved to it on its next write.
  const level = parseLevel(ctx, input.level, place.writer === 'store' ? 'one_store' : current);
  judgeAuthority(ctx, place, level);
  await assertNameFree(ctx, { name: input.name, level }, place, id);
  if (level !== current) {
    const outside = holdersOutsideLevel(level, await roleHolders(ctx, before));
    if (outside.length > 0) throw new RbacApiError(409, ctx.messages.heldOutside(outside));
  }
  return { before, level };
}

/**
 * Judge archiving role `id` at `scope` (C-P5): refused while anybody holds it,
 * pending invites included. Null when the role is not the writer's.
 */
export async function judgeRoleArchive(ctx: LevelWriteCtx, id: string, scope: string): Promise<ChainRoleRow | null> {
  const place = await writerPlace(ctx, scope);
  const role = await ownRole(ctx, id, scope, place);
  if (role === null) return null;
  const holders = [...new Set((await roleHolders(ctx, role)).map((holder) => holder.label))];
  if (holders.length > 0) throw new RbacApiError(409, ctx.messages.roleInUse(holders));
  return role;
}

/**
 * After the write: re-resolve the `org:` grants of every name touched, so each
 * lands on the role the rule now picks. The level is not written here: the
 * role write itself carried it (R1-code-2).
 */
export async function settleRoleWrite(ctx: LevelWriteCtx, names: readonly string[]): Promise<void> {
  await reresolveChainGrants(ctx.deps, names);
}
