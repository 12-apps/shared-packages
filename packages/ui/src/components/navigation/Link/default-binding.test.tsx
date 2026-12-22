/**
 * The default binding an app's test setup installs: read with no provider,
 * through `vi.resetModules()` too, never over a mounted provider, and gone
 * (the named error back) once removed.
 */
import { render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as port from './index';

function bindingAt(pathname: string): port.NavigationBinding {
  return {
    useNavigate: () => () => undefined,
    useLocation: () => ({ pathname, search: '?a=1', hash: '' }),
    useParams: () => ({ slug: pathname }),
    useHref: (to) => `/base${to}`,
    useNavigationType: () => 'REPLACE',
  };
}

const HOOKS = {
  useNavigate: () => port.useNavigate(),
  useLocation: () => port.useLocation(),
  useNavigationType: () => port.useNavigationType(),
  useParams: () => port.useParams(),
  useHref: () => port.useHref('/x'),
  useSearchParams: () => port.useSearchParams(),
};

afterEach(() => {
  port.setDefaultNavigationBinding(null);
  vi.resetModules();
});

describe('with a default binding and no provider', () => {
  beforeEach(() => port.setDefaultNavigationBinding(bindingAt('/padrao')));

  it('every hook reads it', () => {
    expect(renderHook(HOOKS.useLocation).result.current.pathname).toBe('/padrao');
    expect(renderHook(HOOKS.useParams).result.current).toEqual({ slug: '/padrao' });
    expect(renderHook(HOOKS.useHref).result.current).toBe('/base/x');
    expect(renderHook(HOOKS.useNavigationType).result.current).toBe('REPLACE');
    expect(renderHook(HOOKS.useSearchParams).result.current[0].get('a')).toBe('1');
    expect(typeof renderHook(HOOKS.useNavigate).result.current).toBe('function');
  });

  it('a Link renders with its href', () => {
    render(<port.Link to="/x">Abrir</port.Link>);
    expect(screen.getByRole('link', { name: 'Abrir' })).toHaveAttribute('href', '/base/x');
  });

  it('a mounted provider wins over it', () => {
    const wrapper = ({ children }: { children?: React.ReactNode }) => (
      <port.NavigationProvider binding={bindingAt('/montado')}>{children}</port.NavigationProvider>
    );
    expect(renderHook(HOOKS.useLocation, { wrapper }).result.current.pathname).toBe('/montado');
  });

  it('a copy loaded after vi.resetModules() sees it, and can remove it', async () => {
    vi.resetModules();
    const copy = await import('./default-binding');
    expect(copy.setDefaultNavigationBinding).not.toBe(port.setDefaultNavigationBinding);
    expect(copy.defaultNavigationBinding()?.useLocation().pathname).toBe('/padrao');
    copy.setDefaultNavigationBinding(null);
    expect(() => renderHook(HOOKS.useLocation)).toThrow(/useLocation needs a <NavigationProvider/);
  });
});

describe('with neither a provider nor a default', () => {
  it.each(Object.entries(HOOKS))('%s names the missing provider, before one is installed and after it is removed', (name, hook) => {
    const missing = new RegExp(`${name} needs a <NavigationProvider`);
    expect(() => renderHook<unknown, unknown>(hook)).toThrow(missing);
    port.setDefaultNavigationBinding(bindingAt('/padrao'));
    expect(() => renderHook<unknown, unknown>(hook)).not.toThrow();
    port.setDefaultNavigationBinding(null);
    expect(() => renderHook<unknown, unknown>(hook)).toThrow(missing);
  });
});
