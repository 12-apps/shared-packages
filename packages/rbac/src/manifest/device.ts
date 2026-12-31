/**
 * `@12-apps/rbac/manifest/web` in a React Native app: the same capabilities and
 * the same areas, answered by the surface that needs no router.
 */
import type { AnyWebManifest } from '@12-apps/wiring';

import { createDeviceRbac } from '../react/create-device-rbac';

import { rbacAreas } from './areas';

export const rbacWebManifest = {
  name: '@12-apps/rbac',
  surface: { create: createDeviceRbac },
  areas: rbacAreas,
} as const satisfies AnyWebManifest;
