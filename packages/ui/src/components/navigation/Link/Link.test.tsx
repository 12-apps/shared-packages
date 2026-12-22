import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Link } from './Link';
import { isRouterClick } from './Link.helpers';
import { isOpenable } from './Link.safe';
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
      key: 'default',
    });
    expect(renderHook(() => useParams(), { wrapper }).result.current).toEqual({ tenantSlug: 'a' });
    renderHook(() => useNavigate(), { wrapper }).result.current('/x', { replace: true });
    expect(navigate.mock.lastCall).toEqual(['/x', { replace: true }]);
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

/** Every address an in-app link must refuse: each one leaves the app. */
const LEAVES_THE_APP = [
  'https://evil.example',
  'http:evil.example',
  'https:\\\\evil.example',
  'http:/evil.example',
  'javascript:alert(1)',
  'java\tscript:alert(1)',
  '//evil.example',
  '/\\evil.example',
  '\\\\evil.example',
  ' //evil.example',
  '/\t/evil.example',
];

describe('Link external', () => {
  it('is a new-tab anchor to the address itself, left to the browser when the host binds no opener', () => {
    const { navigate, wrapper } = fakeRouter();
    render(
      <Link to="https://example.com/a" external dataTestId="out">
        out
      </Link>,
      { wrapper },
    );
    const link = screen.getByTestId('out');
    expect(link).toHaveAttribute('href', 'https://example.com/a');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(fireEvent.click(link)).toBe(true); // not cancelled: the browser opens it
    expect(navigate).not.toHaveBeenCalled();
  });

  it("goes to the binding's openExternal, called on the binding so a host class keeps its this", () => {
    const navigate = vi.fn();
    class HostRouter implements NavigationBinding {
      readonly opened: string[] = [];
      useNavigate = () => navigate;
      useLocation = () => ({ pathname: '/', search: '', hash: '' });
      useParams = () => ({});
      openExternal(url: string) {
        this.opened.push(url);
      }
    }
    const host = new HostRouter();
    render(
      <NavigationProvider binding={host}>
        <Link to="https://example.com/a" external dataTestId="out">
          out
        </Link>
        <Link to="mailto:a@example.com" external appearance="button" dataTestId="mail">
          mail
        </Link>
      </NavigationProvider>,
    );
    expect(fireEvent.click(screen.getByTestId('out'))).toBe(false);
    fireEvent.click(screen.getByTestId('mail'));
    expect(host.opened).toEqual(['https://example.com/a', 'mailto:a@example.com']);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('passes external through to isOpenable: the same address is inert in the app and opens as external', () => {
    const openExternal = vi.fn();
    const { navigate, wrapper } = fakeRouter({ openExternal });
    render(
      <>
        <Link to="https://example.com/a" dataTestId="in">in</Link>
        <Link to="//cdn.example/file" external dataTestId="out">out</Link>
      </>,
      { wrapper },
    );
    expect(screen.getByTestId('in')).not.toHaveAttribute('href');
    expect(screen.getByTestId('out')).toHaveAttribute('href', '//cdn.example/file');
    fireEvent.click(screen.getByTestId('in'));
    fireEvent.click(screen.getByTestId('out'));
    expect(navigate).not.toHaveBeenCalled();
    expect(openExternal).toHaveBeenCalledExactlyOnceWith('//cdn.example/file');
  });
});

describe('Link refuses what it may not open', () => {
  it.each(LEAVES_THE_APP)('in the app, %j is inert: no href, nothing moves', (to) => {
    const openExternal = vi.fn();
    const { navigate, wrapper } = fakeRouter({ openExternal });
    render(
      <Link to={to} dataTestId="bad">
        bad
      </Link>,
      { wrapper },
    );
    const link = screen.getByTestId('bad');
    expect(link).not.toHaveAttribute('href');
    expect(fireEvent.click(link)).toBe(false); // cancelled: the browser does not follow it either
    expect(navigate).not.toHaveBeenCalled();
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('as external, a script or data address is inert too', () => {
    const openExternal = vi.fn();
    const { wrapper } = fakeRouter({ openExternal });
    render(
      <>
        <Link to="javascript:alert(1)" external dataTestId="js">js</Link>
        <Link to="data:text/html,x" external appearance="button" dataTestId="data">data</Link>
      </>,
      { wrapper },
    );
    for (const id of ['js', 'data']) {
      expect(screen.getByTestId(id)).not.toHaveAttribute('href');
      fireEvent.click(screen.getByTestId(id));
    }
    expect(openExternal).not.toHaveBeenCalled();
  });
});

describe('isOpenable', () => {
  it('allows only a path in the app', () => {
    for (const to of LEAVES_THE_APP) expect(isOpenable(to)).toBe(false);
    for (const to of ['/orders/1', 'orders', '?tab=2', '#top', '/a:b']) expect(isOpenable(to)).toBe(true);
  });

  it('allows the web, mail and phone schemes, and no scheme, as external', () => {
    for (const to of ['https://example.com', 'HTTP://example.com', 'mailto:a@example.com', 'tel:+5511', '//cdn.example/f']) {
      expect(isOpenable(to, { external: true })).toBe(true);
    }
    for (const to of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'vbscript:x']) {
      expect(isOpenable(to, { external: true })).toBe(false);
    }
  });
});
