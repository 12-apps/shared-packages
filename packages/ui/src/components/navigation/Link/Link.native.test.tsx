import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { Linking } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Link, linkTextStyle } from './Link.native';
import type { NavigationBinding, NavigationLocation } from './Link.types.native';
import { NavigationProvider, useLocation, useParams } from './navigation-context';
import { createUiTheme } from '../../../tokens/theme';
import { expectHeldFrom } from '../../../tokens/__tests__/held-from';

/**
 * Rendered through react-native-web: `role="link"` is a link, `testID` is
 * `data-testid`, and a `Text` with an `href` is an anchor.
 */
const theme = createUiTheme();

function fakeRouter(overrides: Partial<NavigationBinding> = {}) {
  const navigate = vi.fn();
  const binding: NavigationBinding = {
    ...overrides,
    useNavigate: () => navigate,
    useLocation: () => ({ pathname: '/a', search: '', hash: '' }),
    useParams: () => ({ id: '7' }),
    useHref: (to) => `/base${to}`,
  };
  const wrapper = ({ children }: { children?: React.ReactNode }) => (
    <NavigationProvider binding={binding}>{children}</NavigationProvider>
  );
  return { navigate, wrapper };
}

describe('Link (native)', () => {
  it('is a link that moves through the bound navigator on press', () => {
    const { navigate, wrapper } = fakeRouter();
    const onClick = vi.fn();
    render(
      <Link to="/loja/a/produtos" replace state={{ from: 'x' }} onClick={onClick}>
        Produtos
      </Link>,
      { wrapper },
    );
    const link = screen.getByRole('link', { name: 'Produtos' });
    expect(link).toHaveAttribute('data-testid', 'link');
    expect(link).toHaveAttribute('href', '/base/loja/a/produtos');
    fireEvent.click(link);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('/loja/a/produtos', { replace: true, state: { from: 'x' } });
  });

  it('as a button, is the house button announced as a link', () => {
    const { navigate, wrapper } = fakeRouter();
    render(
      <Link to="/x" appearance="button" dataTestId="go">
        Ir
      </Link>,
      { wrapper },
    );
    const link = screen.getByTestId('go');
    expect(link).toHaveAttribute('role', 'link');
    fireEvent.click(link);
    expect(navigate).toHaveBeenCalledWith('/x', { replace: undefined, state: undefined });
  });

  it('disabled, is muted, has no href and goes nowhere', () => {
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
    expect(linkTextStyle(theme, true).color).toBe(theme.palette.text.disabled);
    expectHeldFrom(linkTextStyle(theme, false).color, theme.palette.primary.main, [theme.palette.background.paper]);
  });

  it('the hooks read the same binding on this renderer', () => {
    const { wrapper } = fakeRouter();
    expect(renderHook(() => useLocation(), { wrapper }).result.current.pathname).toBe('/a');
    expect(renderHook(() => useParams(), { wrapper }).result.current).toEqual({ id: '7' });
  });
});

describe('Link (native) external', () => {
  it("presses through the binding's openExternal, called on the binding so a host class keeps its this", () => {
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
        <Link to="https://example.com/b" external appearance="button" dataTestId="btn">
          btn
        </Link>
      </NavigationProvider>,
    );
    expect(screen.getByTestId('out')).toHaveAttribute('href', 'https://example.com/a');
    fireEvent.click(screen.getByTestId('out'));
    fireEvent.click(screen.getByTestId('btn'));
    expect(host.opened).toEqual(['https://example.com/a', 'https://example.com/b']);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('with no opener bound, hands the address to the OS and swallows its refusal', () => {
    const { navigate, wrapper } = fakeRouter();
    // The OS answer as a promise whose handlers are watched: a refusal must be caught here.
    const answer = { then: vi.fn(), catch: vi.fn() };
    const openURL = vi.spyOn(Linking, 'openURL').mockReturnValue(answer as unknown as Promise<true>);
    render(
      <Link to="https://example.com" external dataTestId="out">
        out
      </Link>,
      { wrapper },
    );
    fireEvent.click(screen.getByTestId('out'));
    expect(openURL).toHaveBeenCalledWith('https://example.com');
    expect(answer.catch).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    openURL.mockRestore();
  });

  it('passes external through to isOpenable, and refuses what it may not open', () => {
    const openExternal = vi.fn();
    const { navigate, wrapper } = fakeRouter({ openExternal });
    render(
      <>
        <Link to="https://example.com/a" dataTestId="in-scheme">a</Link>
        <Link to="//evil.example" dataTestId="in-host">b</Link>
        <Link to="javascript:alert(1)" external dataTestId="out-js">c</Link>
        <Link to="//cdn.example/file" external dataTestId="out-ok">d</Link>
      </>,
      { wrapper },
    );
    for (const id of ['in-scheme', 'in-host', 'out-js']) {
      expect(screen.getByTestId(id)).not.toHaveAttribute('href');
      fireEvent.click(screen.getByTestId(id));
    }
    expect(navigate).not.toHaveBeenCalled();
    expect(openExternal).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('out-ok'));
    expect(openExternal).toHaveBeenCalledExactlyOnceWith('//cdn.example/file');
  });
});

describe('useLocation().state (native)', () => {
  const read = (location: NavigationLocation) => {
    const binding: NavigationBinding = {
      useNavigate: () => () => undefined,
      useLocation: () => location,
      useParams: () => ({}),
    };
    const wrapper = ({ children }: { children?: React.ReactNode }) => (
      <NavigationProvider binding={binding}>{children}</NavigationProvider>
    );
    return renderHook(useLocation, { wrapper }).result.current.state;
  };

  it("returns the bound location's state, and undefined from a binding that keeps none", () => {
    const location = { pathname: '/a', search: '', hash: '' };
    expect(read({ ...location, state: { fromLink: true } })).toEqual({ fromLink: true });
    expect(read(location)).toBeUndefined();
  });
});
