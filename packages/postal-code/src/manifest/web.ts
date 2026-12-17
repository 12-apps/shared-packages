/**
 * The web manifest: `surface` is `createWebPostalCode`. A plain object
 * checked by `satisfies`, so the package never loads `@12-apps/wiring` at
 * runtime.
 */

import type { AnyWebManifest } from '@12-apps/wiring';

import { createWebPostalCode } from '../react/create-web-postal-code';

export const postalCodeWebManifest = {
  name: '@12-apps/postal-code',
  surface: { create: createWebPostalCode },
} as const satisfies AnyWebManifest;
