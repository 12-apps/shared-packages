import * as React from 'react';

import type {
  NavigateFunction,
  NavigationBinding,
  NavigationLocation,
} from './Link.base';

/**
 * The binding a host mounted, shared by the web and the native build: it is
 * plain React, so both compile this one file and a screen reads the same hooks
 * on either renderer.
 */
const NavigationContext = React.createContext<NavigationBinding | null>(null);

export interface NavigationProviderProps {
  /** The host router's hooks. A stable object: see `NavigationBinding`. */
  binding: NavigationBinding;
  children?: React.ReactNode;
}

/** Binds the screens below to the host's router. Mount it once, inside the router. */
export function NavigationProvider({ binding, children }: NavigationProviderProps): React.JSX.Element {
  return <NavigationContext.Provider value={binding}>{children}</NavigationContext.Provider>;
}

function useBinding(hook: string): NavigationBinding {
  const binding = React.useContext(NavigationContext);
  if (binding === null) {
    throw new Error(
      `@12-apps/ui navigation: ${hook} needs a <NavigationProvider binding={…}> above it; the host binds its router there.`,
    );
  }
  return binding;
}

/** The host's navigate function: `navigate('/x')`, `navigate('/x', { replace: true })`, `navigate(-1)`. */
export function useNavigate(): NavigateFunction {
  return useBinding('useNavigate').useNavigate();
}

/** Where the screen is: `{ pathname, search, hash }`. */
export function useLocation(): NavigationLocation {
  return useBinding('useLocation').useLocation();
}

/** The current route's named segments. */
export function useParams(): Readonly<Record<string, string | undefined>> {
  return useBinding('useParams').useParams();
}

/** The address `to` resolves to (the host's base path included), or `to` itself when the host binds no `useHref`. */
export function useHref(to: string): string {
  const binding = useBinding('useHref');
  const useHostHref = binding.useHref ?? identityHref;
  return useHostHref(to);
}

/**
 * The host's `openExternal`, called on the binding (it may read `this`), or
 * `undefined` when the host binds none. Internal to `Link`: not exported.
 */
export function useExternalOpener(): ((url: string) => void) | undefined {
  const binding = useBinding('Link external');
  return binding.openExternal === undefined ? undefined : (url) => binding.openExternal!(url);
}

function identityHref(to: string): string {
  return to;
}
