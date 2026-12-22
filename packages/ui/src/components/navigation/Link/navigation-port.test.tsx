/**
 * The location's `key` and `useNavigationType`, read through the port.
 *
 * Bound to react-router (its own hooks passed unchanged, inside a
 * `MemoryRouter`), the screen reads the router's key and navigation type; a
 * binding with neither member reads `"default"` and `'POP'`, which is what
 * react-router gives the first entry of a session.
 */
import { act, renderHook } from '@testing-library/react';
import * as React from 'react';
import { MemoryRouter, useHref, useLocation as useRouterLocation, useNavigate, useNavigationType as useRouterNavigationType, useParams } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { NavigationBinding, NavigationLocation } from './Link.base';
import { NavigationProvider, useLocation, useNavigate as usePortNavigate, useNavigationType } from './navigation-context';

const ROUTER: NavigationBinding = {
  useNavigate,
  useLocation: useRouterLocation,
  useParams,
  useHref,
  useNavigationType: useRouterNavigationType,
};

function routerWrapper({ children }: { children?: React.ReactNode }) {
  return (
    <MemoryRouter initialEntries={['/loja/a']}>
      <NavigationProvider binding={ROUTER}>{children}</NavigationProvider>
    </MemoryRouter>
  );
}

/** A binding with the four original members only, as every host had before `key` and the navigation type. */
function bareWrapper(location: NavigationLocation) {
  const binding: NavigationBinding = {
    useNavigate: () => () => undefined,
    useLocation: () => location,
    useParams: () => ({}),
  };
  return ({ children }: { children?: React.ReactNode }) => <NavigationProvider binding={binding}>{children}</NavigationProvider>;
}

function useRead() {
  return { location: useLocation(), type: useNavigationType(), navigate: usePortNavigate() };
}

describe('the port bound to react-router', () => {
  it('reads the first entry as key "default" and a POP', () => {
    const { result } = renderHook(useRead, { wrapper: routerWrapper });
    expect(result.current.location).toMatchObject({ pathname: '/loja/a', key: 'default' });
    expect(result.current.type).toBe('POP');
  });

  it('reads a push as PUSH with a new key, and a replace as REPLACE with another', () => {
    const { result } = renderHook(useRead, { wrapper: routerWrapper });
    act(() => result.current.navigate('/loja/a/mesa/8'));
    const pushedKey = result.current.location.key;
    expect(result.current.type).toBe('PUSH');
    expect(result.current.location.pathname).toBe('/loja/a/mesa/8');
    expect(pushedKey).not.toBe('default');

    act(() => result.current.navigate('/loja/a/mesa/8/pedido', { replace: true }));
    expect(result.current.type).toBe('REPLACE');
    expect(result.current.location.key).not.toBe(pushedKey);
  });

  it('reads Back as a POP onto the entry it left, its key unchanged', () => {
    const { result } = renderHook(useRead, { wrapper: routerWrapper });
    act(() => result.current.navigate('/loja/a/mesa/8'));
    act(() => result.current.navigate(-1));
    expect(result.current.type).toBe('POP');
    expect(result.current.location).toMatchObject({ pathname: '/loja/a', key: 'default' });
  });
});

describe('the port with a binding that has neither member', () => {
  it('reads key "default" and a POP', () => {
    const { result } = renderHook(useRead, { wrapper: bareWrapper({ pathname: '/x', search: '', hash: '' }) });
    expect(result.current.location).toEqual({ pathname: '/x', search: '', hash: '', key: 'default' });
    expect(result.current.type).toBe('POP');
  });

  it("reads the binding's own key when its location carries one", () => {
    const { result } = renderHook(useRead, { wrapper: bareWrapper({ pathname: '/x', search: '', hash: '', key: 'k1' }) });
    expect(result.current.location.key).toBe('k1');
  });

  it('keeps the same location object across renders while the bound one does not change', () => {
    const { result, rerender } = renderHook(useLocation, { wrapper: bareWrapper({ pathname: '/x', search: '', hash: '' }) });
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});

describe('the port with no provider', () => {
  it('names the missing provider', () => {
    expect(() => renderHook(() => useNavigationType())).toThrow(/useNavigationType needs a <NavigationProvider/);
  });
});

describe("the location's state", () => {
  it('reads the state a push carried through react-router, and the one Back returns to', () => {
    const { result } = renderHook(useRead, { wrapper: routerWrapper });
    act(() => result.current.navigate('/loja/a/mesa/8', { state: { fromLink: true } }));
    expect(result.current.location.state).toEqual({ fromLink: true });

    act(() => result.current.navigate(-1));
    expect(result.current.location.state).toBeNull();
  });

  it('reads undefined from a binding whose location has none', () => {
    const { result } = renderHook(useRead, { wrapper: bareWrapper({ pathname: '/x', search: '', hash: '' }) });
    expect(result.current.location.state).toBeUndefined();
  });
});
