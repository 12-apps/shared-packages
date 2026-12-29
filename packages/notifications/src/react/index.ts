/**
 * `@12-apps/notifications/react` — the frontend half (12-15).
 *
 * One factory, `createWebNotifications({ apiBase })`, and everything it returns
 * is already bound to one shared store and one copy table. The individual
 * pieces are exported too, for a host composing its own chrome — but a host that
 * only wants the feature needs the factory and nothing else.
 */

export { createWebNotifications } from './create-web-notifications';

export * from './exports';

export {
  disableWebPush,
  enableWebPush,
  getExistingPushSubscription,
  pushSupported,
  type PushSetupResult,
} from './web-push-client';
