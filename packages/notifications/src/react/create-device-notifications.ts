import { bindBell } from './bell-button';
import type { NotificationsWebConfig, WebNotifications } from './create-web-notifications';
import { lazyPreferencesPage } from './page-lazy';
import { composeSurface, surfaceParts } from './surface';

/**
 * The factory of a React Native app: the same surface, with no browser push in
 * reach. The page offers the push the host hands in (`webPush.devicePermission`),
 * or none.
 */
export function createDeviceNotifications(config: NotificationsWebConfig): WebNotifications {
  const parts = surfaceParts(config);
  return composeSurface(config, parts, bindBell(parts), lazyPreferencesPage(parts, null));
}
