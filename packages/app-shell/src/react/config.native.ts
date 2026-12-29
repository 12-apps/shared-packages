/**
 * What a host states and gets back on React Native: `./shell-contract`, plus
 * what only an app has to say.
 *
 * Every address is ABSOLUTE and stated. In the browser `/api` and `/terms` are
 * completed by the page's own address; an app has none, so the web's defaults
 * would name a server that does not exist.
 */
import type { JSX } from 'react';

import type { SessionAuthConfig } from '@12-apps/auth/react/session';
import type { UiTheme } from '@12-apps/ui/tokens';

import type { ConsentSignalHook } from './consent/terms-consent-dialog';
import type { lazyRoute } from './lazy-route.native';
import type { createShellRouteErrorBoundary } from './route-error-boundary.native';
import type { SharedAppShell, SharedShellConfig, SharedShellProviderProps } from './shell-contract';
import type { SharedThemeOptions, ThemeMode } from './theme-tokens';

/** The consent gate's wiring in an app. */
export interface NativeShellConsentConfig {
  /** The terms' public page, absolute (`https://…`). It opens outside the app. */
  termsHref: string;
  /** The privacy policy's public page, absolute (`https://…`). */
  privacyHref: string;
  /** The realtime accelerator. See {@link ConsentSignalHook}. */
  useSignal?: ConsentSignalHook;
}

export interface NativeAppShellConfig
  extends SharedShellConfig,
    Pick<SessionAuthConfig, 'openSignIn' | 'forgetSignIn'> {
  /** Where `createApiAppShell` is mounted, absolute (`https://example.com/api`). */
  apiBase: string;
  /** Colour scheme and the tenant's white-label seed. */
  theme?: SharedThemeOptions & { mode?: ThemeMode };
  /** Where the auth endpoints live, absolute. Defaults to `{apiBase}/auth`. */
  authBasePath?: string;
  /**
   * Where the host mounted the e-mail + password endpoints, absolute. Defaults
   * to `{authBasePath}/email`.
   */
  emailAuthBasePath?: string;
  /**
   * The consent gate's wiring, or `false` to declare that this app has no terms
   * flow. REQUIRED, as on the web: a forgotten key must not mean "never ask".
   */
  consent: NativeShellConsentConfig | false;
  /**
   * The `fetch` every call of the shell goes through: the session, the e-mail
   * flow, the consent gate and `api.fetch`. It is where a host adds the header
   * its sign-in keeps. Defaults to the global one, read per call.
   */
  fetchImpl?: typeof fetch;
}

/** Props for the shell's provider tower. The host's navigation goes in `children`. */
export type NativeShellProviderProps = SharedShellProviderProps;

export interface NativeAppShell extends SharedAppShell {
  /** The whole provider tower, in one component — boundary included. */
  Provider: (props: NativeShellProviderProps) => JSX.Element;
  /** The theme the Provider installs, for a host that needs it directly. */
  theme: UiTheme;
  /** `React.lazy`, under the name the web build has. */
  lazyRoute: typeof lazyRoute;
  /** The boundary configured with this shell's fallback and reporter, for finer placement. */
  RouteErrorBoundary: ReturnType<typeof createShellRouteErrorBoundary>;
}
