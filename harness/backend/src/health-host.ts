/**
 * The `@12-apps/health` adoption (FUT-6335), through the wiring consumer like
 * every other surface here. What is genuinely the HOST's, and all that is
 * here: which build this process is, and what "healthy" means for it — this
 * harness's one dependency is its PGlite, so its one check is a `select 1`.
 *
 * Mounted at `/api`, so the package's routes answer at `/api/health` and
 * `/api/version`. The harness's own `/health` (app.ts) is the server's
 * liveness line and stays where it is.
 */
import type { PGlite } from '@electric-sql/pglite';
import { healthManifest } from '@12-apps/health/manifest';
import { healthServerManifest } from '@12-apps/health/manifest/server';
import type { MountedRoute } from '@12-apps/wiring';
import { createWiringHost, type WiringReport } from '@12-apps/wiring/consumer';
import type { Hono } from 'hono';

import { harnessLoggerFor, honoRouterFor } from './wire-hono';

/** Where `mount-surfaces.ts` hangs the router — the adoption's claim. */
export const HEALTH_MOUNT_PATH = '/api';

export const HARNESS_VERSION = { name: 'backend-harness', version: '0.0.0', environment: 'harness' } as const;

export function wireHealth(pg: PGlite): {
  router: Hono;
  report: WiringReport;
  routes: readonly MountedRoute[];
} {
  const host = createWiringHost({ name: 'harness-backend', kind: 'server', ports: { loggerFor: harnessLoggerFor } });
  host.adoptServer({
    manifest: healthManifest,
    server: healthServerManifest,
    bindings: {
      http: {
        mountPath: HEALTH_MOUNT_PATH,
        config: {
          version: HARNESS_VERSION,
          checks: { db: () => pg.query('select 1') },
          timeoutMs: 2000,
        },
      },
    },
  });
  const wired = host.assemble();
  // Both routes are `public`: the router never resolves an actor for them.
  return { router: honoRouterFor(wired.routes, () => null), report: wired.report, routes: wired.routes };
}
