import { InheritedPlanMissingError } from './errors';
import type { TenantEntitlementState } from './types';

/**
 * Fold the root's plan layer into a tenant's state.
 *
 * - `inheritedPlan` absent: the state itself, unchanged (the standalone path).
 * - `inheritedPlan` present: `plan`, `planKey` and `status` come from the
 *   root; `overrides` and `settings` stay the tenant's own, so they still
 *   apply over the root's plan. The tenant's own plan is dropped, never read.
 * - `inheritedPlan: null`: {@link InheritedPlanMissingError}. Never a silent
 *   fall back to the tenant's own or an empty plan.
 *
 * The answer never carries `inheritedPlan`, so folding twice is a no-op.
 */
export function applyInheritedPlan<F extends string>(
  state: TenantEntitlementState<F>,
  tenantId: string | null = null,
): TenantEntitlementState<F> {
  const { inheritedPlan, ...own } = state;
  if (inheritedPlan === undefined) return state;
  if (inheritedPlan === null) throw new InheritedPlanMissingError(tenantId);

  return {
    ...own,
    plan: inheritedPlan.plan,
    planKey: inheritedPlan.planKey ?? null,
    // The root's status, never the tenant's own: absent reads `'active'`,
    // the same default a standalone tenant gets.
    status: inheritedPlan.status ?? 'active',
  };
}
