/**
 * `@12-apps/rbac/react/network-team`: the network's Equipe screen, Pessoas
 * and Papéis, for a host whose screens run on every device (FUT-8315).
 *
 * `@12-apps/rbac/react` also ships the packaged store admin screens, which are
 * MUI and reach the DOM, so a host held to a multi-device gate cannot take that
 * entry. `NetworkTeamScreen` and the Papéis tab are built from `@12-apps/ui`
 * entries that declare a native build (the shared role form included), and
 * this entry re-exports exactly those two paths: the screen, its port contract,
 * its copies, the port over the package's own routes with the transport it
 * rides, the in-memory port, and the Papéis tab's hook, port and copies. The
 * host builds the tab with `useNetworkRolesTab` and hands it to the screen as
 * `rolesTab`.
 *
 * These are the SAME values as `@12-apps/rbac/react`'s (tsup's `splitting`
 * emits one chunk both entries import), re-exported from their own modules
 * rather than `./network-team`'s barrel. The role copies read the role form's
 * own word packs, never the whole web pack, which reaches
 * `@12-apps/forms-core`. `__tests__/network-team-entry.test.ts` pins the
 * identity, the list, and a run-time closure of `react` and native-built ui
 * entries only. `createNetworkTeamPort` is this entry's own: the store admin
 * host has no network team to read.
 */
export { NetworkTeamScreen, type NetworkTeamRolesTab, type NetworkTeamScreenProps } from './network-team/screen';
export type { NetworkTeamCopy } from './network-team/copy';
/** The screen's `planLock`: the same type as `./react`'s `StoreChainPlanLock`. */
export type { PlanLock } from './network-team/plan-locked-read';
export { PT_BR_NETWORK_TEAM_COPY } from './network-team/pt-BR';
export { EN_US_NETWORK_TEAM_COPY } from './network-team/en-US';
export { createNetworkTeamPort } from './network-team/http-port';
export { httpRbacTransport, RbacHttpError, type RbacRefusal, type RbacResult, type RbacTransport } from './transport';
export {
  createMemoryNetworkTeamPort,
  type MemoryNetworkTeamPort,
  type MemoryNetworkTeamPortOptions,
} from './network-team/memory-port';
export type {
  NetworkAccess,
  NetworkAccessChange,
  NetworkErrorReporter,
  NetworkInvite,
  NetworkPerson,
  NetworkPlace,
  NetworkPlaceKind,
  NetworkRole,
  NetworkRoleLevel,
  NetworkTeamPort,
  NetworkTeamSnapshot,
  NetworkTeamViewer,
  NetworkTeamWriteResult,
} from './network-team/types';
export { useNetworkRolesTab, type NetworkRolesTabOptions } from './network-team/use-network-roles-tab';
export { createNetworkRolesPort } from './network-team/roles-http-port';
export type { NetworkRolesCopy } from './network-team/roles-copy';
export { PT_BR_NETWORK_ROLES_COPY } from './network-team/roles-pt-BR';
export { EN_US_NETWORK_ROLES_COPY } from './network-team/roles-en-US';
export type {
  NetworkRoleHolder,
  NetworkRoleInput,
  NetworkRoleRecord,
  NetworkRolesPort,
  NetworkRolesSnapshot,
  NetworkRolesViewer,
  NetworkRoleWriteResult,
} from './network-team/roles-types';
