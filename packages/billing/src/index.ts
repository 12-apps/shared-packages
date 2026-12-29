/**
 * `@12-apps/billing` — subscription billing, minus every opinion.
 *
 * This entry is the ISOMORPHIC half: period arithmetic, the lifecycle
 * vocabulary and its ageing, and the seam that turns a subscription row into
 * an entitlement layer, and usage past an allowance composed into a cycle's
 * charge with a breakdown that sums (FUT-5094), and pricing per unit with
 * the proration of a paid year, a change at the next charge and the root
 * check (FUT-8321). Zero runtime dependencies,
 * so a browser bundle that needs to say "this account is past due" pays
 * nothing for the money path.
 *
 * Everything that touches a payment provider — the retry policy, the cycle
 * collector, the card-on-file surface — lives behind `./server`, because
 * `@12-apps/payments-backend` is server code and an import of it from a
 * shared entry would drag `node:crypto` into every SPA that ever read a
 * billing status.
 *
 * The wiring manifests live behind `./manifest` and `./manifest/server`.
 */
export {
  BillingBreakdownError,
  BillingConfigError,
  BillingNotRootError,
  BillingScheduleError,
  BillingUnitError,
  BillingUsageError,
} from "./errors";
export { checkBreakdown } from "./breakdown";
export { createUsagePricing } from "./usage";
export { createUnitPricing, cycleChargeKey, proratedChargeKey, upgradeChargeKey } from "./units";
export { prorateMonth, prorateYear, prorationDaysLeft } from "./proration";
export {
  nextCharge,
  scheduleChange,
  undoChange,
  type NextCharge,
  type NextChargeInput,
  type PlanTarget,
  type ScheduledChange,
  type SubscriptionTerms,
  type UnitPrice,
} from "./next-charge";
export { createRootGuard, type RootCheck, type RootGuard } from "./root";
export type {
  UnitCharge,
  UnitCycleInput,
  UnitPricing,
  UnitPricingPolicy,
  UnitProrationInput,
  UnitUpgradeInput,
  UnitPromotion,
} from "./unit-types";
export type {
  BaseLine,
  BilledOverage,
  ComposeBase,
  ComposeInput,
  CycleCharge,
  CycleChargeLine,
  CycleChargeResult,
  MeteredAllowance,
  OverageLine,
  PromotedUnitLine,
  ProratedLine,
  UpgradeDifferenceLine,
  UnitLine,
  UnitsLine,
  UsagePeriod,
  UsagePricing,
  UsagePricingPolicy,
  UsageReading,
} from "./usage-types";
export {
  anchorDayOf,
  isBillingInterval,
  nextPeriod,
  periodEnd,
  trialEnd,
  type BillingInterval,
} from "./periods";
export {
  BILLING_STATUSES,
  createBillingLifecycle,
  isBillingStatus,
  type BillingLifecycle,
  type BillingLifecyclePolicy,
  type BillingStatus,
  type SubscriptionTiming,
} from "./status";
export {
  createBillingLayer,
  type BillingLayer,
  type BillingLayerPolicy,
  type SubscriptionBillingRow,
} from "./layer";
