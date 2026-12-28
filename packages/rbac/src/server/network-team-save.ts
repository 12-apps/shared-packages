/**
 * The network team's one-act save (FUT-8305, ADR 0267): explicit grants and
 * revokes of a role at a place, for many people at once. This file JUDGES the
 * batch: every problem is collected with its path and one refusal writes
 * nothing (ADR 0248). The write is `./network-team-write`.
 */
import type { ChainRoleRow, RbacChainTx } from './chain-db';
import { RbacApiError, type RbacActor } from './context';
import type { MembershipRow } from './db';
import type { InputProblem } from './problems';
import { heldFromAbove, judgeAtPlace, networkViewer, roleLabelOf, type NetworkViewer } from './network-team-judge';
import {
  type NetworkAccessSaveInput,
  type NetworkRoleAtPlace,
  type RbacNetworkPlace,
} from './network-team-port';
import {
  readHoldings,
  readTree,
  treeRole,
  viewerPermissions,
  type NetworkHolding,
  type NetworkHoldings,
  type NetworkTeamCtx,
  type NetworkTree,
} from './network-team-tree';
import { boundedByCeiling, platformActorOf, type RbacActorTier } from './roster-policy';

/** One role given or taken at one place, after R-Q6's merge. */
export interface NetworkChange {
  userId: string;
  place: RbacNetworkPlace;
  roleName: string;
  /** What the chain rule resolved at the place; set once the batch passed. */
  role: ChainRoleRow;
  /** Whether it changes anything: a grant not held yet, a revoke of a role held. */
  changes: boolean;
}

export interface NetworkSavePlan {
  tree: NetworkTree;
  grants: NetworkChange[];
  revokes: NetworkChange[];
  /** The (person, store) pairs a store grant needs a membership for (item 11). */
  enrol: { userId: string; storeId: string; role: string }[];
  /** `"<userId> <storeId>"` of the active memberships the plan read, to their ids: the links' targets. */
  members: ReadonlyMap<string, string>;
  /** The writer, for the store's own ownership rules inside the write. */
  tier: RbacActorTier;
  /**
   * The people new to the tree the save gives an access to, with their input
   * path: read by nobody before the write, whose user key on the membership or
   * the grant it inserts is their existence check (FUT-8306).
   */
  unverified: { userId: string; path: string }[];
  /** Every membership at the tree's stores, as the plan read them: handed to a host's `roleGrantsCheck`. */
  memberships: readonly MembershipRow[];
}

/** What the save judges against besides who holds what: the tree and the viewer's permissions. */
interface NetworkSaveView {
  tree: NetworkTree;
  permissions: Awaited<ReturnType<typeof viewerPermissions>>;
}

interface Entry {
  path: string;
  userId: string;
  kind: 'grant' | 'revoke';
  place: string;
  role: string;
}

const holdingKey = (userId: string, placeId: string, role: string): string => `${userId}|${placeId}|${role}`;

/** R-Q6: one entry per person, place, role and kind, the first path kept. */
function mergeEntries(input: NetworkAccessSaveInput): Entry[] {
  const merged = new Map<string, Entry>();
  input.people.forEach((person, i) => {
    const add = (kind: Entry['kind'], list: readonly NetworkRoleAtPlace[]) =>
      list.forEach((item, j) => {
        const key = `${kind}|${holdingKey(person.userId, item.place, item.role)}`;
        if (!merged.has(key)) {
          merged.set(key, { path: `people.${i}.${kind}.${j}`, userId: person.userId, kind, ...item });
        }
      });
    add('grant', person.grant);
    add('revoke', person.revoke);
  });
  return [...merged.values()];
}

interface Judged {
  entry: Entry;
  place: RbacNetworkPlace;
  role: ChainRoleRow | null;
}

/** What the batch is judged against: who holds what, the disabled memberships, the names. */
interface Standing {
  holdings: readonly NetworkHolding[];
  disabled: ReadonlySet<string>;
  nameOf: (userId: string) => string;
}

/**
 * The person's own refusal at the place: a store grant on a disabled membership
 * (turning it back on is the store's call, never a silent side effect), or an
 * access above the place the viewer does not manage (item 15).
 */
function personProblem(
  ctx: NetworkTeamCtx,
  tree: NetworkTree,
  viewer: NetworkViewer,
  standing: Standing,
  { entry, place }: Judged,
): string | null {
  if (entry.kind === 'grant' && standing.disabled.has(`${entry.userId} ${place.id}`)) {
    return ctx.words.memberDisabled(standing.nameOf(entry.userId));
  }
  const above = heldFromAbove(ctx, tree, viewer, standing.holdings, { userId: entry.userId, placeId: place.id });
  return above ? ctx.words.fromAbove(standing.nameOf(entry.userId)) : null;
}

/** The problems of the batch's entries, each at its own path. */
function entryProblems(
  ctx: NetworkTeamCtx,
  tree: NetworkTree,
  viewer: NetworkViewer,
  judged: readonly Judged[],
  standing: Standing,
): InputProblem[] {
  const granted = new Set(
    judged.filter((j) => j.entry.kind === 'grant').map((j) => holdingKey(j.entry.userId, j.place.id, j.entry.role)),
  );
  return judged.flatMap((item) => {
    const { entry, place, role } = item;
    const message =
      (entry.kind === 'revoke' && granted.has(holdingKey(entry.userId, place.id, entry.role))
        ? ctx.words.grantAndRevoke(roleLabelOf(ctx, entry.role))
        : null) ??
      judgeAtPlace(ctx, tree, viewer, { kind: entry.kind, place, roleName: entry.role, role }) ??
      personProblem(ctx, tree, viewer, standing, item);
    return message === null ? [] : [{ path: entry.path, message }];
  });
}

/**
 * Judge the batch, or throw the 422 with every problem. Answers what the write
 * does: the changes, and the memberships it creates for a store access.
 */
export async function planNetworkSave(
  ctx: NetworkTeamCtx,
  actor: RbacActor,
  input: NetworkAccessSaveInput,
): Promise<NetworkSavePlan> {
  const tree = await readTree(ctx, actor);
  const [permissions, held] = await Promise.all([viewerPermissions(ctx, actor, tree), readHoldings(ctx, tree)]);
  return judgeNetworkSave(ctx, actor, input, { view: { tree, permissions }, held });
}

/** The tree and the viewer's permissions, read before the save's one transaction (FUT-9038). */
export async function viewNetworkSave(ctx: NetworkTeamCtx, actor: RbacActor): Promise<NetworkSaveView> {
  const tree = await readTree(ctx, actor);
  return { tree, permissions: await viewerPermissions(ctx, actor, tree) };
}

/** {@link planNetworkSave} inside the save's one transaction: who holds what read through `tx`. */
export async function planNetworkSaveIn(
  ctx: NetworkTeamCtx,
  actor: RbacActor,
  input: NetworkAccessSaveInput,
  { view, tx }: { view: NetworkSaveView; tx: RbacChainTx },
): Promise<NetworkSavePlan> {
  return judgeNetworkSave(ctx, actor, input, { view, held: await readHoldings(ctx, view.tree, tx) });
}

async function judgeNetworkSave(
  ctx: NetworkTeamCtx,
  actor: RbacActor,
  input: NetworkAccessSaveInput,
  { view: { tree, permissions }, held }: { view: NetworkSaveView; held: NetworkHoldings },
): Promise<NetworkSavePlan> {
  const { holdings, members, disabled, enrolled, roles } = held;
  const viewer = networkViewer(ctx, actor, permissions, holdings);
  const entries = mergeEntries(input);
  const inside = entries.filter((entry) => tree.byId.has(entry.place));
  const outside = entries
    .filter((entry) => !tree.byId.has(entry.place))
    .map((entry) => ({ path: `${entry.path}.place`, message: ctx.words.placeOutside }));
  const userIds = [...new Set(input.people.map((person) => person.userId))];
  // Nobody is looked up before the write (FUT-8306, the statement budget). A
  // person with a membership or a grant in the tree has a user row (its key); a
  // person new to the tree given an access is checked by the write itself, the
  // user key of the membership or grant it inserts. Only a newcomer the save
  // writes nothing for (a revoke alone) is read here.
  const known = new Set([...enrolled, ...holdings.map((holding) => holding.userId)]);
  const granted = new Set(inside.filter((entry) => entry.kind === 'grant').map((entry) => entry.userId));
  const strangers = userIds.filter((id) => !known.has(id));
  const idle = strangers.filter((id) => !granted.has(id));
  const found = idle.length > 0 ? await ctx.config.directory.getUsers(idle) : [];
  const judged = inside.map((entry) => {
    const place = tree.byId.get(entry.place) as RbacNetworkPlace;
    return { entry, place, role: treeRole(tree, roles, entry.role, place) };
  });
  const problemsNaming = (exists: (id: string) => boolean, nameOf: (id: string) => string) => [
    ...unknownPeople(ctx, input, exists),
    ...outside,
    ...entryProblems(ctx, tree, viewer, judged, { holdings, disabled, nameOf }),
  ];
  const presumed = new Set([...known, ...found.map((identity) => identity.id), ...strangers.filter((id) => granted.has(id))]);
  if (problemsNaming((id) => presumed.has(id), (id) => id).length > 0) {
    // A refusal names the people it is about, and says who does not exist:
    // the directory is read only then.
    const names = await namesOf(ctx, userIds);
    throw new RbacApiError(
      422,
      ctx.words.saveRefused,
      problemsNaming((id) => known.has(id) || names.has(id), (id) => names.get(id) ?? id),
    );
  }
  const tier: RbacActorTier = {
    role: null,
    isPlatformActor: platformActorOf(actor),
    userId: actor.userId,
    isBounded: boundedByCeiling(actor),
  };
  const unverified = input.people.flatMap((person, i) =>
    strangers.includes(person.userId) && granted.has(person.userId) ? [{ userId: person.userId, path: `people.${i}.userId` }] : [],
  );
  return { ...planOf(tree, judged, holdings, members), tier, unverified, memberships: held.memberships };
}

/** The 422 problems of the people who do not exist, at their input paths. */
function unknownPeople(
  ctx: NetworkTeamCtx,
  input: NetworkAccessSaveInput,
  exists: (userId: string) => boolean,
): InputProblem[] {
  return input.people.flatMap((person, i) =>
    exists(person.userId) ? [] : [{ path: `people.${i}.userId`, message: ctx.words.unknownPerson }],
  );
}

/** The names a refusal shows, by user id: the name, else the e-mail. */
export async function namesOf(ctx: NetworkTeamCtx, userIds: readonly string[]): Promise<Map<string, string>> {
  const identities = userIds.length > 0 ? await ctx.config.directory.getUsers(userIds) : [];
  return new Map(identities.map((identity) => [identity.id, identity.name ?? identity.email]));
}

function planOf(
  tree: NetworkTree,
  judged: readonly Judged[],
  holdings: readonly NetworkHolding[],
  members: ReadonlyMap<string, string>,
): Omit<NetworkSavePlan, 'tier' | 'unverified' | 'memberships'> {
  const held = new Set(holdings.map((holding) => holdingKey(holding.userId, holding.placeId, holding.role)));
  const change = ({ entry, place, role }: Judged): NetworkChange => {
    const isHeld = held.has(holdingKey(entry.userId, place.id, entry.role));
    return {
      userId: entry.userId,
      place,
      roleName: entry.role,
      role: role as ChainRoleRow,
      changes: entry.kind === 'grant' ? !isHeld : isHeld,
    };
  };
  const grants = judged.filter((j) => j.entry.kind === 'grant').map(change);
  const revokes = judged.filter((j) => j.entry.kind === 'revoke').map(change);
  const enrol = new Map<string, { userId: string; storeId: string; role: string }>();
  for (const grant of grants) {
    const key = `${grant.userId} ${grant.place.id}`;
    if (grant.place.kind !== 'store' || members.has(key) || enrol.has(key)) continue;
    enrol.set(key, { userId: grant.userId, storeId: grant.place.id, role: grant.roleName });
  }
  return { tree, grants, revokes, enrol: [...enrol.values()], members };
}
