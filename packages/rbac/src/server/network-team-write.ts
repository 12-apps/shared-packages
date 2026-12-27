/**
 * The network save's write (FUT-8305): a judged plan (`./network-team-save`)
 * in ONE transaction, all of it or none, each kind of change one bulk
 * statement. A store access is a membership link to the role the chain rule
 * resolved (the store's own, else the root's); a person with no membership at
 * the store is enrolled in the same transaction (item 11). An access at a group
 * or the network is an `org:` grant carrying the role's owner. A revoke never
 * removes a membership. The audit is one event per access given or taken, at
 * the place: all of them in one statement inside the transaction when the host
 * binds `auditBatch`, else one by one after the commit. A host's
 * `roleGrantsCheck` is asked once for the save's store grants, and its
 * `beforeWrite` runs in the transaction before any of them (FUT-8996). It is
 * handed what the plan read (`RbacRoleGrantsContext`), and with
 * `roleGrantsCheckIsolation` set the plan's reads, the check and the write are
 * ONE transaction at that level (FUT-9038).
 */
import { CHAIN_ASSIGNMENT_SELECT, type RbacChainTx } from './chain-db';
import { RbacApiError, fencedAudit, messagesOf, type RbacActor, type RbacAuditEntry } from './context';
import { MEMBERSHIP_SELECT, isLinkMembershipViolation, isUserForeignKeyViolation } from './db';
import type { NetworkAccessSaveInput, NetworkAccessSaveResult, NetworkRoleAtPlace } from './network-team-port';
import { scopeOfPlace } from './network-team-port';
import {
  namesOf,
  planNetworkSave,
  planNetworkSaveIn,
  viewNetworkSave,
  type NetworkChange,
  type NetworkSavePlan,
} from './network-team-save';
import { chainReadsOf, memberKey, type NetworkTeamCtx } from './network-team-tree';
import { assertOwnershipMayMove, lockTenantOwnership, readOwnership, takesOwnership } from './owner-guard';
import type { RbacRoleGrant, RbacRoleGrantsCheck } from './role-grant-check';
import { ownerRolesOf } from './roster-policy';

const atStore = (change: NetworkChange): boolean => change.place.kind === 'store';
const keyOf = (change: NetworkChange) => ({
  userId: change.userId,
  roleName: change.roleName,
  scope: scopeOfPlace(change.place),
});

/**
 * R-Q7: somebody still holds an owner role at the network's root after the
 * save. Under the root's ownership lock, so two saves can never each take the
 * other's last owner.
 */
async function assertRootKeepsAnOwner(ctx: NetworkTeamCtx, tx: RbacChainTx, plan: NetworkSavePlan): Promise<void> {
  const ownerRoles = new Set(ownerRolesOf(ctx.config));
  const atRoot = (change: NetworkChange) => change.place.id === plan.tree.root.id && ownerRoles.has(change.roleName);
  const taken = plan.revokes.filter((change) => change.changes && atRoot(change));
  if (taken.length === 0) return;
  await lockTenantOwnership(tx, plan.tree.root.id, ownerRoles);
  const grants = await tx.roleAssignment.findMany({
    where: { scope: { in: [scopeOfPlace(plan.tree.root)] }, roleName: { in: [...ownerRoles] } },
    select: CHAIN_ASSIGNMENT_SELECT,
  });
  const gone = new Set(taken.map((change) => `${change.userId}|${change.roleName}`));
  const remaining = grants.some((grant) => !gone.has(`${grant.userId}|${grant.roleName}`));
  const given = plan.grants.some(atRoot);
  if (!remaining && !given) throw new RbacApiError(409, ctx.words.lastNetworkOwner);
}

/**
 * A store's owner role taken off by the network save runs the store's own
 * rules, as `revokeCustomRoleFromMember` does: under that store's ownership
 * lock, the writer counts as its owner (or is the platform, unpreviewed), and
 * somebody else stays one. Several taken at one store count together.
 */
async function assertStoreOwnersMayMove(ctx: NetworkTeamCtx, tx: RbacChainTx, plan: NetworkSavePlan): Promise<void> {
  const ownerRoles = new Set(ownerRolesOf(ctx.config));
  const taken = plan.revokes.filter((change) => change.changes && atStore(change) && ownerRoles.has(change.roleName));
  const stores = [...new Set(taken.map((change) => change.place.id))].sort();
  const messages = messagesOf(ctx.config, ctx.locale);
  const refusals = { forbidden: messages.onlyOwnerRemovesOwner, lastOwner: messages.lastOwner };
  // One store at a time, in id order: each lock is taken before the next, as two saves would.
  await stores.reduce(async (previous, storeId) => {
    await previous;
    const ownerRows = await lockTenantOwnership(tx, storeId, ownerRoles);
    const ownership = await readOwnership(tx, storeId, ownerRoles, ownerRows);
    const counted = new Set(ownership.counted);
    taken
      .filter((change) => change.place.id === storeId)
      .filter((change) => takesOwnership(ownership.linkHolders, change.roleName, change.userId))
      .forEach((change) => {
        assertOwnershipMayMove({ ...ownership, counted }, change.userId, plan.tier, ownerRoles, refusals);
        counted.delete(change.userId);
      });
  }, Promise.resolve());
}

/**
 * Whether the plan takes an owner role off somewhere: the save then runs the
 * owner rules (R-Q7 at the root, the store's own at a store) under their
 * locks, and so does a check of it (FUT-9248), or the check would answer 200
 * for the save's 409.
 */
function takesAnOwnerRole(ctx: NetworkTeamCtx, plan: NetworkSavePlan): boolean {
  const ownerRoles = new Set(ownerRolesOf(ctx.config));
  return plan.revokes.some((change) => change.changes && ownerRoles.has(change.roleName));
}

/**
 * Whether a check (`validateOnly`) runs the save's write, rolled back: for a
 * newcomer (the write is the check that they exist), the host's condition, or
 * an owner role taken off. Any other check writes nothing, as without the field.
 */
function checkRunsTheWrite(ctx: NetworkTeamCtx, plan: NetworkSavePlan, check: RbacRoleGrantsCheck | undefined): boolean {
  return plan.unverified.length > 0 || check !== undefined || takesAnOwnerRole(ctx, plan);
}

/**
 * The memberships the links go on: the ones the plan read, and the ones the
 * enrolment creates, answered by its own statement. A pair enrolled by another
 * save since the plan read is skipped there and read here, active only; that
 * read runs only on that race (FUT-8306).
 *
 * A membership the plan read active and a store disables before this write
 * still gets its link. That is the state of the order "this save commits, then
 * the store disables": disabling keeps a membership's links (`team-links.ts`)
 * and the link grants nothing while it is off (`chain-grants.ts`), so the race
 * is serializable and costs no statement. A membership DELETED in that window
 * fails the link's membership key instead: the save rolls back as 409
 * `staleTeam` (`writeCheckingPeople`).
 */
async function membershipIds(tx: RbacChainTx, plan: NetworkSavePlan): Promise<Map<string, string>> {
  const idOf = new Map(plan.members);
  if (plan.enrol.length === 0) return idOf;
  const created = await tx.membership.createManyAndReturn({
    data: plan.enrol.map((pair) => ({ userId: pair.userId, clientId: pair.storeId, role: pair.role, active: true })),
    skipDuplicates: true,
    select: MEMBERSHIP_SELECT,
  });
  created.forEach((row) => idOf.set(memberKey(row.userId, row.clientId), row.id));
  const raced = plan.enrol.filter((pair) => !idOf.has(memberKey(pair.userId, pair.storeId)));
  if (raced.length === 0) return idOf;
  const found = await tx.membership.findMany({
    where: {
      userId: { in: [...new Set(raced.map((pair) => pair.userId))] },
      clientId: { in: [...new Set(raced.map((pair) => pair.storeId))] },
      // A pair the plan never saw: linked only if active, a disabled one is the store's call.
      active: true,
    },
    select: MEMBERSHIP_SELECT,
  });
  found.forEach((row) => idOf.set(memberKey(row.userId, row.clientId), row.id));
  return idOf;
}

/** The store grants: enrol who is missing, then link every grant, one bulk statement each. */
async function writeStoreGrants(tx: RbacChainTx, plan: NetworkSavePlan, grants: readonly NetworkChange[]): Promise<void> {
  if (grants.length === 0) return;
  const idOf = await membershipIds(tx, plan);
  await tx.membershipRole.createMany({
    data: grants.flatMap((grant) => {
      const membershipId = idOf.get(`${grant.userId} ${grant.place.id}`);
      return membershipId ? [{ membershipId, roleId: grant.role.id }] : [];
    }),
    skipDuplicates: true,
  });
}

/**
 * The host's condition on the save, asked once with every store role it newly
 * gives and what the plan read (`./role-grant-check`); none for a save that
 * gives no store role. Before the transaction, or inside the one transaction
 * when `roleGrantsCheckIsolation` is set.
 */
async function grantsCheckOf(ctx: NetworkTeamCtx, plan: NetworkSavePlan): Promise<RbacRoleGrantsCheck | undefined> {
  const grants: RbacRoleGrant[] = plan.grants
    .filter((change) => change.changes && atStore(change))
    .map((change) => ({ tenantId: change.place.id, userId: change.userId, roleName: change.roleName }));
  if (grants.length === 0) return undefined;
  return ctx.config.roleGrantsCheck?.(grants, { places: plan.tree.places, memberships: plan.memberships });
}

async function writePlan(
  ctx: NetworkTeamCtx,
  tx: RbacChainTx,
  plan: NetworkSavePlan,
  check: RbacRoleGrantsCheck | undefined,
): Promise<void> {
  await assertRootKeepsAnOwner(ctx, tx, plan);
  await assertStoreOwnersMayMove(ctx, tx, plan);
  // After the package's own refusals, before anything is enrolled or linked.
  await check?.beforeWrite(tx);
  const grants = plan.grants.filter((change) => change.changes);
  const revokes = plan.revokes.filter((change) => change.changes);
  await writeStoreGrants(tx, plan, grants.filter(atStore));
  const orgGrants = grants.filter((change) => !atStore(change));
  if (orgGrants.length > 0) {
    await tx.roleAssignment.createMany({
      data: orgGrants.map((change) => ({ ...keyOf(change), roleClientId: change.role.clientId })),
      skipDuplicates: true,
    });
  }
  const storeRevokes = revokes.filter(atStore);
  if (storeRevokes.length > 0) {
    // The link to the store's row or the root's row of that name: the two a store access can hold.
    await tx.membershipRole.deleteMany({
      where: {
        OR: storeRevokes.map((change) => ({
          membership: { userId: change.userId, clientId: change.place.id },
          role: { clientId: { in: [change.place.id, plan.tree.root.id] }, name: change.roleName },
        })),
      },
    });
  }
  const orgRevokes = revokes.filter((change) => !atStore(change));
  if (orgRevokes.length > 0) await tx.roleAssignment.deleteMany({ where: { OR: orgRevokes.map(keyOf) } });
}

/** One event per access given or taken, at the place it was given at. */
function auditEntriesOf(plan: NetworkSavePlan): RbacAuditEntry[] {
  const entry = (change: NetworkChange) => ({
    clientId: change.place.id,
    resourceType: 'membership' as const,
    resourceId: change.userId,
  });
  const detail = (change: NetworkChange) => ({
    roleName: change.roleName,
    placeId: change.place.id,
    scope: scopeOfPlace(change.place),
  });
  return [
    ...plan.grants.filter((c) => c.changes).map((change) => ({ ...entry(change), action: 'team.role_grant' as const, after: detail(change) })),
    ...plan.revokes.filter((c) => c.changes).map((change) => ({ ...entry(change), action: 'team.role_revoke' as const, before: detail(change) })),
  ];
}

/** With no `auditBatch`: each event through the fenced sink, after the commit. */
async function auditOneByOne(ctx: NetworkTeamCtx, plan: NetworkSavePlan): Promise<void> {
  const audit = fencedAudit(ctx.config.audit);
  if (!audit || ctx.config.auditBatch) return;
  for (const entry of auditEntriesOf(plan)) await audit(entry);
}

function resultOf(plan: NetworkSavePlan, validateOnly: boolean, userIds: readonly string[]): NetworkAccessSaveResult {
  const pick = (changes: readonly NetworkChange[], userId: string): NetworkRoleAtPlace[] =>
    changes
      .filter((change) => change.changes && change.userId === userId)
      .map((change) => ({ place: change.place.id, role: change.roleName }));
  return {
    validateOnly,
    results: userIds.map((userId) => ({
      userId,
      granted: pick(plan.grants, userId),
      revoked: pick(plan.revokes, userId),
    })),
  };
}

/** Write a judged plan, or, with `validateOnly`, only say what it would change. */
async function applyNetworkSave(
  ctx: NetworkTeamCtx,
  plan: NetworkSavePlan,
  input: { validateOnly: boolean; userIds: readonly string[] },
): Promise<NetworkAccessSaveResult> {
  const check = await grantsCheckOf(ctx, plan);
  if (!input.validateOnly) {
    await writeCheckingPeople(ctx, plan, { dryRun: false, check });
    await auditOneByOne(ctx, plan);
  } else if (checkRunsTheWrite(ctx, plan, check)) {
    // A dry run checks the newcomers, the host's condition and the owner rules
    // the way the save would: the same write, rolled back, so a check never
    // answers ok for a person who does not exist, a save the host refuses, or
    // a save that would leave a place without its owner.
    await writeCheckingPeople(ctx, plan, { dryRun: true, check });
  }
  return resultOf(plan, input.validateOnly, input.userIds);
}

/**
 * The network save (`POST /network-team/accesses`), judged and written. With
 * `roleGrantsCheck` and `roleGrantsCheckIsolation` both bound, the reads of
 * who holds what, the judging, the check and the write run in ONE transaction
 * at that level (FUT-9038); else the plan is read, the check asked, and then
 * the write opens its own transaction.
 */
export async function saveNetworkAccesses(
  ctx: NetworkTeamCtx,
  actor: RbacActor,
  input: NetworkAccessSaveInput,
): Promise<NetworkAccessSaveResult> {
  const userIds = [...new Set(input.people.map((person) => person.userId))];
  const validateOnly = input.validateOnly === true;
  const isolationLevel = ctx.config.roleGrantsCheck ? ctx.config.roleGrantsCheckIsolation : undefined;
  if (!isolationLevel) return applyNetworkSave(ctx, await planNetworkSave(ctx, actor, input), { validateOnly, userIds });
  const plan = await planCheckAndWrite(ctx, actor, input, { validateOnly, isolationLevel });
  if (!validateOnly) await auditOneByOne(ctx, plan);
  return resultOf(plan, validateOnly, userIds);
}

/**
 * The plan, the check and the write in one transaction at the configured
 * level. The tree and the viewer's permissions are read before it opens: the
 * host's own reads, never the counted state. The check's own `isolationLevel`
 * is not read: the level is the config's.
 */
async function planCheckAndWrite(
  ctx: NetworkTeamCtx,
  actor: RbacActor,
  input: NetworkAccessSaveInput,
  { validateOnly, isolationLevel }: { validateOnly: boolean; isolationLevel: NonNullable<RbacRoleGrantsCheck['isolationLevel']> },
): Promise<NetworkSavePlan> {
  const view = await viewNetworkSave(ctx, actor);
  const client = await ctx.chain.chainDb();
  const planned: { plan?: NetworkSavePlan } = {};
  const write = async (tx: RbacChainTx): Promise<NetworkSavePlan> => {
    chainReadsOf(tx);
    const plan = await planNetworkSaveIn(ctx, actor, input, { view, tx });
    planned.plan = plan;
    const check = await grantsCheckOf(ctx, plan);
    // A dry run with no newcomer, no condition and no owner role taken off writes nothing.
    if (!validateOnly || checkRunsTheWrite(ctx, plan, check)) await writeInTransaction(ctx, tx, plan, { dryRun: validateOnly, check });
    return plan;
  };
  try {
    return await client.$transaction(write, { isolationLevel });
  } catch (error) {
    if (!planned.plan) throw error;
    await foldWriteError(ctx, planned.plan, error);
    return planned.plan;
  }
}

/** Thrown inside a dry run's transaction to roll its write back. */
class DryRunRollback extends Error {}

/** The plan's write inside its transaction; a dry run rolls it back. */
async function writeInTransaction(
  ctx: NetworkTeamCtx,
  tx: RbacChainTx,
  plan: NetworkSavePlan,
  { dryRun, check }: { dryRun: boolean; check: RbacRoleGrantsCheck | undefined },
): Promise<void> {
  await writePlan(ctx, tx, plan, check);
  if (dryRun) throw new DryRunRollback();
  // The events in the save's own statement count: one for any number of changes.
  const batch = ctx.config.auditBatch;
  const entries = batch ? auditEntriesOf(plan) : [];
  if (batch && entries.length > 0) await batch(tx, entries);
}

/**
 * What a write that threw answers: nothing for a dry run's own rollback, 409
 * for a link whose membership was deleted since the plan read, 422 naming the
 * newcomers not found; else the error as thrown.
 */
async function foldWriteError(ctx: NetworkTeamCtx, plan: NetworkSavePlan, error: unknown): Promise<void> {
  if (error instanceof DryRunRollback) return;
  if (isLinkMembershipViolation(error)) throw new RbacApiError(409, ctx.words.staleTeam);
  if (!isUserForeignKeyViolation(error) || plan.unverified.length === 0) throw error;
  const names = await namesOf(ctx, [...new Set(plan.unverified.map((person) => person.userId))]);
  const unknown = plan.unverified.filter((person) => !names.has(person.userId));
  if (unknown.length === 0) throw error;
  throw new RbacApiError(
    422,
    ctx.words.saveRefused,
    unknown.map((person) => ({ path: person.path, message: ctx.words.unknownPerson })),
  );
}

/**
 * The plan's write in one transaction. A newcomer's user key is the check that
 * they exist (FUT-8306): its violation rolls the whole save back, and only then
 * is the directory read, to name who was not found (422). A link whose
 * membership was deleted since the plan read rolls it back as 409. A bound
 * `auditBatch` writes the save's events last, in the same transaction.
 */
async function writeCheckingPeople(
  ctx: NetworkTeamCtx,
  plan: NetworkSavePlan,
  { dryRun, check }: { dryRun: boolean; check: RbacRoleGrantsCheck | undefined },
): Promise<void> {
  const client = await ctx.chain.chainDb();
  const write = (tx: RbacChainTx): Promise<void> => writeInTransaction(ctx, tx, plan, { dryRun, check });
  try {
    // At the host check's isolation level when it names one, else as it always opened.
    await (check?.isolationLevel
      ? client.$transaction(write, { isolationLevel: check.isolationLevel })
      : client.$transaction(write));
  } catch (error) {
    await foldWriteError(ctx, plan, error);
  }
}
