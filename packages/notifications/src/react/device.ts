/**
 * `@12-apps/notifications/react` in a React Native app.
 *
 * The same names as the web entry but its Web Push functions, which need a
 * browser: neither they nor the client behind them is reachable from here.
 */

export { createDeviceNotifications as createWebNotifications } from './create-device-notifications';

export * from './exports';
