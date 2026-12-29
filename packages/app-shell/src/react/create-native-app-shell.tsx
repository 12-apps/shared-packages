/**
 * The shell of a React Native app: the browser's tower (`./create-web-app-shell`)
 * without what only a page has.
 *
 * ```tsx
 * const shell = createNativeAppShell({
 *   brand: { name: 'Acme Storefront' },
 *   onCrash: reportCrash,
 *   messages,
 *   queryClient,
 *   apiBase: 'https://acme.example/api',
 *   consent: {
 *     termsHref: 'https://acme.example/terms',
 *     privacyHref: 'https://acme.example/privacy',
 *   },
 * });
 * ```
 *
 * No router: an app brings its own navigation, as `children`. No CSS baseline
 * and no stale-chunk clean-up either: there is no document.
 *
 * A host mounts `@12-apps/ui/utility/Storage`'s provider above this one when it
 * uses the sidebar's memory, which has to be readable at the first render.
 */
import { createEmailAuth, createSessionAuth } from '@12-apps/auth/react/session';
import { UiProvider } from '@12-apps/ui/provider';

import { joinApiPath } from '../core/paths';

import { absoluteAddress } from './absolute-address';
import type { NativeAppShell, NativeAppShellConfig, NativeShellProviderProps } from './config.native';
import { lazyRoute } from './lazy-route.native';
import { createShellRouteErrorBoundary } from './route-error-boundary.native';
import { buildShellProvider, shellParts } from './shell-parts';
import { createAppTheme } from './theme.native';

/** Every address of the config, each refused here when it is not absolute. */
function addressesOf(config: NativeAppShellConfig) {
  const apiBase = absoluteAddress('apiBase', config.apiBase);
  const authBasePath = absoluteAddress(
    'authBasePath',
    config.authBasePath ?? joinApiPath(apiBase, '/auth'),
  );
  return {
    apiBase,
    authBasePath,
    emailAuthBasePath: absoluteAddress(
      'emailAuthBasePath',
      config.emailAuthBasePath ?? joinApiPath(authBasePath, '/email'),
    ),
    consent: config.consent && {
      ...config.consent,
      termsHref: absoluteAddress('consent.termsHref', config.consent.termsHref),
      privacyHref: absoluteAddress('consent.privacyHref', config.consent.privacyHref),
    },
  };
}

/** Build the app's shell. One call, one config object, at module scope. */
export function createNativeAppShell(config: NativeAppShellConfig): NativeAppShell {
  const { apiBase, authBasePath, emailAuthBasePath, consent } = addressesOf(config);
  const { fetchImpl, openSignIn, forgetSignIn } = config;
  const theme = createAppTheme(config.theme?.mode ?? 'light', config.theme ?? {});
  const auth = createSessionAuth({ basePath: authBasePath, fetchImpl, openSignIn, forgetSignIn });
  // Built ONCE, at factory time: a boundary rebuilt per render is a new component
  // type each time, and React would remount everything below it.
  const RouteErrorBoundary = createShellRouteErrorBoundary({
    onCrash: config.onCrash,
    messages: config.messages,
    useLocale: config.useLocale,
  });
  const parts = shellParts(config, { apiBase, consent, fetchImpl });

  return {
    ...parts,
    Provider: buildShellProvider<NativeShellProviderProps>({
      queryClient: config.queryClient,
      SessionProvider: auth.SessionProvider,
      ConsentGate: parts.TermsConsentGate,
      RouteErrorBoundary,
      themed: (inner) => <UiProvider theme={theme}>{inner}</UiProvider>,
      routed: ({ children }) => children,
    }),
    theme,
    SessionProvider: auth.SessionProvider,
    useSession: auth.useSession,
    emailAuth: createEmailAuth({ basePath: emailAuthBasePath, fetchImpl }),
    lazyRoute,
    RouteErrorBoundary,
    brand: config.brand,
  };
}
