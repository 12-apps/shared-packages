/**
 * `@12-apps/rbac/react/store-chain`: a store's network port and its copy
 * alone, for a host screen that runs on every device.
 *
 * `@12-apps/rbac/react` also ships the packaged admin screens, which are MUI
 * and reach the DOM, so a consumer's multi-device gate counts every value it
 * takes from that entry. A host that binds a store's Equipe to its network
 * needs only `createStoreChainPort` and the two copy packs, and those are
 * plain TypeScript over the package's transport: this entry re-exports
 * exactly them, and its `exports` entry carries a `react-native` condition
 * that names the same build, because there is nothing platform-specific to
 * swap.
 *
 * They are the SAME values as `@12-apps/rbac/react`'s, not copies: tsup's
 * `splitting` emits the shared modules as chunks both entries import.
 * `__tests__/store-chain-entry.test.ts` holds the identity and a closure that
 * imports no package at all.
 */
export {
  createStoreChainPort,
  EN_US_STORE_CHAIN_COPY,
  PT_BR_STORE_CHAIN_COPY,
  type StoreChainCopy,
  type StoreChainOptions,
  /** The options' `planLock`: the same type as `./react`'s `StoreChainPlanLock`. */
  type StoreChainPlanLock,
  type StoreChainPort,
  type StoreChainSnapshot,
} from './store-chain';
export type { RbacResult, RbacTransport } from './transport';
