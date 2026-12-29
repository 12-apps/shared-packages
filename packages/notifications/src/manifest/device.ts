/**
 * `@12-apps/notifications/manifest/web` in a React Native app: the same
 * manifests, whose surface is built with no browser push in reach.
 */
import type { AnyWebManifest } from '@12-apps/wiring';

import { createDeviceNotifications } from '../react/create-device-notifications';

export const notificationsWebManifest = {
  name: '@12-apps/notifications',
  surface: { create: createDeviceNotifications },
} as const satisfies AnyWebManifest;

export { notificationEmailPreviewsWebManifest } from './previews-web';
