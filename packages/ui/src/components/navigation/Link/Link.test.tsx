import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Link } from './Link';
import { isRouterClick } from './Link.helpers';
import type { NavigationBinding } from './Link.types';
import { NavigationProvider, useHref, useLocation, useNavigate, useParams } from './navigation-context';

/** A host router in four functions: what a host binds, with the calls recorded. */
function fakeRouter(overrides: Partial<NavigationBinding> = {}) {
  const navigate = vi.fn();
  const binding: NavigationBinding = {
    useNavigate: () => navigate,
    useLocation: () => ({ pathname: '/loja/a/config', search: '?tab=1', hash: '' }),
    useParams: () => ({ tenantSlug: 'a' }),
    useHref: (to) => `/admin${to}`,
    ...overrides,
  };
  const wrapper = ({ children }: { children?: React.ReactNode }) => (
    <NavigationProvider binding={binding}>{children}</NavigationProvider>
  );
  return { navigate, binding, wrapper };
}

describe('navigation hooks (web)', () => {
  it('read the location, the params and the navigate function the host bound', () => {
    const { navigate, wrapper } = fakeRouter();
    expect(renderHook(() => useLocation(), { wrapper }).result.current).toEqual({
      pathname: '/loja/a/config',
      search: '?tab=1',
      hash: '',
    });
    expect(renderHook(() => useParams(), { wrapper }).result.current).toEqual({ tenantSlug: 'a' });
    expect(renderHook(() => useNavigate(), { wrapper }).result.current).toBe(navigate);
    expect(renderHook(() => useHref('/x'), { wrapper }).result.current).toBe('/admin/x');
  });

  it('useHref falls back to the target itself when the host binds none', () => {
    const { wrapper } = fakeRouter({ useHref: undefined });
    expect(renderHook(() => useHref('/x'), { wrapper }).result.current).toBe('/x');
  });

  it('names the missing provider instead of failing somewhere inside the router', () => {
    expect(() => renderHook(() => useNavigate())).toThrow(/useNavigate needs a <NavigationProvider/);
  });
});

describe('Link (web)', () => {
  it('is an anchor with the bound href, and a plain click is the router move', () => {
    const { navigate, wrapper } = fakeRouter();
    render(
      <Link to="/loja/a/produtos" replace state={{ from: 'x' }}>
        Produtos
      </Link>,
      { wrapper },
    );
    const link = screen.getByRole('link', { name: 'Produtos' });
    expect(link).toHaveAttribute('href', '/admin/loja/a/produtos');
    expect(link).toHaveAttribute('data-testid', 'link');
    const clicked = fireEvent.click(link);
    expect(clicked).toBe(false); // the page does not reload
    expect(navigate).toHaveBeenCalledWith('/loja/a/produtos', { replace: true, state: { from: 'x' } });
  });

  it('leaves a modified or middle click to the browser', () => {
    const { navigate, wrapper } = fakeRouter();
    render(<Link to="/x">X</Link>, { wrapper });
    const link = screen.getByRole('link', { name: 'X' });
    // What the browser would do with these (a new tab) is not jsdom's to do:
    // stop it at the document, after the link's own handler has run.
    const stayHere = (event: Event) => event.preventDefault();
    document.addEventListener('click', stayHere);
    fireEvent.click(link, { ctrlKey: true });
    fireEvent.click(link, { metaKey: true });
    fireEvent.click(link, { button: 1 });
    document.removeEventListener('click', stayHere);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('runs onClick first, and a cancelled onClick keeps the screen where it is', () => {
    const { navigate, wrapper } = fakeRouter();
    const onClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
    render(
      <Link to="/x" onClick={onClick}>
        X
      </Link>,
      { wrapper },
    );
    fireEvent.click(screen.getByRole('link', { name: 'X' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('as a button, is still an anchor and still moves through the router', () => {
    const { navigate, wrapper } = fakeRouter();
    const onClick = vi.fn();
    render(
      <Link to="/loja/a/impressoras" appearance="button" variant="solid" dataTestId="go" onClick={onClick}>
        Ir para Impressoras
      </Link>,
      { wrapper },
    );
    const link = screen.getByTestId('go');
    expect(link.tagName).toBe('A');
    expect(link).toHaveAttribute('href', '/admin/loja/a/impressoras');
    fireEvent.click(link);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('/loja/a/impressoras', { replace: undefined, state: undefined });
  });

  it('disabled, has no href and goes nowhere', () => {
    const { navigate, wrapper } = fakeRouter();
    render(
      <Link to="/x" disabled dataTestId="off">
        X
      </Link>,
      { wrapper },
    );
    const link = screen.getByTestId('off');
    expect(link).not.toHaveAttribute('href');
    expect(link).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(link);
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('isRouterClick', () => {
  it('takes only a plain, uncancelled primary click', () => {
    expect(isRouterClick({ button: 0 })).toBe(true);
    expect(isRouterClick({})).toBe(true);
    expect(isRouterClick({ button: 1 })).toBe(false);
    expect(isRouterClick({ shiftKey: true })).toBe(false);
    expect(isRouterClick({ altKey: true })).toBe(false);
    expect(isRouterClick({ defaultPrevented: true })).toBe(false);
  });
});
