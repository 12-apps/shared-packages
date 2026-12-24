import type { AuthzContext, RoleAssignment, RoleDef, Scope } from './types';
import { WILDCARD, caveatsPass, expandRole, type ExpandedRole } from './roles';

/** Inline custom roles never inherit — they compose the catalog directly. */
const NO_ROLES: ReadonlyMap<string, RoleDef> = new Map();

/**
 * The expanded permission map for an assignment. An assignment carrying inline
 * `permissions` (a DB-defined custom role, FUT-146) is expanded on the spot —
 * so its permissions actually grant even though its `role` name is absent from
 * the template index. Otherwise the name resolves against the prebuilt index (the
 * fast default for the seeded templates). Returns `undefined` for an unknown name
 * with no inline permissions (contributes nothing → deny-by-default).
 */
function expandedFor(
  assignment: RoleAssignment,
  roleIndex: ReadonlyMap<string, ExpandedRole>,
): ExpandedRole | undefined {
  if (assignment.permissions !== undefined) {
    return expandRole(
      { name: assignment.role, permissions: assignment.permissions },
      NO_ROLES,
    );
  }
  return roleIndex.get(assignment.role);
}

/** Immutable context passed to the pure check functions. */
export interface CanContext {
  /** Role name -> expanded permission map (or the wildcard marker). */
  roleIndex: ReadonlyMap<string, ExpandedRole>;
  /** Scope key that satisfies any requested scope. */
  globalScope: string;
  /** Full registry list, returned when a wildcard grant is in effect. */
  allPermissions: readonly string[];
  /**
   * Walk from a scope to its parent (org -> site chains). A grant at a
   * parent scope reaches all descendants. Cycle-guarded here. Omit for a flat
   * scope model.
   */
  scopeParent?: (scope: Scope) => Scope | null;
  /**
   * Permissions conferred only by an assignment whose scope has no parent
   * (the global scope, a network root, a standalone tenant). Below the root
   * they are left out of every grant, a wildcard one included. Omit when no
   * permission is marked.
   */
  rootGrantOnly?: (permission: string) => boolean;
  /**
   * Is this scope KNOWN to have no parent? Only a `true` here makes a grant
   * confer a {@link rootGrantOnly} permission. `scopeParent` answering `null`
   * is not proof: a host answers `null` for an edge it has not read (cold or
   * expired) too, and that grant must not count as a root one. With a
   * `scopeParent` and no `scopeIsRoot`, only the global scope confers.
   */
  scopeIsRoot?: (scope: Scope) => boolean;
  /**
   * Host-populated attribute bag for ABAC caveats. Defaults to `{}`. A caveat
   * that needs data absent here must deny (never silent-allow).
   */
  context?: AuthzContext;
}

/**
 * Does an assignment's scope satisfy the requested scope? True when the
 * assignment scope equals the requested scope, the global scope, or any
 * ANCESTOR of the requested scope (walking up via `scopeParent`). The walk is
 * cycle-guarded. A CHILD-scoped grant never reaches a parent/sibling.
 */
function assignmentInScope(
  assignment: RoleAssignment,
  scope: Scope,
  ctx: CanContext,
): boolean {
  if (assignment.scope === ctx.globalScope) return true;

  const seen = new Set<Scope>();
  let current: Scope | null = scope;
  while (current !== null && !seen.has(current)) {
    if (assignment.scope === current) return true;
    seen.add(current);
    current = ctx.scopeParent ? ctx.scopeParent(current) : null;
  }
  return false;
}

/**
 * Does this assignment confer root-only permissions? Only from a scope known
 * to have no parent: the global scope, a network root, a standalone tenant.
 * Unknown is not a root (deny-safe): a flat scope model has only roots, and a
 * host with a parent walk says which scopes are roots through `scopeIsRoot`.
 */
function confersRootOnly(assignment: RoleAssignment, ctx: CanContext): boolean {
  if (assignment.scope === ctx.globalScope || !ctx.scopeParent) return true;
  return ctx.scopeIsRoot?.(assignment.scope) === true;
}

/** Is `permission` withheld from this assignment because it sits below the root? */
function withheld(
  permission: string,
  assignment: RoleAssignment,
  ctx: CanContext,
): boolean {
  if (!ctx.rootGrantOnly?.(permission)) return false;
  return !confersRootOnly(assignment, ctx);
}

/**
 * Pure, synchronous permission check. Deny-by-default.
 *
 * An assignment grants `permission` iff it applies in `scope` (its scope equals
 * the requested scope, an ancestor of it, or the global scope) AND its role's
 * expanded permission map includes `permission` (or is the wildcard) AND that
 * grant's caveat entries pass against `ctx.context`. Unknown role names are
 * silently ignored (contribute nothing -> deny). A root-only permission
 * (`ctx.rootGrantOnly`) is granted only by an assignment at a scope with no
 * parent.
 */
export function canWith(
  assignments: readonly RoleAssignment[],
  permission: string,
  scope: Scope,
  ctx: CanContext,
): boolean {
  const context = ctx.context ?? {};
  for (const assignment of assignments) {
    if (!assignmentInScope(assignment, scope, ctx)) continue;
    if (withheld(permission, assignment, ctx)) continue;
    const expanded = expandedFor(assignment, ctx.roleIndex);
    if (!expanded) continue;
    if (expanded === WILDCARD) return true;
    const entries = expanded.get(permission);
    if (entries && caveatsPass(entries, context)) return true;
  }
  return false;
}

/**
 * Fold one role's caveat-passing permissions into `acc`. Extracted from the
 * assignment walk so the union stays a single (non-nested) loop over the
 * expanded map — the per-role entry scan lives here.
 */
function collectRolePermissions(
  expanded: Exclude<ExpandedRole, typeof WILDCARD>,
  context: AuthzContext,
  acc: Set<string>,
  skip: (permission: string) => boolean,
): void {
  for (const [permission, entries] of expanded) {
    if (!skip(permission) && caveatsPass(entries, context)) acc.add(permission);
  }
}

const SKIP_NONE = (): boolean => false;

/** A wildcard below the root: every id but the skipped ones. */
function addAllBut(
  all: readonly string[],
  skip: (permission: string) => boolean,
  acc: Set<string>,
): void {
  for (const permission of all) {
    if (!skip(permission)) acc.add(permission);
  }
}

/** What an assignment below the root leaves out: the root-only ids, if any. */
function skipFor(
  assignment: RoleAssignment,
  ctx: CanContext,
): (permission: string) => boolean {
  const rootOnly = ctx.rootGrantOnly;
  if (!rootOnly || confersRootOnly(assignment, ctx)) return SKIP_NONE;
  return rootOnly;
}

/**
 * Pure, synchronous union of all permissions granted to these assignments
 * within `scope` (caveats evaluated against `ctx.context`). A wildcard grant
 * adds the full registry list, less the root-only ids when it sits below the
 * root (a later root grant can still add them).
 */
export function permissionsFor(
  assignments: readonly RoleAssignment[],
  scope: Scope,
  ctx: CanContext,
): Set<string> {
  const context = ctx.context ?? {};
  const acc = new Set<string>();
  for (const assignment of assignments) {
    if (!assignmentInScope(assignment, scope, ctx)) continue;
    const expanded = expandedFor(assignment, ctx.roleIndex);
    if (!expanded) continue;
    const skip = skipFor(assignment, ctx);
    if (expanded !== WILDCARD) collectRolePermissions(expanded, context, acc, skip);
    else if (skip === SKIP_NONE) return new Set(ctx.allPermissions);
    else addAllBut(ctx.allPermissions, skip, acc);
  }
  return acc;
}
