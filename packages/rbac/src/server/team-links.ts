import { isRoleLevel, levelFitsPlace } from '../role-levels';

import { RbacApiError } from './context';
import { MEMBERSHIP_SELECT, ROLE_SELECT, type RbacDbClient } from './db';
import { chainPlace, chainRootOf, resolveChainRole } from './role-chain';
import { assertOwnershipMayMove, lockTenantOwnership, readOwnership } from './owner-guard';
import type { RbacActorTier } from './roster-policy';
import type { TeamStoreCtx } from './team-store';

/**
 * The roster's writes to the membership ↔ role join: granting or revoking ONE
 * role. Out of `./team-store` for the size gate, and because they are one
 * family: each writes `membership_roles` and nothing else. Neither unlinks a
 * role it was not asked about (FUT-2440 took out the swap that did).
 */

/**
 * The role row a store's link names, by the chain rule (R2-2, R1-code-4): the
 * store's own live role, else the root's, and only a level that fits a store.
 * Null when the host bound no chain: then the store's own role is read in the
 * transaction, as before. Undefined when nothing resolves (the 404).
 */
async function chainLinkedRoleId(ctx: TeamStoreCtx, tenantId: string, roleName: string): Promise<string | null | undefined> {
  if (!ctx.chain) return null;
  const role = await resolveChainRole(ctx.chain, roleName, tenantId);
  if (!role || !isRoleLevel(role.level)) return undefined;
  const fits = levelFitsPlace(role.level, { isLeaf: true, ownerIsPlace: role.clientId === tenantId });
  return fits ? role.id : undefined;
}

/** The owners a store's link to `roleName` may point at: the store, and its root when a chain is bound. */
async function linkOwners(ctx: TeamStoreCtx, tenantId: string): Promise<string | { in: string[] }> {
  if (!ctx.chain) return tenantId;
  const root = chainPlace(await chainRootOf(tenantId, ctx.chain)) ?? tenantId;
  return root === tenantId ? tenantId : { in: [tenantId, root] };
}

export async function grantCustomRoleToMember(
  ctx: TeamStoreCtx,
  tenantId: string,
  userId: string,
  roleName: string,
): Promise<void> {
  const db = await ctx.db();
  // The host's condition, if it has one for this grant: what it needs from
  // outside is read before the transaction opens (`./role-grant-check`).
  const check = await ctx.roleGrantCheck?.({ tenantId, userId, roleName });
  const chainRoleId = await chainLinkedRoleId(ctx, tenantId, roleName);
  if (chainRoleId === undefined) throw new RbacApiError(404, ctx.messages.roleNotFound);
  const write = async (tx: RbacDbClient): Promise<boolean> => {
    const member = await tx.membership.findUnique({
      where: { userId_clientId: { userId, clientId: tenantId } },
      select: MEMBERSHIP_SELECT,
    });
    if (!member) throw new RbacApiError(404, ctx.messages.notAMember);
    // Only a LIVE role of THIS tenant (or, along a bound chain, of its root) —
    // never a clientId-NULL template (404).
    const role =
      chainRoleId === null
        ? await tx.role.findFirst({
            where: { clientId: tenantId, name: roleName, archivedAt: null },
            select: ROLE_SELECT,
          })
        : { id: chainRoleId };
    if (!role) throw new RbacApiError(404, ctx.messages.roleNotFound);
    await check?.beforeWrite(tx, member);
    // Newness from the link's own atomic affected-count (INSERT … ON CONFLICT
    // DO NOTHING), so two concurrent first-grants can't both log.
    const created = await tx.membershipRole.createMany({
      data: [{ membershipId: member.id, roleId: role.id }],
      skipDuplicates: true,
    });
    return created.count > 0;
  };
  const isNewGrant = await (check?.isolationLevel
    ? db.$transaction(write, { isolationLevel: check.isolationLevel })
    : db.$transaction(write));
  if (isNewGrant) {
    await ctx.audit?.({
      clientId: tenantId,
      action: 'team.role_grant',
      resourceType: 'membership',
      resourceId: userId,
      after: { roleName },
    });
  }
}

/**
 * Whether revoking `roleName` takes ownership from `userId`: they hold that
 * owner link, and no link to another live owner role that would keep them one.
 */
function takesOwnership(
  linkHolders: ReadonlyMap<string, ReadonlySet<string>>,
  roleName: string,
  userId: string,
): boolean {
  if (!linkHolders.get(roleName)?.has(userId)) return false;
  return ![...linkHolders].some(([name, holders]) => name !== roleName && holders.has(userId));
}

export async function revokeCustomRoleFromMember(
  ctx: TeamStoreCtx,
  tenantId: string,
  userId: string,
  roleName: string,
  actor?: RbacActorTier,
): Promise<void> {
  const db = await ctx.db();
  const link = {
    membership: { userId, clientId: tenantId },
    role: { clientId: await linkOwners(ctx, tenantId), name: roleName },
  };
  // Only an owner role's revoke can take ownership, so only it takes the lock
  // and runs the rules. Every other revoke is the one statement it always was.
  const removed = ctx.ownerRoles.has(roleName)
    ? await db.$transaction(async (tx) => {
        const ownerRows = await lockTenantOwnership(tx, tenantId, ctx.ownerRoles);
        const ownership = await readOwnership(tx, tenantId, ctx.ownerRoles, ownerRows);
        if (takesOwnership(ownership.linkHolders, roleName, userId)) {
          assertOwnershipMayMove(ownership, userId, actor, ctx.ownerRoles, {
            forbidden: ctx.messages.onlyOwnerRemovesOwner,
            lastOwner: ctx.messages.lastOwner,
          });
        }
        return tx.membershipRole.deleteMany({ where: link });
      })
    : await db.membershipRole.deleteMany({ where: link });
  // Only an ACTUAL revocation gets an entry — the idempotent no-op does not.
  if (removed.count > 0) {
    await ctx.audit?.({
      clientId: tenantId,
      action: 'team.role_revoke',
      resourceType: 'membership',
      resourceId: userId,
      before: { roleName },
    });
  }
}
