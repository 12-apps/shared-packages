/**
 * `@12-apps/integration-log-ui/manifest/web` — the web capability.
 *
 * `surface.create` IS `createWebIntegrationDiagnostics`, unchanged. No
 * `areas`: see `./index` (the screen is platform-only, and its place in a
 * platform console is the host's).
 */

import type { AnyWebManifest } from '@12-apps/wiring';

import { createWebIntegrationDiagnostics } from '../create-web-integration-diagnostics';

export const integrationLogUiWebManifest = {
  name: '@12-apps/integration-log-ui',
  surface: { create: createWebIntegrationDiagnostics },
} as const satisfies AnyWebManifest;
