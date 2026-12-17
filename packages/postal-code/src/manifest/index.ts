/**
 * `@12-apps/postal-code/manifest` — the SHARED wiring manifest.
 *
 * The server runtime offers `http` (the lookup by postal code and the
 * search by street), mounted from `@12-apps/postal-code/manifest/server`.
 * The web runtime offers `surface` (`./manifest/web`: `createWebPostalCode`).
 * Each declined capability carries its argument in `.wiring-conformance.json`.
 *
 * `@12-apps/wiring` is a TYPE-ONLY dependency here.
 */
import type { PackageManifest } from '@12-apps/wiring';

export const postalCodeManifest = {
  name: '@12-apps/postal-code',
  contract: 1,
  server: ['http'],
  web: ['surface'],
} as const satisfies PackageManifest;
