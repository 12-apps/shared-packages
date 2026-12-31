/**
 * `@12-apps/billing/react` — the plan-and-billing screen.
 *
 * Built from `@12-apps/ui` alone and host-agnostic: every word, price, figure
 * and formatter is a prop.
 */
export { createWebBilling, type WebBilling, type WebBillingConfig } from "./create-web-billing";
export { PlanBillingScreen } from "./plan-billing-screen";
export { UpgradePaymentStep, UpgradePixCard } from "./upgrade-payment-step";
export type {
  BillingAccount,
  CardFormControls,
  ChangeAlert,
  ChangeFact,
  ChangeTerms,
  HistoryAction,
  HistoryBadge,
  HistoryRow,
  PaymentSummary,
  PlanBillingScreenProps,
  PlanBillingSlots,
  PlanBillingView,
  PlanBillingWords,
  PlanOption,
  PlanSummary,
  UpgradePaymentStage,
  UpgradePaymentStepProps,
  UpgradePaymentWords,
  UpgradePixWords,
} from "./types";
export type { PlanTarget, ScheduledChange } from "../next-charge";
export type { BillingInterval } from "../periods";
