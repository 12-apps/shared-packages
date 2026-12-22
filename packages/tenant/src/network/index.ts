/**
 * `@12-apps/tenant/network` — the network's server half: its permission ids and
 * the HTTP route set. The screen is `@12-apps/tenant/network/react`.
 */
export {
  TENANT_NETWORK_MANAGE,
  TENANT_NETWORK_PERMISSIONS,
  TENANT_NETWORK_READ,
  type TenantNetworkPermission,
} from './permissions';
export {
  createApiTenantNetwork,
  type TenantNetworkApi,
  type TenantNetworkBulkResult,
  type TenantNetworkLogger,
  type TenantNetworkServerConfig,
  type TenantNetworkTree,
} from './server';
