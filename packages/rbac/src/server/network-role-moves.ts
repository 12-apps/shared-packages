/**
 * A store's roles when it joins, leaves or founds a network (FUT-8308, R-P11
 * to R-P13 of the FUT-8066 contract). One function per event, each ONE chain
 * transaction of bulk statements: all of it or nothing, no write per row.
 *
 * Nobody's permissions at the store change: a person keeps every link to the
 * same role row, or gets a link to a copy carrying the same permissions. The
 * roles reach the store afterwards through the one chain rule
 * (`./role-chain`, `./engine`): a store's own role grants there, a root's
 * "Todas as lojas" role grants in every store below it. This file adds no rule
 * of its own and invalidates no cache: the RBAC triggers mark the rows these
 * statements touch (ADR 0229), and the host moves the tree.
 *
 * The host runs each one inside the transaction that moves the store in its
 * tree (the `...InTx` form takes that transaction), so the tree and the roles
 * move together or not at all; the plain form opens a transaction of its own.
 * SYSTEM roles (the owner role and every ready tier role the host derives a
 * member's tier from by its exact name at the store) are never renamed and
 * never moved: they stay at the store. Only CUSTOM roles are renamed or move.
 * A store born inside a network is still seeded its SYSTEM roles by the host;
 * only its CUSTOM roles come from the network, by the chain rule.
 */
import { randomUUID } from 'node:crypto';

import type { RbacChainDb, RbacChainTx, RbacRoleRename } from './chain-db';
import { MEMBERSHIP_ROLE_SELECT, MEMBERSHIP_SELECT, ROLE_SELECT, type RoleRow } from './db';
import { parseRolePermissions } from './permissions-format';

export type RbacRoleMoveCode = 'RENAME_NOT_BOUND' | 'NETWORK_HAS_ROLES';

/** A move the package refuses before writing anything. */
export class RbacRoleMoveError extends Error {
  readonly code: RbacRoleMoveCode;

  constructor(code: RbacRoleMoveCode, message: string) {
    super(message);
    this.name = 'RbacRoleMoveError';
    this.code = code;
  }
}

export interface RoleJoinInput {
  storeId: string;
  /** The network's root place id: the owner of its "Todas as lojas" roles. */
  rootId: string;
  /** The store's name, the ending of a renamed role: "<papel> (<loja>)". */
  storeName: string;
  /** The owner roles by name (the host's `ownerRoles`): never renamed. */
  ownerRoles: readonly string[];
}

export interface RoleJoinResult {
  renamed: { id: string; from: string; to: string }[];
}

export type RoleLeaveInput = RoleJoinInput;

export interface RoleLeaveResult {
  /** The network role each copy was made from, to the copy's id. */
  copies: { from: string; id: string; name: string }[];
  renamed: { id: string; from: string; to: string }[];
}

export interface RoleNetworkFromStoreInput {
  storeId: string;
  /** The new network's root place id: it holds no role yet. */
  rootId: string;
}

const fold = (name: string): string => name.toLowerCase();

/** `<name> (<ending>)`, or `<name> (<ending> 2)`, … : the first not in `taken`. */
function freeName(name: string, ending: string, taken: Set<string>): string {
  for (let n = 1; ; n += 1) {
    const candidate = n === 1 ? `${name} (${ending})` : `${name} (${ending} ${n})`;
    if (!taken.has(fold(candidate))) {
      taken.add(fold(candidate));
      return candidate;
    }
  }
}

function samePermissions(a: string, b: string): boolean {
  const left = parseRolePermissions(a);
  const right = parseRolePermissions(b);
  if (left === '*' || right === '*') return left === right;
  return left.length === right.length && [...left].sort().join('\n') === [...right].sort().join('\n');
}

/**
 * A role the move never renames nor moves: a SYSTEM role (the host reads a
 * member's tier from it by its exact name at the store), a locked one, or an
 * owner role by name.
 */
function stays(role: RoleRow, owners: ReadonlySet<string>): boolean {
  return role.kind !== 'CUSTOM' || role.locked || owners.has(fold(role.name));
}

/** The root's live "Todas as lojas" roles, and every row of the store (archived ones too: their names are taken). */
async function readRoles(tx: RbacChainTx, input: { storeId: string; rootId: string }): Promise<{ network: RoleRow[]; store: RoleRow[] }> {
  const network = await tx.role.findMany({
    where: { clientId: input.rootId, level: 'every_store', archivedAt: null },
    select: ROLE_SELECT,
  });
  const store = await tx.role.findMany({ where: { clientId: input.storeId }, select: ROLE_SELECT });
  return { network, store };
}

function binding(tx: RbacChainTx): NonNullable<RbacChainTx['renameRoles']> {
  if (!tx.renameRoles) {
    throw new RbacRoleMoveError('RENAME_NOT_BOUND', 'The host has not bound renameRoles on its chain transaction.');
  }
  return tx.renameRoles.bind(tx);
}

/**
 * R-P11: the store's roles become "Só da loja" (`one_store`). Each CUSTOM one
 * whose name the network's "Todas as lojas" roles already use, changed or not,
 * is renamed in place to "<papel> (<loja>)": its id, its people and every host
 * row keyed by it stay, so its permissions are the same by construction, and
 * the network's version comes in beside it. SYSTEM roles keep their names, so
 * the host's tier, seat count and owner readers see the same rows. At most
 * four statements: two reads, the renames in one, the level. Refused before
 * any write only when a rename is needed and `renameRoles` is unbound.
 */
export function rolesOnStoreJoin(db: RbacChainDb, input: RoleJoinInput): Promise<RoleJoinResult> {
  return db.$transaction((tx) => rolesOnStoreJoinInTx(tx, input));
}

/** `rolesOnStoreJoin` inside the caller's transaction (the one moving the tree). */
export async function rolesOnStoreJoinInTx(tx: RbacChainTx, input: RoleJoinInput): Promise<RoleJoinResult> {
  const { network, store } = await readRoles(tx, input);
  const networkNames = new Set(network.map((role) => fold(role.name)));
  const owners = new Set(input.ownerRoles.map(fold));
  const taken = new Set([...network, ...store].map((role) => fold(role.name)));
  const renamed: RoleJoinResult['renamed'] = [];
  for (const role of store) {
    if (!networkNames.has(fold(role.name)) || stays(role, owners)) continue;
    renamed.push({ id: role.id, from: role.name, to: freeName(role.name, input.storeName, taken) });
  }
  if (renamed.length > 0) await binding(tx)(renamed.map(({ id, to }): RbacRoleRename => ({ id, name: to })));
  await tx.role.updateMany({ where: { clientId: input.storeId }, data: { level: 'one_store' } });
  return { renamed };
}

interface LeavePlan {
  /** The network role id -> the store role its links move to. */
  target: Map<string, string>;
  copies: (RoleLeaveResult['copies'][number] & { aside: boolean })[];
  renamed: RoleLeaveResult['renamed'];
}

/**
 * Which store role stands for each network role once the store leaves: its own
 * SYSTEM, locked or owner role of that name when the permissions match, else a
 * new copy (named aside, as CUSTOM, when such a role holds the name; a CUSTOM
 * row holding it is renamed).
 */
function planLeave(network: RoleRow[], store: RoleRow[], input: RoleLeaveInput): LeavePlan {
  const owners = new Set(input.ownerRoles.map(fold));
  const taken = new Set([...network, ...store].map((role) => fold(role.name)));
  const byName = new Map(store.map((role) => [fold(role.name), role]));
  const plan: LeavePlan = { target: new Map(), copies: [], renamed: [] };
  for (const role of network) {
    const own = byName.get(fold(role.name));
    const ownOwner = own !== undefined && stays(own, owners);
    if (ownOwner && samePermissions(own.permissions, role.permissions)) {
      plan.target.set(role.id, own.id);
      continue;
    }
    if (own && !ownOwner) plan.renamed.push({ id: own.id, from: own.name, to: freeName(own.name, input.storeName, taken) });
    const copy = { from: role.id, id: randomUUID(), name: ownOwner ? freeName(role.name, input.storeName, taken) : role.name, aside: ownOwner };
    plan.copies.push(copy);
    plan.target.set(role.id, copy.id);
  }
  return plan;
}

/** The store's own copy of each network role, as it is that day. */
function copyRows(network: RoleRow[], copies: LeavePlan['copies'], storeId: string) {
  const source = new Map(network.map((role) => [role.id, role]));
  return copies.map((copy) => {
    const role = source.get(copy.from)!;
    return {
      id: copy.id,
      clientId: storeId,
      name: copy.name,
      permissions: role.permissions,
      description: role.description,
      isTemplate: false,
      // A copy named aside is no ready role of the catalog's name: it is the store's own.
      kind: copy.aside ? 'CUSTOM' : role.kind,
      locked: role.locked,
      level: 'every_store' as const,
    };
  });
}

/**
 * R-P12: the store keeps its own roles and gets its own copy of each of the
 * network's "Todas as lojas" roles, as it is that day; its people's links to
 * those roles move to the copies. "Só a gerência" roles do not go with it.
 * The store's own SYSTEM, locked or owner role of the same name, when it
 * carries the same permissions, stands for the network's (else the copy is
 * named aside); a CUSTOM row of the store holding a copy's name (an archived
 * one) is renamed out of the way. Its own roles become "Todas as
 * lojas" of a standalone store again; its SYSTEM roles keep their names. At
 * most nine statements.
 *
 * People from above lose the store when the host moves it out of the tree:
 * their grants are judged against the tree at each resolve.
 */
export function rolesOnStoreLeave(db: RbacChainDb, input: RoleLeaveInput): Promise<RoleLeaveResult> {
  return db.$transaction((tx) => rolesOnStoreLeaveInTx(tx, input));
}

/** `rolesOnStoreLeave` inside the caller's transaction (the one moving the tree). */
export async function rolesOnStoreLeaveInTx(tx: RbacChainTx, input: RoleLeaveInput): Promise<RoleLeaveResult> {
  const { network, store } = await readRoles(tx, input);
  const { target, copies, renamed } = planLeave(network, store, input);
  const memberships = await tx.membership.findMany({ where: { clientId: input.storeId }, select: MEMBERSHIP_SELECT });
  const links = await tx.membershipRole.findMany({
    where: { membership: { clientId: input.storeId } },
    select: MEMBERSHIP_ROLE_SELECT,
  });
  const membershipOf = new Map(memberships.map((m) => [m.userId, m.id]));
  const moved = links.flatMap((link) => {
    const to = target.get(link.role.id);
    const membershipId = membershipOf.get(link.membership.userId);
    return to && membershipId ? [{ membershipId, from: link.role.id, to }] : [];
  });
  if (renamed.length > 0) await binding(tx)(renamed.map(({ id, to }) => ({ id, name: to })));
  if (copies.length > 0) {
    await tx.role.createMany({ data: copyRows(network, copies, input.storeId), skipDuplicates: false });
  }
  if (moved.length > 0) {
    await tx.membershipRole.createMany({
      data: moved.map(({ membershipId, to }) => ({ membershipId, roleId: to })),
      skipDuplicates: true,
    });
    await tx.membershipRole.deleteMany({
      where: { OR: moved.map(({ membershipId, from }) => ({ membershipId, roleId: from })) },
    });
  }
  await tx.role.updateMany({ where: { clientId: input.storeId }, data: { level: 'every_store' } });
  return { copies: copies.map(({ from, id, name }) => ({ from, id, name })), renamed };
}

/**
 * R-P13: the first network made from a store takes the store's CUSTOM roles
 * as its "Todas as lojas" roles. Those rows move to the root whole, ids kept,
 * so the store's people keep every link and reach the same permissions through
 * the chain rule once the store sits under the root (run it in the
 * transaction that moves the tree). The SYSTEM and locked roles, the owner
 * role among them, stay at the store as "Só da loja", so the host's tier and
 * owner readers see the same rows. Refused when the root holds a role
 * already. Three statements.
 */
export function rolesOnNetworkFromStore(db: RbacChainDb, input: RoleNetworkFromStoreInput): Promise<{ moved: number }> {
  return db.$transaction((tx) => rolesOnNetworkFromStoreInTx(tx, input));
}

/** `rolesOnNetworkFromStore` inside the caller's transaction (the one moving the tree). */
export async function rolesOnNetworkFromStoreInTx(tx: RbacChainTx, input: RoleNetworkFromStoreInput): Promise<{ moved: number }> {
  const existing = await tx.role.findMany({ where: { clientId: input.rootId }, select: ROLE_SELECT, take: 1 });
  if (existing.length > 0) {
    throw new RbacRoleMoveError('NETWORK_HAS_ROLES', `The network ${input.rootId} already has roles.`);
  }
  const { count } = await tx.role.updateMany({
    where: { clientId: input.storeId, kind: { in: ['CUSTOM'] }, locked: false },
    data: { clientId: input.rootId, level: 'every_store' },
  });
  await tx.role.updateMany({ where: { clientId: input.storeId }, data: { level: 'one_store' } });
  return { moved: count };
}
