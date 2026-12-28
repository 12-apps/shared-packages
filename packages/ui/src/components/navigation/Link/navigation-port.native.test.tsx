/** The port's default binding, target object, options and named params, on the native entry. */
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import * as port from './index.native';

const navigate = vi.fn();
const BINDING: port.NavigationBinding = {
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: '/mesas', search: '', hash: '' }),
  useParams: () => ({ mesa: '8' }),
};

describe('the native port with a default binding', () => {
  beforeEach(() => {
    navigate.mockClear();
    port.setDefaultNavigationBinding(BINDING);
  });
  afterEach(() => port.setDefaultNavigationBinding(null));

  it('reads it with no provider, and names the missing provider once it is removed', () => {
    expect(renderHook(() => port.useLocation()).result.current.pathname).toBe('/mesas');
    port.setDefaultNavigationBinding(null);
    expect(() => renderHook(() => port.useLocation())).toThrow(/useLocation needs a <NavigationProvider/);
  });

  it('a pressed Link moves through it', () => {
    render(<port.Link to="/mesas/8">Mesa 8</port.Link>);
    fireEvent.click(screen.getByText('Mesa 8'));
    expect(navigate.mock.lastCall?.[0]).toBe('/mesas/8');
  });

  it('gives the navigator a string for a target, with the options', () => {
    const { result } = renderHook(() => port.useNavigate());
    act(() => result.current({ search: 'a=1' }, { replace: true, preventScrollReset: true }));
    expect(navigate).toHaveBeenLastCalledWith('?a=1', { replace: true, preventScrollReset: true });
    act(() => result.current({ search: '' }));
    expect(navigate.mock.lastCall).toEqual(['?']);
  });

  it('reads the params it names', () => {
    const { result } = renderHook(() => port.useParams<{ mesa: string }>());
    expectTypeOf(result.current).toEqualTypeOf<Readonly<{ mesa?: string }>>();
    expect(result.current.mesa).toBe('8');
  });
});

describe('the native port, as types', () => {
  it('takes a target, and keeps what a host reads back', () => {
    expectTypeOf<ReturnType<typeof port.useNavigate>>().toEqualTypeOf<port.NavigateFunction>();
    expectTypeOf<port.PortNavigateFunction>().toBeCallableWith({ pathname: '/x', search: 'a=1', hash: 'h' }, { preventScrollReset: true });
    expectTypeOf<ReturnType<typeof port.useParams>>().toEqualTypeOf<Readonly<Record<string, string | undefined>>>();
  });
});
