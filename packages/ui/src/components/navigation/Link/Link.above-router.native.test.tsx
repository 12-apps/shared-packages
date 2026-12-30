/**
 * The native half of `Link.above-router.test.tsx`: where the provider is above
 * the navigator, whatever opens an address outside the app works all the same,
 * and stays one element when its address changes. That is the `Link` and each
 * part that moves the same way.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Linking } from 'react-native';
import { MemoryRouter, useHref, useLocation, useNavigate, useParams } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { NavigationBinding } from './Link.base';
import { Link } from './Link.native';
import { NavigationProvider } from './navigation-context';
import { PT_BR_DATA_VIEWS_COPY } from '../../../pt-BR.data-display';
import { UiProvider } from '../../../provider/UiProvider.native';
import { BaseListCard } from '../../data-display/DataViews/base-list-card.native';
import { DataViewsCopyProvider } from '../../data-display/DataViews/data-views-copy-context';
import { Dialog } from '../../feedback/Dialog/Dialog.native';
import { SettingsLayout } from '../../layout/SettingsLayout/SettingsLayout.native';
import { SettingsSectionChips } from '../../layout/SettingsLayout/SettingsSectionChips.native';
import { Breadcrumbs } from '../Breadcrumbs/Breadcrumbs.native';
import { NavigationMenu } from '../NavigationMenu/NavigationMenu.native';

const HELP = 'https://example.com/ajuda';

/** A navigator's hook called with no navigator above it. */
function outsideRouter(): never {
  throw new Error('the hook may be used only inside a navigator');
}
const above: NavigationBinding = {
  useNavigate: outsideRouter,
  useHref: outsideRouter,
  useLocation: outsideRouter,
  useParams: outsideRouter,
};

/** A navigator whose hooks hold React hooks of their own, as a real one's do. */
const working: NavigationBinding = {
  useNavigate: () => React.useCallback(() => {}, []),
  useHref: (to) => React.useMemo(() => `/base${to}`, [to]),
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
};

/** The real router's hooks. */
const routed: NavigationBinding = { useNavigate, useHref, useLocation, useParams };

const under = (binding: NavigationBinding, part: React.ReactNode): React.JSX.Element => (
  <UiProvider>
    <NavigationProvider binding={binding}>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{part}</DataViewsCopyProvider>
    </NavigationProvider>
  </UiProvider>
);

const copy = { showMore: 'Mostrar mais', moreItems: 'Mais itens' };
const back = (to: string, sectionTitle?: string): React.JSX.Element => (
  <SettingsLayout
    groups={[{ id: 'g', label: 'Loja', items: [{ id: 'a', label: 'A' }] }]}
    activeItemId="a"
    navVariant="drilldown"
    indexHref={to}
    backLabel="Ajuda"
    sectionTitle={sectionTitle}
    testIdPrefix="s"
  >
    {null}
  </SettingsLayout>
);
/** The settings rail, whose rows are links, needs a wide window; the way back, a narrow one. */
const WIDE = 1280;
const NARROW = 390;
/** A trail whose menu hides `Ajuda`, an outside address, and `Loja`, at `to`. */
const trail = (to: string): React.JSX.Element => (
  <Breadcrumbs
    copy={copy}
    maxItems={3}
    items={[{ label: 'Início' }, { label: 'Ajuda', href: HELP }, { label: 'Loja', href: to }, { label: 'D' }, { label: 'E' }]}
  />
);
/** Each part that takes an address, drawn with `to` as that address. */
const PARTS: readonly (readonly [string, number, (to: string) => React.JSX.Element])[] = [
  ['a menu row', WIDE, (to) => <NavigationMenu items={[{ id: 'help', label: 'Ajuda', href: to }]} />],
  ['a settings chip', WIDE, (to) => <SettingsSectionChips items={[{ id: 'help', label: 'Ajuda', href: to }]} ariaLabel="Seções" testIdPrefix="s" />],
  ['a settings row', WIDE, (to) => <SettingsLayout groups={[{ id: 'g', label: 'Loja', items: [{ id: 'help', label: 'Ajuda', href: to }] }]} testIdPrefix="s">{null}</SettingsLayout>],
  ['a crumb', WIDE, (to) => <Breadcrumbs copy={copy} items={[{ label: 'Ajuda', href: to }, { label: 'Aqui' }]} />],
  ['a list card', WIDE, (to) => <BaseListCard testId="card" title="Ajuda" href={to} />],
  ['a settings way back', NARROW, (to) => back(to)],
  ['a settings way back beside a title', NARROW, (to) => back(to, 'Seção')],
];

const setWidth = (width: number): void => {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  fireEvent(window, new Event('resize'));
};

/** Through the prototype, as in the tests of AlertDialog: the flakiness lint reads `.focus()` as a race. */
const focusOn = (element: HTMLElement): void => act(() => HTMLElement.prototype.focus.call(element));

beforeEach(() => {
  vi.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('Link (native) above the navigator', () => {
  it.each(['text', 'button'] as const)('opens an external address through the system, as a %s', (appearance) => {
    render(under(above, <Link to={HELP} external appearance={appearance}>Ajuda</Link>));
    fireEvent.click(screen.getByRole('link', { name: 'Ajuda' }));
    expect(Linking.openURL).toHaveBeenCalledExactlyOnceWith(HELP);
  });

  it('still hands the address to the opener the host bound', () => {
    const openExternal = vi.fn();
    render(under({ ...above, openExternal }, <Link to={HELP} external>Ajuda</Link>));
    fireEvent.click(screen.getByRole('link', { name: 'Ajuda' }));
    expect(openExternal).toHaveBeenCalledExactlyOnceWith(HELP);
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it('changes `external` both ways with no error from React', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const link = (external: boolean) => under(working, <Link to={external ? HELP : '/ajuda'} external={external}>Ajuda</Link>);
    const { rerender } = render(link(true));
    rerender(link(false));
    expect(screen.getByRole('link')).toHaveAttribute('href', '/base/ajuda');
    rerender(link(true));
    expect(screen.getByRole('link')).toHaveAttribute('href', HELP);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe('the native parts that take an address, above the navigator', () => {
  it.each(PARTS)('%s draws an address outside the app', (_part, width, draw) => {
    setWidth(width);
    render(under(above, draw(HELP)));
    expect(screen.getAllByRole('link', { name: /Ajuda/ })).toHaveLength(1);
  });

  it.each(PARTS)('%s changes between an outside address and a path with no error from React', (_part, width, draw) => {
    setWidth(width);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(under(working, draw(HELP)));
    rerender(under(working, draw('/ajuda')));
    rerender(under(working, draw(HELP)));
    expect(screen.getAllByRole('link', { name: /Ajuda/ })).toHaveLength(1);
    expect(errors).not.toHaveBeenCalled();
  });

  it('a trail that hides an outside address in its menu opens it from there', () => {
    render(under(above, trail(HELP)));
    fireEvent.click(screen.getByRole('button', { name: copy.showMore }));
    fireEvent.click(screen.getByText('Ajuda'));
    expect(Linking.openURL).toHaveBeenCalledExactlyOnceWith(HELP);
  });

  it('a trail that hides an outside address and a path of the app opens each in its place', () => {
    const navigate = vi.fn();
    render(under({ ...working, useNavigate: () => navigate }, trail('/loja')));
    fireEvent.click(screen.getByRole('button', { name: copy.showMore }));
    fireEvent.click(screen.getByText('Loja'));
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/loja');
    fireEvent.click(screen.getByRole('button', { name: copy.showMore }));
    fireEvent.click(screen.getByText('Ajuda'));
    expect(Linking.openURL).toHaveBeenCalledExactlyOnceWith(HELP);
  });
});

describe('the native parts that hold state, when their address changes', () => {
  it('a list card stays open', () => {
    const card = (href?: string) => under(working, <BaseListCard testId="card" title="Ajuda" href={href}>Detalhes</BaseListCard>);
    const { rerender } = render(card());
    const toggle = (): HTMLElement => screen.getByTestId('card-disclose');
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    rerender(card('/ajuda'));
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    const row = screen.getByTestId('card');
    rerender(card(HELP));
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('card')).toBe(row);
  });

  it("a trail's menu stays open", () => {
    const { rerender } = render(under(working, trail(HELP)));
    fireEvent.click(screen.getByRole('button', { name: copy.showMore }));
    rerender(under(working, trail('/loja')));
    expect(screen.getByText('Loja')).toBeInTheDocument();
  });
});

/** The parts and the `Link` itself. */
const EVERY: typeof PARTS = [
  ['a text link', WIDE, (to) => <Link to={to} external={to.startsWith(HELP)}>Ajuda</Link>],
  ['a button link', WIDE, (to) => <Link to={to} external={to.startsWith(HELP)} appearance="button">Ajuda</Link>],
  ...PARTS,
];

describe('the focus, when an address moves between the app and the outside', () => {
  const link = (): HTMLElement => screen.getByRole('link', { name: /Ajuda/ });

  it.each(EVERY)('%s keeps it, both ways', async (_part, width, draw) => {
    setWidth(width);
    const { rerender } = render(under(working, draw('/ajuda')));
    focusOn(link());
    await waitFor(() => expect(link()).toHaveFocus());
    rerender(under(working, draw(HELP)));
    await waitFor(() => expect(link()).toHaveFocus());
    rerender(under(working, draw('/ajuda')));
    await waitFor(() => expect(link()).toHaveFocus());
  });

  it.each(EVERY)('%s takes none it did not have', async (_part, width, draw) => {
    setWidth(width);
    const { rerender } = render(under(working, draw('/ajuda')));
    await waitFor(() => expect(document.body).toHaveFocus());
    rerender(under(working, draw(HELP)));
    await waitFor(() => expect(document.body).toHaveFocus());
    rerender(under(working, draw('/ajuda')));
    await waitFor(() => expect(document.body).toHaveFocus());
  });

  it('stays with what took it as the link changed', async () => {
    const changed = (external: boolean) => under(working, (
      <>
        {external ? <input autoFocus aria-label="Busca" /> : null}
        <Link to={external ? HELP : '/ajuda'} external={external}>Ajuda</Link>
      </>
    ));
    const { rerender } = render(changed(false));
    focusOn(link());
    await waitFor(() => expect(link()).toHaveFocus());
    rerender(changed(true));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Busca' })).toHaveFocus());
  });
});

describe('the element, when an address moves between the app and the outside', () => {
  const link = (): HTMLElement => screen.getByRole('link', { name: /Ajuda/ });

  it.each(EVERY)('%s stays the same under the real router, with no error from React', (_part, width, draw) => {
    setWidth(width);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const tree = (to: string) => <React.StrictMode><MemoryRouter>{under(routed, draw(to))}</MemoryRouter></React.StrictMode>;
    const { rerender } = render(tree('/ajuda'));
    const first = link();
    for (const to of [HELP, '/ajuda', HELP, '/ajuda']) {
      rerender(tree(to));
      expect(link()).toBe(first);
    }
    expect(errors).not.toHaveBeenCalled();
  });

  it.each(EVERY)('%s draws above the real router, again and again, with no error from React', (_part, width, draw) => {
    setWidth(width);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const tree = (to: string) => <React.StrictMode>{under(routed, draw(to))}</React.StrictMode>;
    const { rerender } = render(tree(HELP));
    const first = link();
    rerender(tree(`${HELP}?p=2`));
    expect(link()).toBe(first);
    expect(errors).not.toHaveBeenCalled();
  });

  it.each(EVERY)('%s takes the focus back from a dialog that was open over it', async (_part, width, draw) => {
    setWidth(width);
    const tree = (to: string, open: boolean) => under(working, (
      <>
        {draw(to)}
        <Dialog open={open} onClose={() => {}} title="Aviso" dataTestId="over">corpo</Dialog>
      </>
    ));
    const { rerender } = render(tree('/ajuda', false));
    const first = link();
    focusOn(first);
    rerender(tree('/ajuda', true));
    await waitFor(() => expect(first).not.toHaveFocus());
    rerender(tree(HELP, true));
    rerender(tree(HELP, false));
    await waitFor(() => expect(link()).toHaveFocus());
    expect(link()).toBe(first);
  });
});
