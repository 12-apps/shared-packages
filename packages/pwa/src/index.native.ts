/**
 * `@12-apps/pwa` on a device: every name the web root exports, each answered
 * for an app that is already installed.
 */
export {
  isHandheld,
  isIosInstallable,
  isStandalone,
  useInstallPrompt,
  type BeforeInstallPromptEvent,
  type EarlyInstallStash,
  type InstallOffer,
  type InstallPromptState,
  type UseInstallPromptOptions,
} from "./install-prompt.native";
export { type PullToRefreshMessages, type PwaMessages } from "./messages";
export { PT_BR_PULL_TO_REFRESH_MESSAGES, PT_BR_PWA_MESSAGES } from "./pt-BR";
export { EN_US_PULL_TO_REFRESH_MESSAGES, EN_US_PWA_MESSAGES } from "./en-US";
export { PULL_TO_REFRESH_MESSAGES, PWA_MESSAGES } from "./locales";
export {
  postToServiceWorker,
  registerServiceWorker,
  type RegisterServiceWorkerOptions,
} from "./register.native";
export {
  isInstalledHandheld,
  needsPullToRefresh,
  reloadApp,
  type ReloadAppOptions,
} from "./reload.native";
export {
  createPullTracker,
  DEFAULT_PULL_GEOMETRY,
  documentAtTop,
  pullBlockedBy,
  PULL_REFRESH_OPT_OUT_ATTR,
  resistPull,
  type PullGeometry,
  type PullPhase,
  type PullPoint,
  type PullTracker,
  type PullUpdate,
} from "./pull-gesture.native";
