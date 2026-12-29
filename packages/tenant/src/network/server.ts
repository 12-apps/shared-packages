/**
 * `createApiTenantNetwork(config) → { routes }` — the network's HTTP half, as
 * framework-neutral route descriptors the host mounts through the wiring's
 * `http` capability.
 *
 * With `places` (the host's places port), `transaction` and `access`:
 *
 * - `GET /network/tree` (read): every place the caller may read, shallowest
 *   first, capped at `treeLimit` (`truncated` past it);
 * - `POST /network/places/bulk` (manage): the places' one write (ADR 0248),
 *   at most 100 rows, all or nothing in one transaction, `validateOnly` plans;
 * - `DELETE /network/places/:id` (manage): delete a group, `?confirm=true`
 *   when it holds other groups;
 * - `GET /network/address?parentId&address[&exceptId]` (manage): whether an
 *   address is free there, before the create is sent.
 *
 * The permission is checked AT A PLACE (ADR 0117): the host answers where
 * the caller holds each permission (`access`), a grant covers its place and
 * everything below it, and each route checks the place it acts at. Holding
 * the route's permission nowhere is a 403 before any read.
 *
 * Without `places` the routes are the 1.11 stubs (an empty tree, a bulk that
 * writes nothing), checked by `access` or the deprecated `can`.
 *
 * What is the host's: the flag (`isEnabled`, off answers 404, as if the route
 * did not exist), the caller's grants, the places port, the transaction and the
 * logger a failure is filed under. The package imports no RBAC, flag or plan
 * package: all of them reach it through this config.
 */
import type { TenantNetworkAccess } from './access';
import { TENANT_NETWORK_MANAGE, TENANT_NETWORK_READ, type TenantNetworkPermission } from './permissions';
import { createTenantPlaces } from './places';
import { bulkBodyOf, bulkEnvelopeOf, runBulk, type TenantNetworkBulkResult } from './server-bulk';
import {
  TENANT_NETWORK_TREE_LIMIT,
  assertNetworkConfig,
  checkOf,
  type TenantNetworkServerConfig,
} from './server-config';
import { bulkRefusalResponse } from './server-errors';
import { checkAddress, deletePlace, type PlaceRouteContext } from './server-places';
import { readTree, type TenantNetworkTree } from './server-tree';
import type {
  TenantNetworkRequest as WireRequest,
  TenantNetworkResponse as WireResponse,
  TenantNetworkRoute as WireRoute,
} from './wire';

export interface TenantNetworkApi<TActor = unknown> {
  routes: WireRoute<TActor>[];
}

const NOT_FOUND: WireResponse = { status: 404, body: { error: 'not-found' } };
const FORBIDDEN: WireResponse = { status: 403, body: { error: 'forbidden' } };
const INTERNAL: WireResponse = { status: 500, body: { error: 'internal' } };
const NO_ACCESS: TenantNetworkAccess = { at: () => new Set() };

type Handler<TActor> = (
  request: WireRequest<TActor>,
  access: TenantNetworkAccess,
) => Promise<WireResponse> | WireResponse;

type Route<TActor> = [method: WireRoute<TActor>['method'], path: string, TenantNetworkPermission, Handler<TActor>];

/** Flag, then the caller's access (read once), then the route's permission somewhere, then the handler; a throw is a logged 500. */
function guarded<TActor, Tx>(
  config: TenantNetworkServerConfig<TActor, Tx>,
  [method, path, permission, handler]: Route<TActor>,
): WireRoute<TActor> {
  const check = checkOf(config);
  const name = `${method} ${path}`;
  return {
    method,
    path,
    permission,
    handle: async (request) => {
      try {
        if (!(await config.isEnabled(request.actor))) return NOT_FOUND;
        const access = await check(request.actor);
        if ('legacy' in access) {
          return (await access.legacy(permission)) ? await handler(request, NO_ACCESS) : FORBIDDEN;
        }
        if (access.at(permission).size === 0) return FORBIDDEN;
        return await handler(request, access);
      } catch (error) {
        config.logger.error(`tenant: ${name} failed`, error);
        return INTERNAL;
      }
    },
  };
}

function invalidBody(problems: unknown[]): WireResponse {
  return { status: 422, body: { error: 'invalid-body', problems } };
}

/** The 1.11 routes, kept for a host with no places port yet: nothing is read or written. */
function stubRoutes<TActor>(): Route<TActor>[] {
  const tree: TenantNetworkTree = { places: [], truncated: false };
  return [
    ['GET', '/network/tree', TENANT_NETWORK_READ, () => ({ status: 200, body: { data: tree } })],
    [
      'POST',
      '/network/places/bulk',
      TENANT_NETWORK_MANAGE,
      (request) => {
        const parsed = bulkEnvelopeOf(request.body);
        if ('problems' in parsed) return invalidBody(parsed.problems);
        const data: TenantNetworkBulkResult = {
          validateOnly: parsed.validateOnly,
          results: [],
        };
        return { status: 200, body: { data } };
      },
    ],
  ];
}

function placeRoutes<TActor, Tx>(ctx: PlaceRouteContext<Tx>, treeLimit: number): Route<TActor>[] {
  return [
    [
      'GET',
      '/network/tree',
      TENANT_NETWORK_READ,
      async (_request, access) => ({
        status: 200,
        body: { data: await readTree(ctx.places, access, treeLimit) },
      }),
    ],
    [
      'POST',
      '/network/places/bulk',
      TENANT_NETWORK_MANAGE,
      async (request, access) => {
        const parsed = bulkBodyOf(request.body);
        if ('problems' in parsed) return invalidBody(parsed.problems);
        const outcome = await runBulk(ctx.places, ctx.transaction, access, parsed);
        if (outcome.problems.length > 0) return bulkRefusalResponse(outcome.problems);
        const data: TenantNetworkBulkResult = {
          validateOnly: parsed.validateOnly,
          results: outcome.results,
        };
        return { status: 200, body: { data } };
      },
    ],
    ['DELETE', '/network/places/:id', TENANT_NETWORK_MANAGE, (request, access) => deletePlace(ctx, access, request)],
    ['GET', '/network/address', TENANT_NETWORK_MANAGE, (request, access) => checkAddress(ctx, access, request)],
  ];
}

export function createApiTenantNetwork<TActor = unknown, Tx = unknown>(
  config: TenantNetworkServerConfig<TActor, Tx>,
): TenantNetworkApi<TActor> {
  assertNetworkConfig(config);
  const { places: port, transaction } = config;
  /** The host's own method, called on the config so a `this` inside it holds. */
  const host = config as Required<Pick<TenantNetworkServerConfig<TActor, Tx>, 'transaction'>>;
  const routes =
    port === undefined || transaction === undefined
      ? stubRoutes<TActor>()
      : placeRoutes<TActor, Tx>(
          {
            port,
            places: createTenantPlaces(port, config.hooks === undefined ? {} : { hooks: config.hooks }),
            transaction: (work) => host.transaction(work),
          },
          config.treeLimit ?? TENANT_NETWORK_TREE_LIMIT,
        );
  return { routes: routes.map((route) => guarded(config, route)) };
}

export type { TenantNetworkBulkResult, TenantNetworkBulkRowResult } from './server-bulk';
export type { TenantNetworkLogger, TenantNetworkServerConfig } from './server-config';
export type { TenantNetworkProblem, TenantNetworkProblemCode } from './server-errors';
export type { TenantNetworkTree, TenantNetworkTreePlace } from './server-tree';
