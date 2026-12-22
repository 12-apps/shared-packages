/**
 * `navigate()` with a target object, against react-router itself.
 *
 * Each target is moved to twice from the same nested route: through the port,
 * and through react-router's own `useNavigate`. Both must land on the same
 * address, with the same kind of history entry.
 */
import { act, render, renderHook } from '@testing-library/react';
import * as React from 'react';
import { MemoryRouter, Outlet, Route, Routes, useLocation, useNavigate, useNavigationType, useParams, type Location } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { NavigateFunction, NavigateOptions, NavigateTarget, NavigationBinding, PortNavigateFunction } from './Link.base';
import { NavigationProvider, useNavigate as usePortNavigate, useParams as usePortParams } from './navigation-context';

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
