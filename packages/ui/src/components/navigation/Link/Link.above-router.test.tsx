/**
 * An app may mount its `NavigationProvider` above its router, and draw windows
 * of its own up there (a terms window, an error screen). The router's hooks
 * throw at that height, and a link that opens an address outside the app works
 * there all the same. Such a link and one to a path of the app are one element:
 * `external` may change while it is mounted.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { MemoryRouter, useHref, useLocation, useNavigate, useParams } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Link } from './Link';
import type { NavigationBinding } from './Link.base';
import { NavigationProvider } from './navigation-context';
import { Dialog } from '../../feedback/Dialog';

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

/** The real router's hooks. */
const routed: NavigationBinding = { useNavigate, useHref, useLocation, useParams };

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

describe.each(['text', 'button'] as const)('the element of a Link (web), as a %s, whose `external` changes', (appearance) => {
  const link = (external: boolean): React.JSX.Element => (
    <Link to={external ? TERMS : '/termos'} external={external} appearance={appearance} dataTestId="link">Termos</Link>
  );
  const drawn = (): HTMLElement => screen.getByTestId('link');

  it('stays the same under the real router, both ways and twice, with no error from React', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const tree = (external: boolean) => (
      <React.StrictMode>
        <MemoryRouter basename="/base" initialEntries={['/base/']}>
          <NavigationProvider binding={routed}>{link(external)}</NavigationProvider>
        </MemoryRouter>
      </React.StrictMode>
    );
    const { rerender } = render(tree(false));
    const first = drawn();
    for (const external of [true, false, true, false]) {
      rerender(tree(external));
      expect(drawn()).toBe(first);
      expect(first).toHaveAttribute('href', external ? TERMS : '/base/termos');
    }
    expect(errors).not.toHaveBeenCalled();
  });

  it('draws above the real router, and only a path of the app throws there', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const tree = (external: boolean) => (
      <React.StrictMode>
        <NavigationProvider binding={routed}>{link(external)}</NavigationProvider>
      </React.StrictMode>
    );
    const { rerender } = render(tree(true));
    rerender(tree(true));
    expect(drawn()).toHaveAttribute('href', TERMS);
    expect(errors).not.toHaveBeenCalled();
    expect(() => rerender(tree(false))).toThrow(/may be used only in the context of a <Router>/);
    expect(errors.mock.calls.flat().filter((said) => /order of Hooks|(more|fewer) hooks/.test(String(said)))).toEqual([]);
  });

  it('takes the focus back from a dialog that was open over it', async () => {
    const tree = (external: boolean, open: boolean) => (
      <MemoryRouter>
        <NavigationProvider binding={routed}>
          {link(external)}
          <Dialog open={open} onClose={() => {}} title="Aviso">corpo</Dialog>
        </NavigationProvider>
      </MemoryRouter>
    );
    const { rerender } = render(tree(false, false));
    focusOn(drawn());
    rerender(tree(false, true));
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());
    await waitFor(() => expect(drawn()).not.toHaveFocus());
    rerender(tree(true, true));
    rerender(tree(true, false));
    await waitFor(() => expect(drawn()).toHaveFocus());
  });
});

/** Something a hook waits for. */
function gate() {
  const state = { open: false, resolve: (): void => {} };
  const waiting = new Promise<void>((resolve) => {
    state.resolve = resolve;
  });
  const open = (): void => {
    state.open = true;
    state.resolve();
  };
  return { waiting, open, isOpen: () => state.open };
}

it('a Link (web) passes on what a hook of the host throws to suspend', async () => {
  const { isOpen, open, waiting } = gate();
  const { binding } = working();
  const suspending: NavigationBinding = {
    ...binding,
    useNavigate: () => {
      if (!isOpen()) throw waiting;
      return () => {};
    },
  };
  render(
    <NavigationProvider binding={suspending}>
      <React.Suspense fallback="carregando"><Link to={TERMS} external>Termos</Link></React.Suspense>
    </NavigationProvider>,
  );
  expect(screen.getByText('carregando')).toBeInTheDocument();
  open();
  expect(await screen.findByRole('link', { name: 'Termos' })).toHaveAttribute('href', TERMS);
});
