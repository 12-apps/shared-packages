import * as React from 'react';

import { defaultNavigationBinding } from './default-binding';
import type {
  NavigateFunction,
  NavigateOptions,
  NavigateTarget,
  NavigationBinding,
  NavigationLocation,
  NavigationType,
  PortNavigateFunction,
} from './Link.base';
import { targetToPath } from './navigate-target';
import { formatSearch, searchPairs, toSearchParams, type SearchParamsInit } from './search-params';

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
  const mounted = React.useContext(NavigationContext);
  const binding = mounted ?? defaultNavigationBinding();
  if (binding === null) {
    throw new Error(
      `@12-apps/ui navigation: ${hook} needs a <NavigationProvider binding={…}> above it; the host binds its router there.`,
    );
  }
  return binding;
}

/**
 * The host's navigate function: `navigate('/x')`, `navigate('/x', { replace: true })`,
 * `navigate(-1)`, and `navigate({ search: 'a=1' })`, which stays on the current
 * path. It stays the same function while the host's does.
 *
 * Two signatures: a call gives the first; `ReturnType<typeof useNavigate>`
 * reads the last, so a mock typed by it is still a plain `NavigateFunction`.
 */
export function useNavigate(): PortNavigateFunction;
export function useNavigate(): NavigateFunction;
export function useNavigate(): PortNavigateFunction {
  const navigate = useBinding('useNavigate').useNavigate();
  return React.useMemo(() => acceptTargets(navigate), [navigate]);
}

/** `navigate`, with a target turned into its path string; every other argument, and the result, pass unchanged. */
function acceptTargets(navigate: NavigateFunction): PortNavigateFunction {
  const host = navigate as (to: string | number, ...rest: unknown[]) => void;
  return (to: string | number | NavigateTarget, ...rest: unknown[]) =>
    host(typeof to === 'object' ? targetToPath(to) : to, ...rest);
}

/** The key `useLocation()` reads when the binding's location carries none: react-router's key for a session's first entry. */
const DEFAULT_LOCATION_KEY = 'default';

/**
 * Where the screen is: `{ pathname, search, hash, key, state }`. `key` is the
 * bound location's, or `"default"` when the binding gives none; `state` is the
 * bound location's, `undefined` when the binding gives none. The result stays
 * the same object while the host's location does not change.
 */
export function useLocation(): NavigationLocation & { readonly key: string } {
  const location = useBinding('useLocation').useLocation();
  return React.useMemo(() => ({ ...location, key: location.key ?? DEFAULT_LOCATION_KEY }), [location]);
}

/**
 * How the screen got to the current entry: `'PUSH'`, `'REPLACE'` or `'POP'`
 * (Back, Forward, or the first entry). The binding's `useNavigationType`, or
 * `'POP'` when the host binds none.
 */
export function useNavigationType(): NavigationType {
  const binding = useBinding('useNavigationType');
  const useHostNavigationType = binding.useNavigationType ?? firstEntryNavigationType;
  return useHostNavigationType();
}

function firstEntryNavigationType(): NavigationType {
  return 'POP';
}

/** Route params by name; one the route lacks is `undefined`. */
type RouteParams = Readonly<Record<string, string | undefined>>;

/**
 * The current route's named segments. Name them to have them typed:
 * `useParams<{ tenantSlug: string }>()`. Each still reads `string | undefined`,
 * as the route may lack it.
 */
export function useParams<Params extends RouteParams = RouteParams>(): Readonly<Partial<Params>> {
  return useBinding('useParams').useParams() as Readonly<Partial<Params>>;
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
  return openerOf(useBinding('Link external'));
}

/** The same for a piece that also works where no host binds a router. Internal, too. */
export function useBoundOpener(): ((url: string) => void) | undefined {
  return openerOf(React.useContext(NavigationContext) ?? defaultNavigationBinding());
}

function openerOf(binding: NavigationBinding | null): ((url: string) => void) | undefined {
  return binding?.openExternal === undefined ? undefined : (url) => binding.openExternal!(url);
}

function identityHref(to: string): string {
  return to;
}

/** Sets the query: from an init, or from a function of the current params. */
export type SetSearchParams = (
  next: SearchParamsInit | ((current: URLSearchParams) => SearchParamsInit),
  options?: NavigateOptions,
) => void;

/**
 * The query string's params, and a setter that moves to the same path with a
 * new query (the options go to the bound `navigate`). Built from the
 * bound `useLocation` and `useNavigate`, so a host binds nothing more. As with
 * react-router, setting the query drops the hash.
 */
export function useSearchParams(): [URLSearchParams, SetSearchParams] {
  const binding = useBinding('useSearchParams');
  const { pathname, search } = binding.useLocation();
  const navigate = binding.useNavigate();
  const params = React.useMemo(() => toSearchParams(search), [search]);
  const setParams = React.useCallback<SetSearchParams>(
    (next, options) => {
      const init = typeof next === 'function' ? next(toSearchParams(search)) : next;
      navigate(`${pathname}${formatSearch(searchPairs(init))}`, options);
    },
    [navigate, pathname, search],
  );
  return [params, setParams];
}
