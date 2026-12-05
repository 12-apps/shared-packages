/**
 * `@12-apps/health/manifest` — the shared wiring manifest.
 *
 * One runtime capability, `http`: `GET /health` and `GET /version`, both
 * `public`. Everything else the contract names is answered in
 * `.wiring-conformance.json` with the reason this package does not need it.
 *
 * `@12-apps/wiring` is a type-only devDependency with an optional peer; the
 * producer assertions run in this package's own suite.
 */
import type { PackageManifest } from "@12-apps/wiring";

export const healthManifest = {
  name: "@12-apps/health",
  contract: 1,
  observability: { namespace: "health" },
  server: ["http"],
} as const satisfies PackageManifest;
