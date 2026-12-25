/**
 * `@12-apps/rbac/react/network-team`: the network's Equipe screen, Pessoas
 * only, for a host whose screens run on every device (FUT-8315).
 *
 * `@12-apps/rbac/react` also ships the packaged store admin screens, which are
 * MUI and reach the DOM, so a host held to a multi-device gate cannot take that
 * entry. `NetworkTeamScreen` itself is built from `@12-apps/ui` entries that
 * declare a native build, and this entry re-exports exactly the Pessoas path:
 * the screen, its port contract, its copies, the port over the package's own
 * routes with the transport it rides, and the in-memory port. The Papéis
 * tab stays out: the screen takes it as `rolesTab`, built by the host, and its
 * role form is still MUI.
 *
 * These are the SAME values as `@12-apps/rbac/react`'s (tsup's `splitting`
 * emits one chunk both entries import), re-exported from their own modules
 * rather than `./network-team`'s barrel, which also carries Papéis.
 * `__tests__/network-team-entry.test.ts` pins the identity, the list, and a
 * run-time closure of `react` and native-built ui entries only.
 * `createNetworkTeamPort` is this entry's own: the store admin host has no
 * network team to read.
 */
export { NetworkTeamScreen, type NetworkTeamRolesTab, type NetworkTeamScreenProps } from './network-team/screen';
export type { NetworkTeamCopy } from './network-team/copy';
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
