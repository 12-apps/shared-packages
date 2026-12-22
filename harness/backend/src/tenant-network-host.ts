/**
 * The `@12-apps/tenant` network adoption, through the wiring consumer like the
 * routing and chat surfaces beside it.
 *
 * What is genuinely the HOST's, and all that is here: whether the network
 * feature is on (`isEnabled`, a host flag), what the caller holds (`can`, the
 * host's own permission check) and where errors are logged. The route shapes,
 * the body validation and the order of the refusals (a closed flag answers 404
 * before any permission is asked) are the package's, which is the claim under
 * test.
 *
 * The routes are a skeleton (FUT-8345): the tree is empty and the bulk write
 * returns no results. Places, their tree and their bulk write arrive with the
 * tickets after it.
 */
import { tenantManifest } from '@12-apps/tenant/manifest';
import { tenantServerManifest } from '@12-apps/tenant/manifest/server';
import { TENANT_NETWORK_MANAGE, TENANT_NETWORK_READ } from '@12-apps/tenant/network';
import { createWiringHost } from '@12-apps/wiring/consumer';
import type { Context } from 'hono';
import { getCookie } from 'hono/cookie';

import { harnessLoggerFor, honoRouterFor } from './wire-hono';

/** Where `mount-surfaces.ts` hangs the routes: `…/tenant/network/tree` and `…/tenant/network/places/bulk`. */
export const TENANT_NETWORK_MOUNT_PATH = '/api/admin/:tenantSlug/tenant';

/** The cookie this host resolves the caller from — its stand-in for a session. */
export const TENANT_NETWORK_PERSON_COOKIE = 'harness_tenant_network_person';

/** What each stand-in person holds: an owner manages, a viewer reads, anyone else holds nothing. */
const HELD: Record<string, readonly string[]> = {
  owner: [TENANT_NETWORK_READ, TENANT_NETWORK_MANAGE],
  viewer: [TENANT_NETWORK_READ],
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

export function tenantNetworkHost() {
  const wiring = createWiringHost({
    name: 'harness-backend',
    kind: 'server',
    ports: { loggerFor: harnessLoggerFor },
  });
  wiring.adoptServer({
    manifest: tenantManifest,
    server: tenantServerManifest,
    bindings: {
      http: {
        mountPath: TENANT_NETWORK_MOUNT_PATH,
        config: {
          isEnabled: () => networkEnabled,
          can: (actor: NetworkActor, permission: string) => (HELD[actor.person] ?? []).includes(permission),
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
