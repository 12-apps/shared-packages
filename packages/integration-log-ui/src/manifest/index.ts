/**
 * `@12-apps/integration-log-ui/manifest` — the SHARED wiring manifest.
 *
 * This package is one screen and nothing else, so the manifest is small and
 * every absence is a sentence:
 *
 * - **`surface`** only, in `./manifest/web`: the diagnostics screen bound to
 *   its client port.
 * - **No `areas`.** The screen is platform-only (operators of the whole
 *   platform, never a store's own back office), and where it sits in a
 *   platform console is that host's layout. Suggesting an `admin` row would
 *   invite exactly the mount the owner ruled out.
 * - **No `http`, `db`, `jobs`, `mcp`.** The recorder, the partial and the
 *   reader belong to the sibling `@12-apps/integration-log`.
 * - **No `permissions`.** Who may read diagnostics is the host's catalog,
 *   checked where the host serves the client's endpoint.
 * - **No environment reads and no packaged journeys.** Configuration arrives
 *   as props, and the journey that drives this screen is the adopting host's.
 *
 * `@12-apps/wiring` is a TYPE-ONLY devDependency: the producer assertions run
 * in this package's own test suite.
 */

import type { PackageManifest } from '@12-apps/wiring';

export const integrationLogUiManifest = {
  name: '@12-apps/integration-log-ui',
  contract: 1,
  /** The sibling's namespace: a screen error and the attempts it shows are one incident. */
  observability: { namespace: 'integration-log' },
  web: ['surface'],
} as const satisfies PackageManifest;
