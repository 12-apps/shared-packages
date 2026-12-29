/**
 * The wiring contract's route, request, response and permissions shapes,
 * restated here so `@12-apps/tenant/network` never imports `@12-apps/wiring`.
 *
 * Wiring is an OPTIONAL peer: a host that mounts the network routes through its
 * own adapter has no wiring installed, and a type import of it from this entry
 * is an unresolved module in that host's `tsc` (FUT-9282). The wiring contract
 * itself is written to be restated (its `http` and `permissions` capabilities
 * say so), and these twins match it STRUCTURALLY: a route built here is a
 * wiring `WireRoute` and the permission ids are a `WirePermissionsContribution`
 * without either side importing the other. `network-wire-twins.test.ts` holds
 * the two in step.
 */

/** Twin of wiring's `WireHttpMethod`. */
export type TenantNetworkHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Twin of wiring's `WireRequest`: the parsed request the host's adapter builds. */
export interface TenantNetworkRequest<TActor = unknown> {
  actor: TActor;
  params: Record<string, string | undefined>;
  query: Record<string, string | undefined>;
  body?: unknown;
  locale?: string;
  request?: Request;
}

/** Twin of wiring's `WireResponse`: `undefined` body means no body (204). */
export interface TenantNetworkResponse {
  status: number;
  body: unknown;
}

/** Twin of wiring's `WireRoute` (its JSON answer half), with the policy fields. */
export interface TenantNetworkRoute<TActor = unknown> {
  kind?: 'authenticated' | 'webhook' | 'public';
  permission?: string;
  entitlement?: string;
  quota?: string;
  method: TenantNetworkHttpMethod;
  path: string;
  transport?: 'json' | 'stream';
  wildcardParam?: string;
  handle(request: TenantNetworkRequest<TActor>): Promise<TenantNetworkResponse>;
}

/** Twin of wiring's `WirePermissionsContribution`, as far as the network's ids use it. */
export interface TenantNetworkPermissionsContribution {
  readonly source: string;
  readonly ids: readonly string[];
  readonly permissions: Readonly<Record<string, { readonly kind: 'class' | 'instance' }>>;
}
