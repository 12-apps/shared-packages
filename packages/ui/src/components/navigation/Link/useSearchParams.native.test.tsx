import { act, renderHook } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { NavigationBinding } from './Link.types.native';
import { NavigationProvider, useSearchParams } from './navigation-context';

/** The native build reads the query through the navigator the host bound, as the web does. */
function fakeNavigator(search: string) {
  const navigate = vi.fn();
  const binding: NavigationBinding = {
    useNavigate: () => navigate,
    useLocation: () => ({ pathname: '/aparelhos', search, hash: '' }),
    useParams: () => ({}),
  };
  const wrapper = ({ children }: { children?: React.ReactNode }) => (
    <NavigationProvider binding={binding}>{children}</NavigationProvider>
  );
  return { navigate, wrapper };
}

describe('useSearchParams (native)', () => {
  it('reads the bound query, with a value holding = kept whole', () => {
    const { wrapper } = fakeNavigator('?codigo=AB=12&tipo=kds');
    const [params] = renderHook(() => useSearchParams(), { wrapper }).result.current;
    expect(params.get('codigo')).toBe('AB=12');
    expect(params.get('tipo')).toBe('kds');
  });

  it('writes a new query through the bound navigator', () => {
    const { navigate, wrapper } = fakeNavigator('?tipo=kds');
    const [, setParams] = renderHook(() => useSearchParams(), { wrapper }).result.current;
    act(() => setParams([['tipo', 'tv']], { replace: true }));
    expect(navigate).toHaveBeenLastCalledWith('/aparelhos?tipo=tv', { replace: true });
  });

  it('names the missing provider', () => {
    expect(() => renderHook(() => useSearchParams())).toThrow(/useSearchParams needs a <NavigationProvider/);
  });
});
