/**
 * The role store's writes with role levels on (FUT-8301): each write is judged
 * by `./role-level-writes` before it runs, carries the level judged in its own
 * statement (the INSERT, or the UPDATE beside the name), and is settled after
 * it (the `org:` grants naming the role re-resolved). The two seams are
 * separate clients, so they cannot share one transaction: a settle that fails
 * undoes the role write instead (a created role is deleted, a renamed one gets
 * back its whole old row) and the write fails with the settle's error, so no
 * `org:` grant is left on a stale owner and a retry runs whole (R2-code-3). The
 * undo touches only the row as this write left it: a row edited since is kept,
 * and the lost undo is told beside the settle's error (R3-code-1).
 * The settle itself moves all its grants or none. With the `levels` port
 * unbound the writes are returned untouched and no level is ever sent.
 */
import type { RoleLevel } from '../role-levels';

import type { ChainRoleRow } from './chain-db';
import type { RbacAuditSink, RbacServerConfig } from './context';
import type { RbacDbProvider } from './db';
import type { RbacLevelsPort } from './levels';
import { serializeRolePermissions } from './permissions-format';
import {
  judgeRoleArchive,
  judgeRoleCreate,
  judgeRoleUpdate,
  levelWriteCtx,
  settleRoleWrite,
  type LevelWriteCtx,
} from './role-level-writes';
import type { RoleRecord, RoleWriteInput } from './roles-store';

/**
 * What one write adds to the host's `levels` port. `pendingInvites`: the
 * invites a caller already reads (the network's, FUT-8315) count as holders
 * of the role judged, when the host binds no `levels.pendingInvites` of its own.
 */
export interface RoleWriteOptions {
  pendingInvites?: RbacLevelsPort['pendingInvites'];
  /** The live row of the role written, as the caller read it in this request. */
  known?: ChainRoleRow;
}

/** The three role writes a store answers. */
export interface RoleWrites {
  create(tenantId: string, input: RoleWriteInput, locale?: string): Promise<RoleRecord>;
  update(
    id: string,
    tenantId: string,
    input: RoleWriteInput,
    locale?: string,
    options?: RoleWriteOptions,
  ): Promise<RoleRecord | null>;
  remove(id: string, tenantId: string, locale?: string, options?: RoleWriteOptions): Promise<boolean>;
}

/** The columns a rename writes, as stored (permissions as their DB string). */
export interface RoleState {
  name: string;
  description: string | null;
  permissions: string;
  level: string;
}

/**
 * The store's own writes, which also take the level to store in the same
 * statement. Only `withRoleLevels` passes one; the wire's `input.level` is
 * never written as is.
 */
export interface LevelledRoleWrites extends Pick<RoleWrites, 'remove'> {
  /**
   * Take back a role this wrapper just created: the row is deleted, not
   * archived, because the (client, name) key spans archived rows and an
   * archived row would leave its name taken for the retry.
   */
  discard(id: string, tenantId: string): Promise<boolean>;
  /**
   * Take back a rename: the row becomes `to` only while it still reads `from`
   * (a compare-and-set), so an edit made since is never overwritten. False when
   * no row matched and nothing was written.
   */
  restore(id: string, tenantId: string, from: RoleState, to: RoleState): Promise<boolean>;
  create(tenantId: string, input: RoleWriteInput, locale?: string, level?: RoleLevel): Promise<RoleRecord>;
  update(
    id: string,
    tenantId: string,
    input: RoleWriteInput,
    locale?: string,
    level?: RoleLevel,
  ): Promise<RoleRecord | null>;
}

/** The store's seam and audit, for the two undo writes. */
interface RoleUndoCtx {
  db: RbacDbProvider;
  audit: RbacAuditSink | undefined;
}

const diffOf = ({ name, description, permissions }: RoleState) => ({ name, description, permissions });

/**
 * {@link LevelledRoleWrites.discard} and {@link LevelledRoleWrites.restore}
 * over the five-model seam, each audited when it wrote (R3-code-3): the
 * `role.create` line of a taken-back create is followed by its `role.delete`.
 */
export function roleUndoWrites(ctx: RoleUndoCtx): Pick<LevelledRoleWrites, 'discard' | 'restore'> {
  return {
    async discard(id, tenantId) {
      const db = await ctx.db();
      const { count } = await db.role.deleteMany({ where: { id, clientId: tenantId, archivedAt: null } });
      if (count > 0) await ctx.audit?.({ clientId: tenantId, action: 'role.delete', resourceType: 'role', resourceId: id });
      return count > 0;
    },
    async restore(id, tenantId, from, to) {
      const db = await ctx.db();
      const { count } = await db.role.updateMany({
        where: { id, clientId: tenantId, locked: false, archivedAt: null, ...from },
        data: to,
      });
      if (count === 0) return false;
      const entry = { clientId: tenantId, resourceType: 'role', resourceId: id } as const;
      await ctx.audit?.({ ...entry, action: 'role.update', before: diffOf(from), after: diffOf(to) });
      return true;
    },
  };
}

export type RoleLevelsConfig = Pick<RbacServerConfig, 'messages'> &
  Partial<Pick<RbacServerConfig, 'levels' | 'scopeParent' | 'warmScope' | 'directory'>>;

/** Run an undo; a rejection or a row that no longer matches is its error. */
async function undoError(undo: () => Promise<boolean>): Promise<unknown> {
  try {
    return (await undo()) ? null : new Error('the role write was not undone: the row changed since');
  } catch (error) {
    return error;
  }
}

/**
 * Settle a role write; when the settle fails, undo the write and fail with the
 * settle's error (both errors, the settle's first, when the undo fails too).
 */
async function settleOrUndo(settle: () => Promise<void>, undo: () => Promise<boolean>): Promise<void> {
  try {
    await settle();
  } catch (error) {
    const lost = await undoError(undo);
    if (lost !== null) {
      throw new AggregateError([error, lost], 'the role write could not be settled nor undone', { cause: error });
    }
    throw error;
  }
}

/** A rename as written, and the row it replaced, for its undo. */
function renameStates(before: RoleState, input: RoleWriteInput, level: string): { from: RoleState; to: RoleState } {
  const from = { name: input.name, description: input.description, permissions: serializeRolePermissions(input.permissions), level };
  const { name, description, permissions } = before;
  return { from, to: { name, description, permissions, level: before.level } };
}

/** The host's port, with a write's own invites when the host binds none. */
export function withInvites(levels: RbacLevelsPort, options?: RoleWriteOptions): RbacLevelsPort {
  if (levels.pendingInvites || !options?.pendingInvites) return levels;
  return { ...levels, pendingInvites: options.pendingInvites };
}

export function withRoleLevels(config: RoleLevelsConfig, writes: LevelledRoleWrites): RoleWrites {
  const { levels, directory } = config;
  if (!levels || !directory) {
    return {
      create: (tenantId, input, locale) => writes.create(tenantId, input, locale),
      update: (id, tenantId, input, locale) => writes.update(id, tenantId, input, locale),
      remove: (id, tenantId, locale) => writes.remove(id, tenantId, locale),
    };
  }
  const ctxFor = (locale?: string, options?: RoleWriteOptions): LevelWriteCtx => {
    const ctx = levelWriteCtx({ ...config, levels: withInvites(levels, options), directory }, locale) as LevelWriteCtx;
    return options?.known ? { ...ctx, known: options.known } : ctx;
  };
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
    async update(id, tenantId, input, locale, options) {
      const ctx = ctxFor(locale, options);
      const plan = await judgeRoleUpdate(ctx, id, tenantId, input);
      if (plan === null) return null;
      const role = await writes.update(id, tenantId, input, locale, plan.level);
      // Only the name moves a grant: R2-2 resolves by name and owner alone.
      if (role === null || role.name === plan.before.name) return role;
      const { from, to } = renameStates(plan.before, input, plan.level);
      await settleOrUndo(
        () => settleRoleWrite(ctx, [plan.before.name, role.name]),
        () => writes.restore(id, tenantId, from, to),
      );
      return role;
    },
    async remove(id, tenantId, locale, options) {
      const ctx = ctxFor(locale, options);
      const role = await judgeRoleArchive(ctx, id, tenantId);
      if (role === null) return false;
      const removed = await writes.remove(id, tenantId, locale);
      if (removed) await settleRoleWrite(ctx, [role.name]);
      return removed;
    },
  };
}
