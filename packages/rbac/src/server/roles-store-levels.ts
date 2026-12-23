/**
 * The role store's writes with role levels on (FUT-8301): each write is judged
 * by `./role-level-writes` before it runs and settled after it (the level
 * stored, the `org:` grants naming the role re-resolved). A create whose
 * settle fails is archived again, so no live role keeps the broad column
 * default. With the `levels` port unbound the writes are returned untouched.
 */
import type { RbacServerConfig } from './context';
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
export interface RoleWrites {
  create(tenantId: string, input: RoleWriteInput, locale?: string): Promise<RoleRecord>;
  update(id: string, tenantId: string, input: RoleWriteInput, locale?: string): Promise<RoleRecord | null>;
  remove(id: string, tenantId: string, locale?: string): Promise<boolean>;
}

export type RoleLevelsConfig = Pick<RbacServerConfig, 'messages'> &
  Partial<Pick<RbacServerConfig, 'levels' | 'scopeParent' | 'warmScope' | 'directory'>>;

/**
 * A created role whose level could not be stored is archived again: the row
 * carries the column default (`every_store`, the broadest level), and the
 * grants naming it were not re-resolved, so it must not stay live (R1-code-2).
 * The create's error is what the caller sees; an undo that fails too is
 * reported beside it.
 */
async function undoCreate(
  writes: RoleWrites,
  created: { id: string; tenantId: string; locale?: string },
  error: unknown,
): Promise<never> {
  try {
    await writes.remove(created.id, created.tenantId, created.locale);
  } catch (undoError) {
    throw new AggregateError([error, undoError], 'role level not stored and the role not archived');
  }
  throw error;
}

export function withRoleLevels(config: RoleLevelsConfig, writes: RoleWrites): RoleWrites {
  const { levels, directory } = config;
  if (!levels || !directory) return writes;
  const ctxFor = (locale?: string): LevelWriteCtx =>
    levelWriteCtx({ ...config, levels, directory }, locale) as LevelWriteCtx;
  return {
    async create(tenantId, input, locale) {
      const ctx = ctxFor(locale);
      const level = await judgeRoleCreate(ctx, tenantId, input);
      const role = await writes.create(tenantId, input, locale);
      try {
        await settleRoleWrite(ctx, { id: role.id, level, names: [role.name] });
      } catch (error) {
        return undoCreate(writes, { id: role.id, tenantId, locale }, error);
      }
      return role;
    },
    async update(id, tenantId, input, locale) {
      const ctx = ctxFor(locale);
      const plan = await judgeRoleUpdate(ctx, id, tenantId, input);
      if (plan === null) return null;
      const role = await writes.update(id, tenantId, input, locale);
      if (role) await settleRoleWrite(ctx, { id, level: plan.level, names: [plan.before.name, role.name] });
      return role;
    },
    async remove(id, tenantId, locale) {
      const ctx = ctxFor(locale);
      const role = await judgeRoleArchive(ctx, id, tenantId);
      if (role === null) return false;
      const removed = await writes.remove(id, tenantId, locale);
      if (removed) await settleRoleWrite(ctx, { id, names: [role.name] });
      return removed;
    },
  };
}
