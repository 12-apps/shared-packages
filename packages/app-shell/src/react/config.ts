/**
 * WHAT A BROWSER HOST STATES — the shell's config and the shell it gets back.
 *
 * Types only, and split out of `./create-web-app-shell` for a reason worth
 * writing down: these five declarations carry most of this surface's DOCTRINE
 * (why `consent` has no default, why `formatters` is required, why `messages`
 * takes a resolver and `useLocale` a hook), and that prose is what pushed the
 * factory over the complexity gate's 400-line limit. A type module erases
 * completely at build, so moving them costs the emitted bundle nothing and
 * changes no module's evaluation order — which the module that runs beside them
 * could not have said.
 *
 * `./create-web-app-shell` re-exports every name here, so the import path every
 * adopter already writes is unchanged.
 *
 * What a host states on every renderer is in `./shell-contract`; this module adds
 * the browser's own.
 */
import type { JSX } from 'react';

import type { Theme } from '@12-apps/ui/mui/styles';

import type { ConsentSignalHook } from './consent/terms-consent-dialog';
import type { lazyRoute } from './lazy-route';
import type { createShellRouteErrorBoundary } from './route-error-boundary';
import type { SharedAppShell, SharedShellConfig, SharedShellProviderProps } from './shell-contract';
import type { AppThemeOptions, ThemeMode } from './theme';

export type { ShellBrand } from './shell-contract';

/** The consent gate's wiring. Pass `false` instead and no gate is mounted. */
export interface ShellConsentConfig {
  termsHref?: string;
  privacyHref?: string;
  /** The realtime accelerator. See {@link ConsentSignalHook}. */
  useSignal?: ConsentSignalHook;
}

export interface WebAppShellConfig extends SharedShellConfig {
  /** Where `createApiAppShell` is mounted. Defaults to `/api`. */
  apiBase?: string;
  /**
   * Colour scheme and the tenant's white-label seed. Also takes
   * `AppThemeOptions.density` (`./theme`'s own docblock) — see the package
   * README for the host-merge semantics that changes when it is set.
   */
  theme?: AppThemeOptions & { mode?: ThemeMode };
  /** Where the auth endpoints live. Passed straight to `createWebAuth`. */
  authBasePath?: string;
  /**
   * Where the host mounted the e-mail + password endpoints. Defaults to
   * `{authBasePath}/email`, which is where `createEmailAuth` looks.
   *
   * Only the PATH is configurable, never whether the surface exists: the shell
   * always exposes {@link WebAppShell.emailAuth}, and a deployment that has the
   * method switched off says so through `emailAuth.getSettings()` rather than
   * by the client not being there. A screen that had to branch on the client's
   * existence could not render "e-mail sign-in is unavailable" at all.
   */
  emailAuthBasePath?: string;
  /**
   * The consent gate's wiring, or `false` to declare that this app has no terms flow.
   *
   * REQUIRED, and required in order to be SYMMETRIC with the server half, where
   * `isCurrent` has no default for the same reason (`server/config.ts`). The mounted
   * gate is what TELLS a user their acceptance went stale; a host that mounts
   * `createApiAppShell` and forgets this key gets the original dead end back — its
   * guards refuse and nothing on screen ever asks — and nothing fails loudly enough to
   * find it. `false` is one word and it is a statement; silence was a guess.
   */
  consent: ShellConsentConfig | false;
}

/** Props for the shell's provider tower. */
export interface ShellProviderProps extends SharedShellProviderProps {
  /** Mount a `BrowserRouter` around `children`. Omit if the host brings its own. */
  router?: { basename?: string };
}

export interface WebAppShell extends SharedAppShell {
  /** The whole provider tower, in one component — boundary included. */
  Provider: (props: ShellProviderProps) => JSX.Element;
  /** The MUI theme the Provider installs, for a host that needs it directly. */
  theme: Theme;
  /** `React.lazy` with the stale-chunk recovery. Use it for every routed page. */
  lazyRoute: typeof lazyRoute;
  /**
   * The boundary configured with this shell's fallback and reporter.
   *
   * `Provider` already mounts this one around everything, so a host needs it only for
   * FINER placement — below its own chrome, so a crashed page keeps the sidebar. That
   * is additive: React hands the error to the nearest boundary, so the inner one
   * catches, the outer never sees it, and `onCrash` fires once.
   */
  RouteErrorBoundary: ReturnType<typeof createShellRouteErrorBoundary>;
}
