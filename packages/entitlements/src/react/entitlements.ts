/**
 * `@12-apps/entitlements/react/entitlements`: the entitlement check alone, for
 * a screen that runs on every device.
 *
 * `@12-apps/entitlements/react` also ships the plan pages and the compare
 * dialog, which are MUI and reach the DOM, so a React Native bundle cannot take
 * that entry. What a screen needs to gate a control on the plan is only the
 * provider, the hooks and the headless `Entitled` / `Locked`, and those are
 * plain React: this entry re-exports exactly them, and its `exports` entry
 * carries a `react-native` condition that names the same file, because there is
 * nothing platform-specific to swap.
 *
 * It is the SAME context as `@12-apps/entitlements/react`, not a copy: both
 * entries re-export `./context`, so a host that mounts `EntitlementsProvider`
 * from either entry feeds a screen reading from the other.
 * `entitlements-entry.test.tsx` holds both promises: the identity, and a
 * closure that reaches `react` and the pure core only.
 */
export {
  EntitlementsProvider,
  Entitled,
  Locked,
  useEntitlement,
  useEntitlementSnapshot,
  useIsEntitled,
  useQuota,
  useUpsell,
  type EntitledProps,
  type EntitlementsProviderProps,
  type LockedProps,
  type QuotaView,
  type UpsellRequest,
} from './context';

export type {
  EntitlementDecision,
  EntitlementReason,
  EntitlementSnapshot,
  LifecycleStatus,
  RevokePolicy,
} from '../core/types';
