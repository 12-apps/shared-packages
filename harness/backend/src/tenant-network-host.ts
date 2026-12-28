/**
 * The `@12-apps/tenant` network adoption, through the wiring consumer like the
 * routing and chat surfaces beside it.
 *
 * What is genuinely the HOST's, and all that is here: whether the network
 * feature is on (`isEnabled`, a host flag), where the caller holds each
 * network permission (`access`, the host's own roles resolved to places), the
 * places table and its port (`tenant-network-db.ts`), the transaction and
 * where errors are logged. The route shapes, the body validation, the check
 * at a place and the order of the refusals (a closed flag answers 404 before
 * any permission is asked) are the package's, which is the claim under test.
 */
import type { PGlite } from '@electric-sql/pglite';
import { tenantManifest } from '@12-apps/tenant/manifest';
import { tenantServerManifest } from '@12-apps/tenant/manifest/server';
import { TENANT_NETWORK_MANAGE, TENANT_NETWORK_READ } from '@12-apps/tenant/network';
import { createWiringHost } from '@12-apps/wiring/consumer';
import type { Context } from 'hono';
import { getCookie } from 'hono/cookie';

import type { SqlRunner } from './rbac-db-shared';
import { tenantPlacesPort } from './tenant-network-db';
import { harnessLoggerFor, honoRouterFor } from './wire-hono';

/** Where `mount-surfaces.ts` hangs the routes: `…/network/tree`, `…/network/places/bulk` and the rest. */
export const TENANT_NETWORK_MOUNT_PATH = '/api/admin/:tenantSlug';

/** The cookie this host resolves the caller from — its stand-in for a session. */
export const TENANT_NETWORK_PERSON_COOKIE = 'harness_tenant_network_person';

const BOTH = [TENANT_NETWORK_READ, TENANT_NETWORK_MANAGE];

/**
 * Where each stand-in person holds what: an owner manages network A, a viewer
 * reads it, a north manager manages only the north group, a two-network owner
 * manages both networks, anyone else holds nothing.
 */
const GRANTS: Record<string, readonly { placeId: string; permissions: readonly string[] }[]> = {
  owner: [{ placeId: 'net-a', permissions: BOTH }],
  viewer: [{ placeId: 'net-a', permissions: [TENANT_NETWORK_READ] }],
  'north-manager': [{ placeId: 'north', permissions: BOTH }],
  'two-networks': [
    { placeId: 'net-a', permissions: BOTH },
    { placeId: 'net-b', permissions: BOTH },
  ],
};

/** Whether the host's network flag is on. Flipped through {@link setTenantNetworkEnabled}, reset by `/__harness/reset`. */
let networkEnabled = true;

/** Close (or reopen) the host's network flag — the suite's one switch. */
export function setTenantNetworkEnabled(enabled: boolean): void {
  networkEnabled = enabled;
}

interface NetworkActor {
  person: string;
}

function tenantNetworkActorOf(c: Context): NetworkActor | null {
  const person = getCookie(c, TENANT_NETWORK_PERSON_COOKIE);
  return person ? { person } : null;
}

export function tenantNetworkHost(pg: PGlite) {
  const wiring = createWiringHost({
    name: 'harness-backend',
    kind: 'server',
    ports: { loggerFor: harnessLoggerFor },
  });
  wiring.adoptServer({
    manifest: tenantManifest,
    // The packaged network journeys drive screens, and this is a Node process:
    // `harness/frontend` answers for the world.
    e2e: { declined: 'the journeys drive screens — the web harness answers for the world' },
    server: tenantServerManifest,
    bindings: {
      http: {
        mountPath: TENANT_NETWORK_MOUNT_PATH,
        config: {
          isEnabled: () => networkEnabled,
          access: (actor: NetworkActor) => GRANTS[actor.person] ?? [],
          places: tenantPlacesPort(pg),
          transaction: <T>(work: (tx: SqlRunner) => Promise<T>) => pg.transaction((tx) => work(tx)),
          logger: harnessLoggerFor('tenant'),
        },
      },
    },
  });
  const wired = wiring.assemble();
  return {
    router: honoRouterFor(wired.routes, tenantNetworkActorOf),
    report: wired.report,
    routes: wired.routes,
  };
}
