/**
 * `@12-apps/entitlements/react/plan-compare`: opening the plan comparison from
 * a screen that runs on every device (FUT-6996).
 *
 * `openPlanCompare` sits in `@12-apps/entitlements/react` beside the compare
 * dialog, which draws with MUI and reaches the DOM, so a React Native bundle
 * could not import the opener. The opener itself draws nothing: it raises a
 * prompt on the upsell channel, and the host's prompt (the web `UpsellHost`,
 * or a native host's own, subscribed with `subscribeToUpsell`) opens the
 * comparison. This entry re-exports exactly the opener, the channel and their
 * types, and the 402 body parser, and its `exports` entry carries a `react-native` condition naming the
 * same file, because there is nothing platform-specific to swap.
 *
 * It is the SAME channel as `@12-apps/entitlements/react`: both entries
 * re-export `upsell-channel.ts`, so a prompt host subscribed through either
 * entry hears an opener called through the other.
 *
 * It also carries `upsellPromptFromPaymentRequired` (FUT-8315), the pure parser
 * that turns a refused request's 402 body into the prompt to raise: a host on
 * every device that meets a plan denial on a request raises the upsell from
 * the body alone, so it needs the parser beside the channel, not the web entry.
 * `__tests__/plan-compare-entry.test.ts` holds the identity and a closure that
 * reaches `react` (types only) and the pure core.
 */
export {
  openPlanCompare,
  type PlanCompareRequest,
} from './plan-compare-request';
export {
  raiseUpsell,
  subscribeToUpsell,
  type UpsellPrompt,
  type UpsellReason,
} from './upsell-channel';
export {
  upsellPromptFromPaymentRequired,
  type CompareOfferMode,
  type ComparisonRowRequest,
} from '../plan-wire';
