// The integration client (FUT-6124). Free of import-time side effects: it is
// also reachable as `@12-apps/shared-helpers/requests/integration-client`,
// which does not load `apiFactory` (that one replaces undici's global dispatcher).
export * from './client';
export * from './error';
export { DEFAULT_CONNECT_ERROR_CODES, isConnectError } from './policy';
export * from './types';
