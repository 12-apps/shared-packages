/**
 * `@12-apps/integration-log/manifest` — the SHARED wiring manifest.
 *
 * - `db` — the Prisma partial (`prisma/integration-log.prisma`: the attempt
 *   row and its correlation index rows) and its migrations, which a host
 *   copies into its own schema and migration folder.
 *
 * Narrowings, each argued in `.wiring-conformance.json`: no routes, jobs,
 * screens, permissions, notifications, MCP tools, packaged journeys or env
 * reads. The recorder is a library a host calls; the diagnostics screen,
 * the staff tool and the prune schedule are the host's, over the `reader`
 * and `prune` this package exports.
 *
 * `@12-apps/wiring` is a TYPE-ONLY devDependency: the manifest is a plain
 * `satisfies`-checked value, and the producer's assertions run in this
 * package's own test suite.
 */
import type { PackageManifest } from '@12-apps/wiring';

export const integrationLogManifest = {
  name: '@12-apps/integration-log',
  contract: 1,
  db: { partial: 'prisma/integration-log.prisma', migrations: 'prisma/migrations' },
} as const satisfies PackageManifest;
