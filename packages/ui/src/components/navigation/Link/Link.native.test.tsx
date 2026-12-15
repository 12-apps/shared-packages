import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Link, linkTextStyle } from './Link.native';
import type { NavigationBinding } from './Link.types.native';
import { NavigationProvider, useLocation, useParams } from './navigation-context';
import { createUiTheme } from '../../../tokens/theme';

/**
 * Rendered through react-native-web: `role="link"` is a link, `testID` is
 * `data-testid`, and a `Text` with an `href` is an anchor.
 */
const theme = createUiTheme();

function fakeRouter() {
  const navigate = vi.fn();
  const binding: NavigationBinding = {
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
      <Link to="/loja/a/produtos" replace onClick={onClick}>
        Produtos
      </Link>,
      { wrapper },
    );
    const link = screen.getByRole('link', { name: 'Produtos' });
    expect(link).toHaveAttribute('data-testid', 'link');
    expect(link).toHaveAttribute('href', '/base/loja/a/produtos');
    fireEvent.click(link);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('/loja/a/produtos', { replace: true, state: undefined });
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
    expect(linkTextStyle(theme, false).color).toBe(theme.palette.primary.main);
  });

  it('the hooks read the same binding on this renderer', () => {
    const { wrapper } = fakeRouter();
    expect(renderHook(() => useLocation(), { wrapper }).result.current.pathname).toBe('/a');
    expect(renderHook(() => useParams(), { wrapper }).result.current).toEqual({ id: '7' });
  });
});
