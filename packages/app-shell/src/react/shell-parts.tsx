/**
 * The pieces of a shell that are the same on every renderer: the strings hook,
 * the consent gate, the bound API client and the order of the provider tower.
 *
 * `./create-web-app-shell` and `./create-native-app-shell` each add what only
 * they have (a theme, a router, how a sign-in starts) and share this, so the two
 * cannot come to disagree about what wraps what.
 */
import type { SessionContextValue } from '@12-apps/auth/react/session';
import { QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, type JSX, type ReactNode } from 'react';

import { apiFetchWith, type ApiFetchOptions } from '../core/api';
import { joinApiPath } from '../core/paths';

import { TermsConsentDialog, type ConsentSignalHook } from './consent/terms-consent-dialog';
import { messagesOf, noLocale, type AppShellMessages } from './messages';
import type { buildShellRouteErrorBoundary } from './route-error-boundary-core';
import type { SharedAppShell, SharedShellConfig, SharedShellProviderProps } from './shell-contract';

/**
 * The net's `resetKey`.
 *
 * Constant, and that is the honest value for this position: the router is BELOW this
 * boundary, so once it has caught there is no navigation left to reset on — the
 * fallback's `reload` is the only retry that can help, which is exactly what the
 * boundary is configured with. A host that wants recovery-by-navigation mounts its own
 * inside its chrome with its route's key, and that inner one catches first.
 */
const SHELL_RESET_KEY = 'app-shell';

/**
 * Who the consent gate is asking about: a key per user, `null` for nobody,
 * `undefined` until the session has answered.
 *
 * An account with no id is known by its e-mail, and one with neither still
 * differs from nobody.
 */
function readerOf({ status, session }: SessionContextValue): string | null | undefined {
  if (status === 'loading') return undefined;
  if (status === 'unauthenticated') return null;
  return session?.user?.id ?? session?.user?.email ?? 'signed-in';
}

/** What one renderer's factory settled before it asks for the shared pieces. */
interface ShellWiring {
  /** Where the surface is mounted, resolved. */
  apiBase: string;
  /** The consent gate's wiring; `false` is a host with no terms flow. */
  consent: { termsHref?: string; privacyHref?: string; useSignal?: ConsentSignalHook } | false;
  /** The `fetch` the calls go through. Absent, the global one, read per call. */
  fetchImpl?: typeof fetch;
  /** This shell's session: the consent gate follows who is signed in. */
  auth: Pick<SharedAppShell, 'SessionProvider' | 'useSession'>;
}

/** The strings hook, the session, the consent gate and the API client of one shell. */
export function shellParts(
  config: SharedShellConfig,
  { apiBase, consent, fetchImpl, auth }: ShellWiring,
): Pick<SharedAppShell, 'useMessages' | 'SessionProvider' | 'TermsConsentGate' | 'api'> {
  /**
   * The reader, handed down by the session provider rather than read by the gate:
   * `useSession` throws outside the provider, and a host may compose the gate alone.
   * There it stays `undefined`, and the gate asks on mount only.
   */
  const Reader = createContext<string | null | undefined>(undefined);

  function ReaderProvider({ children }: { children: ReactNode }): JSX.Element {
    return <Reader.Provider value={readerOf(auth.useSession())}>{children}</Reader.Provider>;
  }

  function SessionProvider({ children }: { children: ReactNode }): JSX.Element {
    return (
      <auth.SessionProvider>
        <ReaderProvider>{children}</ReaderProvider>
      </auth.SessionProvider>
    );
  }

  /**
   * The shell's strings, resolved in the CALLER's render.
   *
   * Declared inside the factory so it closes over this shell's config, and
   * named `use*` because it is one — a host calls it from a component, the
   * locale hook runs there, and the component re-renders when the reader
   * changes language.
   */
  function useMessages(): AppShellMessages {
    // Hooks may not be called conditionally; the no-op stands in for a host
    // that wired no locale seam.
    return messagesOf(config.messages, (config.useLocale ?? noLocale)());
  }

  function ConsentGate(): JSX.Element | null {
    const identity = useContext(Reader);
    // `consent: false` is the host DECLARING it has no terms flow. Mounting a gate
    // that polls an endpoint nobody implemented would be the noisier failure.
    if (!consent) return null;
    return (
      <TermsConsentDialog
        {...consent}
        apiBase={apiBase}
        messages={config.messages}
        useLocale={config.useLocale}
        fetchImpl={fetchImpl}
        identity={identity}
      />
    );
  }

  return {
    useMessages,
    SessionProvider,
    TermsConsentGate: ConsentGate,
    api: {
      base: apiBase,
      // Bound to `base`, because `{ base, fetch }` can only mean that. Unbound, a
      // `fetch('/consent/status')` beside a `base` of `/api` would quietly hit the
      // wrong origin path, and the package already owns the join.
      fetch: async <T = unknown,>(path: string, options?: ApiFetchOptions): Promise<T> =>
        apiFetchWith<T>(fetchImpl ?? fetch, joinApiPath(apiBase, path), options),
    },
  };
}

/** What a tower is built from. */
interface TowerParts<Props extends SharedShellProviderProps> {
  queryClient: SharedShellConfig['queryClient'];
  SessionProvider: SharedAppShell['SessionProvider'];
  ConsentGate: SharedAppShell['TermsConsentGate'];
  RouteErrorBoundary: ReturnType<typeof buildShellRouteErrorBoundary>;
  /** This renderer's theme around `inner`. */
  themed: (inner: JSX.Element) => JSX.Element;
  /** The routed application out of the Provider's props. */
  routed: (props: Props) => ReactNode;
}

/**
 * The tower, innermost first: the consent gate and the routed pages, the host's
 * `wrap`, the session, the crash screen, the theme, the query client.
 */
export function buildShellProvider<Props extends SharedShellProviderProps>(
  parts: TowerParts<Props>,
): (props: Props) => JSX.Element {
  const { queryClient, SessionProvider, ConsentGate, RouteErrorBoundary, themed, routed } = parts;

  function ShellProvider(props: Props): JSX.Element {
    const below = (
      <>
        {/*
          Above the router, deliberately. A bumped terms version blocks every
          guarded action rather than one route, and the failure it replaces only
          became visible at the payment step — the last place anyone wants to
          discover it.
        */}
        <ConsentGate />
        {routed(props)}
      </>
    );
    const inner = props.wrap ? props.wrap(below) : below;
    const tower = themed(
      /*
        Below the theme so the crashed-page fallback is still this host's design
        system, and above everything else so nothing under the shell can blank the
        screen: the session provider, the host's own `wrap`, the consent gate and
        the routed pages are all inside it. This is the LAST resort, not the good
        boundary — a host mounts a second one below its chrome and that one catches
        first, keeping the chrome alive.
      */
      <RouteErrorBoundary resetKey={SHELL_RESET_KEY}>
        <SessionProvider>{inner}</SessionProvider>
      </RouteErrorBoundary>,
    );
    // Only when the host gave us one: the shell never invents a cache.
    return queryClient ? (
      <QueryClientProvider client={queryClient}>{tower}</QueryClientProvider>
    ) : (
      tower
    );
  }
  ShellProvider.displayName = 'AppShellProvider';
  return ShellProvider;
}
