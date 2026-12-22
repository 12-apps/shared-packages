/**
 * `createApiTenantNetwork(config) → { routes }` — the network's HTTP half, as
 * framework-neutral route descriptors the host mounts through the wiring's
 * `http` capability.
 *
 * SKELETON. Two stub routes, each behind the host's feature flag and its
 * permission, so the capabilities are open and the later slices fill them:
 *
 * - `GET /network/tree` answers an empty tree;
 * - `POST /network/places/bulk` is the places' one write (ADR 0248: one
 *   all-or-nothing call, rows with an `id` patch, rows without create,
 *   `validateOnly` plans), and answers with no result yet: nothing is written.
 *
 * What is the host's: whether the network is on for this caller (`isEnabled`,
 * the closed flag: off answers 404, as if the route did not exist), whether the
 * caller holds a permission (`can`, mapped to the host's own roles) and the
 * logger a failure is filed under. The package imports no RBAC, flag or plan
 * package: all three reach it through this config.
 */
import type { WireRequest, WireResponse, WireRoute } from '@12-apps/wiring';

import { TenantConfigError } from '../validate';
import {
  TENANT_NETWORK_MANAGE,
  TENANT_NETWORK_READ,
  type TenantNetworkPermission,
} from './permissions';

/** Where a failure is filed: the host's logger, scoped to the package's namespace. */
export interface TenantNetworkLogger {
  error(message: string, ...meta: unknown[]): void;
}

export interface TenantNetworkServerConfig<TActor = unknown> {
  /** The closed feature flag, evaluated by the host per caller. `false` hides every route (404). */
  isEnabled(actor: TActor): boolean | Promise<boolean>;
  /** Whether the caller holds the permission: the host maps the ids to its roles. */
  can(actor: TActor, permission: TenantNetworkPermission): boolean | Promise<boolean>;
  logger: TenantNetworkLogger;
}

export interface TenantNetworkApi<TActor = unknown> {
  routes: WireRoute<TActor>[];
}

/** The stub tree: no place yet. */
export interface TenantNetworkTree {
  places: never[];
}

/** The answer to the places' bulk write: what was planned (or done), per row. */
export interface TenantNetworkBulkResult {
  validateOnly: boolean;
  results: never[];
}

const NOT_FOUND: WireResponse = { status: 404, body: { error: 'not-found' } };
const FORBIDDEN: WireResponse = { status: 403, body: { error: 'forbidden' } };
const INTERNAL: WireResponse = { status: 500, body: { error: 'internal' } };

/** `key` is the full config key named in the error (`network.logger.error`), as ADOPTING.md lists it. */
function requireFunction(bag: object, member: string, key: string): void {
  if (typeof (bag as Record<string, unknown>)[member] !== 'function') {
    throw new TenantConfigError(key, 'must be a function');
  }
}

function assertNetworkConfig<TActor>(config: TenantNetworkServerConfig<TActor>): void {
  if (config === null || typeof config !== 'object') {
    throw new TenantConfigError('network', 'is required');
  }
  requireFunction(config, 'isEnabled', 'network.isEnabled');
  requireFunction(config, 'can', 'network.can');
  if (config.logger === null || typeof config.logger !== 'object') {
    throw new TenantConfigError('network.logger', 'is required');
  }
  requireFunction(config.logger, 'error', 'network.logger.error');
}

type Handler<TActor> = (request: WireRequest<TActor>) => Promise<WireResponse> | WireResponse;

/** Flag, then permission, then the handler; a throw anywhere is a logged 500. */
function guarded<TActor>(
  config: TenantNetworkServerConfig<TActor>,
  name: string,
  permission: TenantNetworkPermission,
  handler: Handler<TActor>,
): (request: WireRequest<TActor>) => Promise<WireResponse> {
  return async (request) => {
    try {
      if (!(await config.isEnabled(request.actor))) return NOT_FOUND;
      if (!(await config.can(request.actor, permission))) return FORBIDDEN;
      return await handler(request);
    } catch (error) {
      config.logger.error(`tenant: ${name} failed`, error);
      return INTERNAL;
    }
  };
}

type BulkBody = { rows: unknown[]; validateOnly: boolean };

/** The body, or the field that refuses it. */
function bulkBodyOf(body: unknown): BulkBody | { problem: 'rows' | 'validateOnly' } {
  if (body === null || typeof body !== 'object') return { problem: 'rows' };
  const { rows, validateOnly } = body as { rows?: unknown; validateOnly?: unknown };
  if (!Array.isArray(rows)) return { problem: 'rows' };
  if (validateOnly !== undefined && typeof validateOnly !== 'boolean') return { problem: 'validateOnly' };
  return { rows, validateOnly: validateOnly === true };
}

export function createApiTenantNetwork<TActor = unknown>(
  config: TenantNetworkServerConfig<TActor>,
): TenantNetworkApi<TActor> {
  assertNetworkConfig(config);
  const tree: WireRoute<TActor> = {
    method: 'GET',
    path: '/network/tree',
    permission: TENANT_NETWORK_READ,
    handle: guarded(config, 'GET /network/tree', TENANT_NETWORK_READ, () => {
      const data: TenantNetworkTree = { places: [] };
      return { status: 200, body: { data } };
    }),
  };
  const bulk: WireRoute<TActor> = {
    method: 'POST',
    path: '/network/places/bulk',
    permission: TENANT_NETWORK_MANAGE,
    handle: guarded(config, 'POST /network/places/bulk', TENANT_NETWORK_MANAGE, (request) => {
      const parsed = bulkBodyOf(request.body);
      if ('problem' in parsed) {
        return { status: 422, body: { error: 'invalid-body', problems: [{ path: parsed.problem }] } };
      }
      const data: TenantNetworkBulkResult = { validateOnly: parsed.validateOnly, results: [] };
      return { status: 200, body: { data } };
    }),
  };
  return { routes: [tree, bulk] };
}
