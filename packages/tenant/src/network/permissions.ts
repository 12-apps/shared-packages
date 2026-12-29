/**
 * The network's permission ids: one to see the network, one to manage its
 * places.
 *
 * The shape is `@12-apps/rbac`'s `PermissionContribution`, declared against
 * the wiring contract's twin restated in `./wire` rather than by depending on
 * rbac or on wiring (an optional peer): a host may run any RBAC, or none, and
 * maps these ids to its own roles. The labels are
 * absent on purpose: a label is a word in a language, and the host supplies its
 * own where it shows a permission picker.
 *
 * Prefixed with the package name, as every package's ids are: the wiring host
 * refuses a duplicate id across packages.
 *
 * The ids are checked AT A PLACE once the tree is served (a person sees and
 * changes only what is at or below the places they hold the id at); the
 * skeleton asks the host's `can` once per call.
 */
import type { TenantNetworkPermissionsContribution } from './wire';

/** See the network: its tree and its places. */
export const TENANT_NETWORK_READ = 'tenant:network:read';
/** Create, rename, move and delete the network's places. */
export const TENANT_NETWORK_MANAGE = 'tenant:network:places:manage';

/** Either network permission id. */
export type TenantNetworkPermission = typeof TENANT_NETWORK_READ | typeof TENANT_NETWORK_MANAGE;

export const TENANT_NETWORK_PERMISSIONS = {
  source: '@12-apps/tenant',
  ids: [TENANT_NETWORK_READ, TENANT_NETWORK_MANAGE],
  permissions: {
    [TENANT_NETWORK_READ]: { kind: 'class' },
    [TENANT_NETWORK_MANAGE]: { kind: 'class' },
  },
} as const satisfies TenantNetworkPermissionsContribution;
