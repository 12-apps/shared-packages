/**
 * `@12-apps/app-shell/react` on React Native — the shell of an app.
 *
 * One factory: {@link createNativeAppShell}, the browser's `createWebAppShell`
 * without the page. Every other name is the web entry's own, with the same
 * signature, so a screen written against one runs on the other.
 *
 * Not here, because each is about a page or a browser: `createWebAppShell` and
 * `useDeviceDetection`.
 */
export { createNativeAppShell } from './create-native-app-shell';
export type { ShellBrand } from './shell-contract';
export type {
  NativeAppShell,
  NativeAppShellConfig,
  NativeShellConsentConfig,
  NativeShellProviderProps,
} from './config.native';

export {
  TermsConsentDialog,
  type ConsentSignalHook,
  type TermsConsentDialogProps,
} from './consent/terms-consent-dialog';
export {
  useTermsConsent,
  type TermsConsent,
  type UseTermsConsentOptions,
} from './consent/use-terms-consent';

export { lazyRoute } from './lazy-route.native';

export {
  createShellRouteErrorBoundary,
  type RouteCrashReporter,
  type ShellRouteErrorBoundaryConfig,
} from './route-error-boundary.native';

export {
  createAppTheme,
  DEFAULT_SURFACES,
  DEFAULT_THEME_TOKENS,
  type ModeTokens,
  type PaletteOverride,
  type SharedThemeOptions,
  type ThemeMode,
} from './theme.native';

export {
  messagesOf,
  noLocale,
  type AppShellLocaleHook,
  type AppShellMessages,
} from './messages';

/**
 * The copy mirror, re-exported so a host satisfies
 * {@link NativeAppShellConfig.messages} without importing the framework-free root
 * for a type. Same declaration either way — see `core/copy.ts`.
 */
export type { AppShellCopyResolver, AppShellCopySource } from '../core/copy';

export {
  sidebarPanelBg,
  sidebarStorageKey,
  useCollapsedSections,
  useSidebarRail,
} from './sidebar-state.native';

/** Its `ListSearchProvider` is `./server-data-views`' own, as that entry says. */
export { useServerDataViews } from './server-data-views.native';
