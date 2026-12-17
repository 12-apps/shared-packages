/**
 * `@12-apps/postal-code/manifest` — the SHARED wiring manifest.
 *
 * The package declares no capability yet: its routes (and the server
 * manifest that mounts them) arrive with the slice that adds the lookup
 * endpoint. Each declined capability carries its argument in
 * `.wiring-conformance.json`.
 *
 * `@12-apps/wiring` is a TYPE-ONLY dependency here.
 */
import type { PackageManifest } from '@12-apps/wiring';

export const postalCodeManifest = {
  name: '@12-apps/postal-code',
  contract: 1,
} as const satisfies PackageManifest;
