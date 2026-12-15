import { act, renderHook } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { NavigationBinding } from './Link.types';
import { NavigationProvider, useSearchParams } from './navigation-context';
import { formatSearch, parseSearch, searchPairs } from './search-params';

/** A host router whose location is `search` on `/loja/a/aparelhos`, with `navigate` recorded. */
function fakeRouter(search: string) {
  const navigate = vi.fn();
  const binding: NavigationBinding = {
    useNavigate: () => navigate,
    useLocation: () => ({ pathname: '/loja/a/aparelhos', search, hash: '#lista' }),
    useParams: () => ({}),
  };
  const wrapper = ({ children }: { children?: React.ReactNode }) => (
    <NavigationProvider binding={binding}>{children}</NavigationProvider>
  );
  return { navigate, wrapper };
}

describe('useSearchParams (web)', () => {
  it('reads the bound location query', () => {
    const { wrapper } = fakeRouter('?tipo=balanca&tipo=tv&q=caixa%201');
    const [params] = renderHook(() => useSearchParams(), { wrapper }).result.current;
    expect(params.get('q')).toBe('caixa 1');
    expect(params.getAll('tipo')).toEqual(['balanca', 'tv']);
    expect(params.has('none')).toBe(false);
  });

  it('keeps the params object while the query is unchanged', () => {
    const { wrapper } = fakeRouter('?a=1');
    const { result, rerender } = renderHook(() => useSearchParams(), { wrapper });
    const first = result.current[0];
    rerender();
    expect(result.current[0]).toBe(first);
  });

  it('moves to the same path with the new query, passing the options and dropping the hash', () => {
    const { navigate, wrapper } = fakeRouter('?a=1');
    const [, setParams] = renderHook(() => useSearchParams(), { wrapper }).result.current;
    act(() => setParams({ tipo: 'tv', ids: ['1', '2'] }, { replace: true }));
    expect(navigate).toHaveBeenLastCalledWith('/loja/a/aparelhos?tipo=tv&ids=1&ids=2', { replace: true });
    act(() => setParams(''));
    expect(navigate).toHaveBeenLastCalledWith('/loja/a/aparelhos', undefined);
  });

  it('hands a function the current params, and a change to them does not touch the read ones', () => {
    const { navigate, wrapper } = fakeRouter('?tipo=tv&pagina=2');
    const [params, setParams] = renderHook(() => useSearchParams(), { wrapper }).result.current;
    act(() =>
      setParams((current) => {
        current.delete('pagina');
        current.set('tipo', 'balanca');
        return current;
      }),
    );
    expect(navigate).toHaveBeenLastCalledWith('/loja/a/aparelhos?tipo=balanca', undefined);
    expect(params.get('pagina')).toBe('2');
  });

  it('names the missing provider', () => {
    expect(() => renderHook(() => useSearchParams())).toThrow(/useSearchParams needs a <NavigationProvider/);
  });
});

describe('search params helpers', () => {
  it('split a pair on its first =, read a bare key as empty and decode + and %', () => {
    expect(parseSearch('?token=a=b&flag&q=x+y%21&&bad=%E0')).toEqual([
      ['token', 'a=b'],
      ['flag', ''],
      ['q', 'x y!'],
      ['bad', '%E0'],
    ]);
  });

  it('take every init shape and round-trip through the formatter', () => {
    const pairs: [string, string][] = [['a', '1'], ['b', 'x y&z']];
    expect(searchPairs(pairs)).toEqual(pairs);
    expect(searchPairs(new URLSearchParams(pairs))).toEqual(pairs);
    expect(searchPairs({ a: '1', b: 'x y&z' })).toEqual(pairs);
    expect(parseSearch(formatSearch(pairs))).toEqual(pairs);
    expect(formatSearch([])).toBe('');
  });
});
