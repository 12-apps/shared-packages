/**
 * `@12-apps/postal-code/manifest` — the SHARED wiring manifest.
 *
 * The inventory names the one capability the package serves: `http` (the
 * lookup by postal code and the search by street), mounted from
 * `@12-apps/postal-code/manifest/server`. Each declined capability carries
 * its argument in `.wiring-conformance.json`.
 *
 * `@12-apps/wiring` is a TYPE-ONLY dependency here.
 */
import type { PackageManifest } from '@12-apps/wiring';

export const postalCodeManifest = {
  name: '@12-apps/postal-code',
  contract: 1,
  server: ['http'],
} as const satisfies PackageManifest;
