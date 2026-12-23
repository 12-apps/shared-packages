/**
 * `navigate()` with a target object, against react-router itself.
 *
 * Each target is moved to twice from the same nested route: through the port,
 * and through react-router's own `useNavigate`. Both must land on the same
 * address, with the same kind of history entry.
 *
 * It is done in a plain `MemoryRouter` and in a data router, whose `navigate`
 * reads a string and an object differently on an index route.
 */
import { act, render, renderHook } from '@testing-library/react';
import * as React from 'react';
import {
  createMemoryRouter,
  MemoryRouter,
  Outlet,
  Route,
  RouterProvider,
  Routes,
  useLocation,
  useNavigate,
  useNavigationType,
  useParams,
  useSearchParams,
  type Location,
} from 'react-router-dom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { NavigateFunction, NavigateOptions, NavigateTarget, NavigationBinding, PortNavigateFunction } from './Link.base';
import {
  NavigationProvider,
  useNavigate as usePortNavigate,
  useParams as usePortParams,
  useSearchParams as usePortSearchParams,
} from './navigation-context';

const ROUTER: NavigationBinding = { useNavigate, useLocation, useParams };

/** The screen sits in `route`, below `/loja/:slug`, or in that layout itself: a relative path and the current path differ there. */
function nested(route: string, landing: Landing = {} as Landing) {
  return ({ children }: { children?: React.ReactNode }) => (
    <MemoryRouter initialEntries={['/loja/a/mesa/8?velho=1#fim']}>
      <NavigationProvider binding={ROUTER}>
        <Reader into={landing} />
        <Routes>
          <Route path="/loja/:slug/*" element={route === 'layout' ? children : <Outlet />}>
            <Route path={route === 'layout' ? '*' : route} element={children} />
          </Route>
        </Routes>
      </NavigationProvider>
    </MemoryRouter>
  );
}

interface Landing {
  location: Location;
  type: string;
}

/** Reads the router beside the routes, so it still reads after a move that leaves the route the screen was in. */
function Reader({ into }: { into: Landing }) {
  into.location = useLocation();
  into.type = useNavigationType();
  return null;
}

function land(useMoveHook: () => NavigateFunction, route: string, target: NavigateTarget, options?: NavigateOptions) {
  const landing = {} as Landing;
  const { result } = renderHook(() => useMoveHook() as PortNavigateFunction, { wrapper: nested(route, landing) });
  act(() => result.current(target, options));
  const { pathname, search, hash, state } = landing.location;
  return { pathname, search, hash, state, type: landing.type };
}

const TARGETS: readonly NavigateTarget[] = [
  { hash: '' },
  { search: '' },
  { search: 'a=1' },
  { search: '?a=1' },
  { search: '?' },
  { hash: 'topo' },
  { hash: '#topo' },
  { search: 'a=1', hash: 'topo' },
  {},
  { pathname: '/loja/b' },
  { pathname: '/loja/b', search: 'a=1', hash: 'topo' },
  { pathname: 'itens' },
  { pathname: 'itens', search: 'a=1' },
  { pathname: '..' },
  { pathname: '.', search: 'a=1' },
  { pathname: '' },
  { pathname: '', search: 'a=1' },
  { pathname: '', search: '?' },
  { pathname: '', hash: '#' },
  { pathname: '', search: '', hash: '' },
  { pathname: '', hash: 'topo' },
  { pathname: '.' },
  { pathname: '../x' },
  { pathname: '../x', search: 'a=1' },
];

const ROUTES = ['mesa/:mesa', '*', 'layout'];
const MOVES: readonly (NavigateOptions | undefined)[] = [undefined, { replace: true, state: { de: 'x' } }];
const CASES = ROUTES.flatMap((route) => TARGETS.flatMap((target) => MOVES.map((options) => ({ route, target, options }))));

describe('navigate() with a target lands where react-router lands', () => {
  it.each(CASES)('from route $route, to $target with $options', ({ route, target, options }) => {
    const expected = land(useNavigate, route, target, options);
    expect(land(usePortNavigate, route, target, options)).toEqual(expected);
    expect(expected.type).toBe(options?.replace ? 'REPLACE' : 'PUSH');
  });

  it('keeps the current path and clears the query and the hash, from a nested route', () => {
    for (const target of [{ hash: '' }, { search: '' }]) {
      expect(land(usePortNavigate, 'layout', target)).toMatchObject({
        pathname: '/loja/a/mesa/8',
        search: '',
        hash: '',
      });
    }
  });
});

type Place = 'index' | 'leaf' | 'layout over the index' | 'layout over the leaf';

const PLACES: readonly Place[] = ['index', 'leaf', 'layout over the index', 'layout over the leaf'];
const BASENAMES = ['/', '/app'];

/** Runs `move` with what `useValue` gives a screen in `place`, in a data router of its own, and reads where the router ends. */
async function landInDataRouter<T>(useValue: () => T, place: Place, basename: string, move: (value: T) => void) {
  const held: { value?: T } = {};
  const Screen = () => {
    held.value = useValue();
    return <Outlet />;
  };
  const screenIn = (own: boolean) => (own ? <Screen /> : <Outlet />);
  const path = `${basename === '/' ? '' : basename}/loja/a${place.endsWith('leaf') ? '/mesa/8' : ''}`;
  const router = createMemoryRouter(
    [
      {
        path: '/loja/:slug',
        element: screenIn(place.startsWith('layout')),
        children: [
          { index: true, element: screenIn(place === 'index') },
          { path: 'mesa/:mesa', element: screenIn(place === 'leaf') },
        ],
      },
      { path: '*', element: null },
    ],
    { basename, initialEntries: [`${path}?velho=1#fim`] },
  );
  const { unmount } = render(
    <NavigationProvider binding={ROUTER}>
      <RouterProvider router={router} />
    </NavigationProvider>,
  );
  const start = router.state.location;
  await act(async () => move(held.value as T));
  // Every move here makes a history entry, so it has a key of its own even on
  // the same address: a router that never moved must not pass by comparison.
  expect(router.state.location.key, 'the router moved').not.toBe(start.key);
  const { pathname, search, hash, state } = router.state.location;
  unmount();
  return { pathname, search, hash, state, type: router.state.historyAction };
}

const DATA_CASES = PLACES.flatMap((place) => BASENAMES.flatMap((basename) => MOVES.map((options) => ({ place, basename, options }))));

/**
 * The data router gives `new Request()` a signal made by the page's
 * `AbortController`. In these tests that one is jsdom's, and Node 24's `Request`
 * refuses any signal but Node's own, so no move would happen. A browser has one
 * `AbortSignal` for both. This keeps the router's signal on the request without
 * passing it to Node's check.
 */
class RequestWithPageSignal extends Request {
  constructor(input: RequestInfo | URL, { signal, ...init }: RequestInit = {}) {
    super(input, init);
    if (signal) Object.defineProperty(this, 'signal', { value: signal });
  }
}

describe('in a data router, navigate() lands where react-router lands', () => {
  beforeAll(() => {
    vi.stubGlobal('Request', RequestWithPageSignal);
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const cases = DATA_CASES.flatMap((each) => TARGETS.map((target) => ({ ...each, target })));

  it.each(cases)('from $place under $basename, to $target with $options', async ({ place, basename, target, options }) => {
    const move = (navigate: NavigateFunction) => (navigate as PortNavigateFunction)(target, options);
    const expected = await landInDataRouter<NavigateFunction>(useNavigate, place, basename, move);
    expect(await landInDataRouter<NavigateFunction>(usePortNavigate, place, basename, move)).toEqual(expected);
    expect(expected.type).toBe(options?.replace ? 'REPLACE' : 'PUSH');
  });

  it.each([{ pathname: '' }, { pathname: '.' }])('adds no ?index to %j on an index route', async (target) => {
    const landed = await landInDataRouter<PortNavigateFunction>(usePortNavigate, 'index', '/', (navigate) => navigate(target));
    expect(landed).toMatchObject({ pathname: '/loja/a', search: '', hash: '' });
  });

  it.each(DATA_CASES)('leaves the strings "." and "" to the router, from $place under $basename with $options', async ({ place, basename, options }) => {
    for (const path of ['.', '']) {
      const move = (navigate: NavigateFunction) => navigate(path, options);
      const expected = await landInDataRouter<NavigateFunction>(useNavigate, place, basename, move);
      expect(await landInDataRouter<NavigateFunction>(usePortNavigate, place, basename, move)).toEqual(expected);
    }
  });

  it.each(DATA_CASES)("sets the query as react-router's setter does, from $place under $basename with $options", async ({ place, basename, options }) => {
    for (const query of ['a=1', '']) {
      const expected = await landInDataRouter(useSearchParams, place, basename, ([, set]) => set(query, options));
      const landed = await landInDataRouter(usePortSearchParams, place, basename, ([, set]) => set(query, options));
      expect(landed).toEqual(expected);
      expect(landed.search).toBe(query && `?${query}`);
    }
  });
});

describe('what the host is called with', () => {
  const bindingOf = (navigate: NavigateFunction): NavigationBinding => ({ ...ROUTER, useNavigate: () => navigate });

  function hostSpy(answer?: string) {
    const spy = vi.fn(() => answer);
    const wrapper = ({ children }: { children?: React.ReactNode }) => (
      <NavigationProvider binding={bindingOf(spy)}>{children}</NavigationProvider>
    );
    return { spy, ...renderHook(() => usePortNavigate(), { wrapper }) };
  }

  it('gives the host a string, never an object nor an empty string, with the options as given', () => {
    const { spy, result } = hostSpy();
    const options = { replace: true, preventScrollReset: true };
    result.current({ search: 'a=1' }, options);
    expect(spy).toHaveBeenLastCalledWith('?a=1', options);
    result.current({ hash: '' });
    expect(spy.mock.lastCall).toEqual(['?']);
  });

  it('passes a path and a delta through as given, and the result back', () => {
    const { spy, result } = hostSpy('moved');
    result.current('/loja/a');
    expect(spy.mock.lastCall).toEqual(['/loja/a']);
    result.current('');
    expect(spy.mock.lastCall).toEqual(['']);
    expect(result.current(-1)).toBe('moved');
    expect(spy.mock.lastCall).toEqual([-1]);
  });

  it("stays the same function while the host's does, and changes when the host's does", () => {
    const before = vi.fn();
    const after = vi.fn();
    const seen: PortNavigateFunction[] = [];
    const Screen = () => {
      seen.push(usePortNavigate());
      return null;
    };
    const app = (navigate: NavigateFunction) => (
      <NavigationProvider binding={bindingOf(navigate)}>
        <Screen />
      </NavigationProvider>
    );
    const { rerender } = render(app(before));
    rerender(app(before));
    rerender(app(after));
    expect(seen).toHaveLength(3);
    const [first, same, changed] = seen;
    expect(same).toBe(first);
    expect(changed).not.toBe(first);
    changed?.({ search: 'a=1' });
    expect(after).toHaveBeenCalledWith('?a=1');
    expect(before).not.toHaveBeenCalled();
  });
});

describe('useParams with its params named', () => {
  it("reads the route's segments", () => {
    const { result } = renderHook(() => usePortParams<{ slug: string; mesa: string }>(), { wrapper: nested('mesa/:mesa') });
    expect(result.current).toMatchObject({ slug: 'a', mesa: '8' });
  });
});
