/**
 * The network routes' config: its shape, its check at construction (a
 * missing piece is a `TenantConfigError` naming its key, never a 500 at the
 * first call), and how the caller's access is read once per request.
 */
import type { TenantPlacesPort } from '../port';
import { TenantConfigError } from '../validate';
import { accessOf, type TenantNetworkAccess, type TenantNetworkGrant } from './access';
import type { TenantNetworkPermission } from './permissions';
import type { TenantPlaceHooks } from './places-types';

/** Where a failure is filed: the host's logger, scoped to the package's namespace. */
export interface TenantNetworkLogger {
  error(message: string, ...meta: unknown[]): void;
}

/** The tree's default cap: the most places one `GET /network/tree` answers. */
export const TENANT_NETWORK_TREE_LIMIT = 500;

/** The most rows one `POST /network/places/bulk` takes. */
export const TENANT_NETWORK_BULK_LIMIT = 100;

export interface TenantNetworkServerConfig<TActor = unknown, Tx = unknown> {
  /** The closed feature flag, evaluated by the host per caller. `false` hides every route (404). */
  isEnabled(actor: TActor): boolean | Promise<boolean>;
  /**
   * The places at which the caller holds each network permission id, as the
   * host resolved them from its own roles; called ONCE per request. A grant
   * covers its place and every place below it. Required with `places`.
   */
  access?(actor: TActor): readonly TenantNetworkGrant[] | Promise<readonly TenantNetworkGrant[]>;
  /**
   * @deprecated Use `access`: a yes or no for the whole caller cannot say at
   * which place, so it is accepted only WITHOUT `places` (the 1.11 stub
   * routes), and only when `access` is absent.
   */
  can?(actor: TActor, permission: TenantNetworkPermission): boolean | Promise<boolean>;
  /** The host's places port (`createTenantPlaces`'s): with it the routes read and write places. */
  places?: TenantPlacesPort<Tx>;
  /** Run `work` in ONE host transaction: commit when it resolves, roll back when it throws. Required with `places`. */
  transaction?<T>(work: (tx: Tx) => Promise<T>): Promise<T>;
  /** Handed to `createTenantPlaces`: each runs inside the route's transaction. */
  hooks?: TenantPlaceHooks<Tx>;
  /** The most places the tree answers (default 500); past it the answer says `truncated`. */
  treeLimit?: number;
  logger: TenantNetworkLogger;
}

/** Whether the caller holds a permission, and where. */
export type TenantNetworkCheck<TActor> = (actor: TActor) => Promise<TenantNetworkAccess | LegacyCheck>;

/** The deprecated `can`: a yes or no per permission, at no place in particular. */
export interface LegacyCheck {
  legacy: (permission: TenantNetworkPermission) => Promise<boolean>;
}

/** `key` is the full config key named in the error (`network.logger.error`), as ADOPTING.md lists it. */
function requireFunction(bag: object, member: string, key: string): void {
  if (typeof (bag as Record<string, unknown>)[member] !== 'function') {
    throw new TenantConfigError(key, 'must be a function');
  }
}

function assertStore<TActor, Tx>(config: TenantNetworkServerConfig<TActor, Tx>): void {
  const hasPlaces = config.places !== undefined;
  const hasTransaction = config.transaction !== undefined;
  if (!hasPlaces && !hasTransaction) return;
  if (!hasPlaces || config.places === null || typeof config.places !== 'object') {
    throw new TenantConfigError('network.places', 'is required with network.transaction');
  }
  requireFunction(config, 'transaction', 'network.transaction');
  if (typeof config.access !== 'function') {
    throw new TenantConfigError('network.access', 'is required with network.places (`can` cannot say at which place)');
  }
}

function assertTreeLimit(limit: unknown): void {
  if (limit === undefined) return;
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) {
    throw new TenantConfigError('network.treeLimit', 'must be a positive integer');
  }
}

export function assertNetworkConfig<TActor, Tx>(config: TenantNetworkServerConfig<TActor, Tx>): void {
  if (config === null || typeof config !== 'object') {
    throw new TenantConfigError('network', 'is required');
  }
  requireFunction(config, 'isEnabled', 'network.isEnabled');
  if (typeof config.access !== 'function' && typeof config.can !== 'function') {
    throw new TenantConfigError('network.access', 'must be a function');
  }
  if (config.logger === null || typeof config.logger !== 'object') {
    throw new TenantConfigError('network.logger', 'is required');
  }
  requireFunction(config.logger, 'error', 'network.logger.error');
  assertStore(config);
  assertTreeLimit(config.treeLimit);
}

/** The caller's access, read once per request: `access` when given, else the deprecated `can`. */
export function checkOf<TActor, Tx>(config: TenantNetworkServerConfig<TActor, Tx>): TenantNetworkCheck<TActor> {
  const { access, can } = config;
  if (typeof access === 'function') {
    return async (actor) => accessOf(await access.call(config, actor));
  }
  const legacyCan = can as NonNullable<typeof can>;
  return (actor) =>
    Promise.resolve({
      legacy: async (permission) => (await legacyCan.call(config, actor, permission)) === true,
    });
}
