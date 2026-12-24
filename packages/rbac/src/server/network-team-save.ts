/**
 * The network team's one-act save (FUT-8305, ADR 0267): explicit grants and
 * revokes of a role at a place, for many people at once. This file JUDGES the
 * batch: every problem is collected with its path and one refusal writes
 * nothing (ADR 0248). The write is `./network-team-write`.
 */
import type { ChainRoleRow } from './chain-db';
import { RbacApiError, type RbacActor } from './context';
import type { InputProblem } from './problems';
import { heldFromAbove, judgeAtPlace, networkViewer, type NetworkViewer } from './network-team-judge';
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
        ? ctx.words.grantAndRevoke(entry.role)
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
  const [permissions, { holdings, members, disabled, enrolled, roles }] = await Promise.all([
    viewerPermissions(ctx, actor, tree),
    readHoldings(ctx, tree),
  ]);
  const viewer = networkViewer(ctx, actor, permissions, holdings);
  const entries = mergeEntries(input);
  const inside = entries.filter((entry) => tree.byId.has(entry.place));
  const outside = entries
    .filter((entry) => !tree.byId.has(entry.place))
    .map((entry) => ({ path: `${entry.path}.place`, message: ctx.words.placeOutside }));
  const userIds = [...new Set(input.people.map((person) => person.userId))];
  // A person enrolled at a store of the tree has a user row (the membership's
  // key), so only the others are looked up: a save among the network's own
  // people reads no user (FUT-8306, the statement budget).
  const strangers = userIds.filter((id) => !enrolled.has(id));
  const identities = strangers.length > 0 ? await ctx.config.directory.getUsers(strangers) : [];
  const judged = inside.map((entry) => {
    const place = tree.byId.get(entry.place) as RbacNetworkPlace;
    return { entry, place, role: treeRole(tree, roles, entry.role, place) };
  });
  const known = new Set([...enrolled, ...identities.map((identity) => identity.id)]);
  const unknown = input.people.flatMap((person, i) =>
    known.has(person.userId) ? [] : [{ path: `people.${i}.userId`, message: ctx.words.unknownPerson }],
  );
  const problemsNaming = (nameOf: (id: string) => string) => [
    ...unknown,
    ...outside,
    ...entryProblems(ctx, tree, viewer, judged, { holdings, disabled, nameOf }),
  ];
  if (problemsNaming((id) => id).length > 0) {
    // A refusal names the people it is about: their names are read only then.
    const names = new Map([
      ...identities.map((identity) => [identity.id, identity.name ?? identity.email] as const),
      ...(await namesOf(ctx, userIds.filter((id) => enrolled.has(id)))),
    ]);
    throw new RbacApiError(422, ctx.words.saveRefused, problemsNaming((id) => names.get(id) ?? id));
  }
  const tier: RbacActorTier = {
    role: null,
    isPlatformActor: platformActorOf(actor),
    userId: actor.userId,
    isBounded: boundedByCeiling(actor),
  };
  return { ...planOf(tree, judged, holdings, members), tier };
}

/** The names a refusal shows, by user id: the name, else the e-mail. */
async function namesOf(ctx: NetworkTeamCtx, userIds: readonly string[]): Promise<Map<string, string>> {
  const identities = userIds.length > 0 ? await ctx.config.directory.getUsers(userIds) : [];
  return new Map(identities.map((identity) => [identity.id, identity.name ?? identity.email]));
}

function planOf(
  tree: NetworkTree,
  judged: readonly Judged[],
  holdings: readonly NetworkHolding[],
  members: ReadonlyMap<string, string>,
): Omit<NetworkSavePlan, 'tier'> {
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
