/**
 * The role store's writes with role levels on (FUT-8301): each write is judged
 * by `./role-level-writes` before it runs, carries the level judged in its own
 * statement (the INSERT, or the UPDATE beside the name), and is settled after
 * it (the `org:` grants naming the role re-resolved). The two seams are
 * separate clients, so they cannot share one transaction: a settle that fails
 * undoes the role write instead (a created role is deleted, a renamed one
 * takes its old name back) and the write fails with the settle's error, so no
 * `org:` grant is left on a stale owner and a retry runs whole (R2-code-3).
 * The settle itself moves all its grants or none. With the `levels` port
 * unbound the writes are returned untouched and no level is ever sent.
 */
import type { RoleLevel } from '../role-levels';

import type { RbacServerConfig } from './context';
import type { RbacDbProvider } from './db';
import {
  judgeRoleArchive,
  judgeRoleCreate,
  judgeRoleUpdate,
  levelWriteCtx,
  settleRoleWrite,
  type LevelWriteCtx,
} from './role-level-writes';
import type { RoleRecord, RoleWriteInput } from './roles-store';

/** The three role writes a store answers. */
interface RoleWrites {
  create(tenantId: string, input: RoleWriteInput, locale?: string): Promise<RoleRecord>;
  update(id: string, tenantId: string, input: RoleWriteInput, locale?: string): Promise<RoleRecord | null>;
  remove(id: string, tenantId: string, locale?: string): Promise<boolean>;
}

/**
 * The store's own writes, which also take the level to store in the same
 * statement. Only `withRoleLevels` passes one; the wire's `input.level` is
 * never written as is.
 */
export interface LevelledRoleWrites extends RoleWrites {
  /**
   * Take back a role this wrapper just created: the row is deleted, not
   * archived, because the (client, name) key spans archived rows and an
   * archived row would leave its name taken for the retry.
   */
  discard(id: string, tenantId: string): Promise<unknown>;
  create(tenantId: string, input: RoleWriteInput, locale?: string, level?: RoleLevel): Promise<RoleRecord>;
  update(
    id: string,
    tenantId: string,
    input: RoleWriteInput,
    locale?: string,
    level?: RoleLevel,
  ): Promise<RoleRecord | null>;
}

/** {@link LevelledRoleWrites.discard} over the five-model seam: only a live row of that tenant. */
export async function discardCreatedRole(db: RbacDbProvider, id: string, tenantId: string): Promise<number> {
  const { count } = await (await db()).role.deleteMany({ where: { id, clientId: tenantId, archivedAt: null } });
  return count;
}

export type RoleLevelsConfig = Pick<RbacServerConfig, 'messages'> &
  Partial<Pick<RbacServerConfig, 'levels' | 'scopeParent' | 'warmScope' | 'directory'>>;

/**
 * Settle a role write; when the settle fails, undo the write and fail with the
 * settle's error (both errors when the undo fails too).
 */
async function settleOrUndo(settle: () => Promise<void>, undo: () => Promise<unknown>): Promise<void> {
  try {
    await settle();
  } catch (error) {
    try {
      await undo();
    } catch (undoError) {
      throw new AggregateError([error, undoError], 'the role write could not be settled nor undone');
    }
    throw error;
  }
}

export function withRoleLevels(config: RoleLevelsConfig, writes: LevelledRoleWrites): RoleWrites {
  const { levels, directory } = config;
  if (!levels || !directory) return writes;
  const ctxFor = (locale?: string): LevelWriteCtx =>
    levelWriteCtx({ ...config, levels, directory }, locale) as LevelWriteCtx;
  return {
    async create(tenantId, input, locale) {
      const ctx = ctxFor(locale);
      const level = await judgeRoleCreate(ctx, tenantId, input);
      const role = await writes.create(tenantId, input, locale, level);
      await settleOrUndo(
        () => settleRoleWrite(ctx, [role.name]),
        () => writes.discard(role.id, tenantId),
      );
      return role;
    },
    async update(id, tenantId, input, locale) {
      const ctx = ctxFor(locale);
      const plan = await judgeRoleUpdate(ctx, id, tenantId, input);
      if (plan === null) return null;
      const role = await writes.update(id, tenantId, input, locale, plan.level);
      // Only the name moves a grant: R2-2 resolves by name and owner alone.
      if (role === null || role.name === plan.before.name) return role;
      const previous = { ...input, name: plan.before.name };
      await settleOrUndo(
        () => settleRoleWrite(ctx, [plan.before.name, role.name]),
        () => writes.update(id, tenantId, previous, locale, plan.level),
      );
      return role;
    },
    async remove(id, tenantId, locale) {
      const ctx = ctxFor(locale);
      const role = await judgeRoleArchive(ctx, id, tenantId);
      if (role === null) return false;
      const removed = await writes.remove(id, tenantId, locale);
      if (removed) await settleRoleWrite(ctx, [role.name]);
      return removed;
    },
  };
}
