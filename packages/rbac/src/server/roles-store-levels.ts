/**
 * The role store's writes with role levels on (FUT-8301): each write is judged
 * by `./role-level-writes` before it runs, carries the level judged in its own
 * statement (the INSERT, or the UPDATE beside the name), and is settled after
 * it (the `org:` grants naming the role re-resolved). A settle that fails
 * fails the write, but never leaves a role at a level other than the one
 * judged (R1-code-2). With the `levels` port unbound the writes are returned
 * untouched and no level is ever sent.
 */
import type { RoleLevel } from '../role-levels';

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

/**
 * The store's own writes, which also take the level to store in the same
 * statement. Only `withRoleLevels` passes one; the wire's `input.level` is
 * never written as is.
 */
export interface LevelledRoleWrites extends RoleWrites {
  create(tenantId: string, input: RoleWriteInput, locale?: string, level?: RoleLevel): Promise<RoleRecord>;
  update(
    id: string,
    tenantId: string,
    input: RoleWriteInput,
    locale?: string,
    level?: RoleLevel,
  ): Promise<RoleRecord | null>;
}

export type RoleLevelsConfig = Pick<RbacServerConfig, 'messages'> &
  Partial<Pick<RbacServerConfig, 'levels' | 'scopeParent' | 'warmScope' | 'directory'>>;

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
      await settleRoleWrite(ctx, [role.name]);
      return role;
    },
    async update(id, tenantId, input, locale) {
      const ctx = ctxFor(locale);
      const plan = await judgeRoleUpdate(ctx, id, tenantId, input);
      if (plan === null) return null;
      const role = await writes.update(id, tenantId, input, locale, plan.level);
      if (role) await settleRoleWrite(ctx, [plan.before.name, role.name]);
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
