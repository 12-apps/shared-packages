/**
 * An app may mount its `NavigationProvider` above its router, and draw windows
 * of its own up there (a terms window, an error screen). The router's hooks
 * throw at that height, so a link that opens an address outside the app must
 * not call them.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Link } from './Link';
import type { NavigationBinding } from './Link.base';
import { NavigationProvider } from './navigation-context';

const TERMS = 'https://example.com/termos';

/** A router's hook called with no router above it. */
function outsideRouter(): never {
  throw new Error('the hook may be used only inside a router');
}
const above: NavigationBinding = {
  useNavigate: outsideRouter,
  useHref: outsideRouter,
  useLocation: outsideRouter,
  useParams: outsideRouter,
};

/** A router whose hooks hold React hooks of their own, as a real one's do. */
function working() {
  const navigate = vi.fn();
  const binding: NavigationBinding = {
    useNavigate: () => React.useCallback((to: unknown) => navigate(to), []),
    useHref: (to) => React.useMemo(() => `/base${to}`, [to]),
    useLocation: () => ({ pathname: '/', search: '', hash: '' }),
    useParams: () => ({}),
  };
  return { navigate, binding };
}

/** Through the prototype, as in the tests of AlertDialog: the flakiness lint reads `.focus()` as a race. */
const focusOn = (element: HTMLElement): void => act(() => HTMLElement.prototype.focus.call(element));

afterEach(() => vi.restoreAllMocks());

describe('Link (web) above the router', () => {
  it.each(['text', 'button'] as const)('draws an external address, as a %s, and leaves the click to the browser', (appearance) => {
    const followed = vi.fn((event: React.MouseEvent) => {
      const byBrowser = !event.defaultPrevented;
      event.preventDefault();
      return byBrowser;
    });
    render(
      <NavigationProvider binding={above}>
        <div onClick={followed}>
          <Link to={TERMS} external appearance={appearance}>Termos</Link>
        </div>
      </NavigationProvider>,
    );
    const link = screen.getByRole('link', { name: 'Termos' });
    expect(link).toHaveAttribute('href', TERMS);
    expect(link).toHaveAttribute('target', '_blank');
    fireEvent.click(link);
    expect(followed.mock.results[0]?.value).toBe(true);
  });

  it('still hands the address to the opener the host bound', () => {
    const openExternal = vi.fn();
    render(
      <NavigationProvider binding={{ ...above, openExternal }}>
        <Link to={TERMS} external>Termos</Link>
      </NavigationProvider>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Termos' }));
    expect(openExternal).toHaveBeenCalledExactlyOnceWith(TERMS);
  });

  it.each([
    ['refused', 'javascript:alert(1)', false],
    ['disabled', TERMS, true],
  ])('keeps a %s external address inert', (_kind, to, disabled) => {
    render(
      <NavigationProvider binding={above}>
        <Link to={to} external disabled={disabled} dataTestId="off">Termos</Link>
      </NavigationProvider>,
    );
    expect(screen.getByTestId('off')).not.toHaveAttribute('href');
  });

  it('keeps an address of the app on the router, which has to be there', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const inApp = (
      <NavigationProvider binding={above}>
        <Link to="/pedidos">Pedidos</Link>
      </NavigationProvider>
    );
    expect(() => render(inApp)).toThrow(/only inside a router/);
  });
});

describe('Link (web) whose `external` changes while mounted', () => {
  it('moves both ways with no error from React', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { navigate, binding } = working();
    const tree = (external: boolean) => (
      <NavigationProvider binding={binding}>
        <Link to={external ? TERMS : '/termos'} external={external}>Termos</Link>
      </NavigationProvider>
    );
    const { rerender } = render(tree(true));
    rerender(tree(false));
    expect(screen.getByRole('link')).toHaveAttribute('href', '/base/termos');
    fireEvent.click(screen.getByRole('link'));
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/termos');
    rerender(tree(true));
    expect(screen.getByRole('link')).toHaveAttribute('href', TERMS);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe.each(['text', 'button'] as const)('the focus of a Link (web), as a %s, whose `external` changes', (appearance) => {
  const { binding } = working();
  const tree = (external: boolean) => (
    <NavigationProvider binding={binding}>
      <button type="button">Antes</button>
      <Link to={external ? TERMS : '/termos'} external={external} appearance={appearance}>Termos</Link>
    </NavigationProvider>
  );
  const before = (): HTMLElement => screen.getByRole('button', { name: 'Antes' });
  const link = (): HTMLElement => screen.getByRole('link', { name: 'Termos' });

  it('stays on the link, both ways', async () => {
    const { rerender } = render(tree(false));
    focusOn(link());
    await waitFor(() => expect(link()).toHaveFocus());
    rerender(tree(true));
    await waitFor(() => expect(link()).toHaveFocus());
    rerender(tree(false));
    await waitFor(() => expect(link()).toHaveFocus());
  });

  it('is not taken from where it is, nor taken back once it left the link', async () => {
    const { rerender } = render(tree(false));
    await waitFor(() => expect(document.body).toHaveFocus());
    focusOn(before());
    rerender(tree(true));
    await waitFor(() => expect(before()).toHaveFocus());
    focusOn(link());
    focusOn(before());
    rerender(tree(false));
    await waitFor(() => expect(before()).toHaveFocus());
  });

  it('stays with what took it as the link changed', async () => {
    const changed = (external: boolean) => (
      <>
        {external ? <input autoFocus aria-label="Busca" /> : null}
        {tree(external)}
      </>
    );
    const { rerender } = render(changed(false));
    focusOn(link());
    await waitFor(() => expect(link()).toHaveFocus());
    rerender(changed(true));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Busca' })).toHaveFocus());
  });
});
