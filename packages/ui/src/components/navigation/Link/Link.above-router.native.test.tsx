/**
 * The native half of `Link.above-router.test.tsx`: where the provider is above
 * the navigator, whatever opens an address outside the app calls none of the
 * navigator's hooks. That is the `Link` and each part that moves the same way.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Linking } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { NavigationBinding } from './Link.base';
import { Link } from './Link.native';
import { NavigationProvider } from './navigation-context';
import { PT_BR_DATA_VIEWS_COPY } from '../../../pt-BR.data-display';
import { UiProvider } from '../../../provider/UiProvider.native';
import { BaseListCard } from '../../data-display/DataViews/base-list-card.native';
import { DataViewsCopyProvider } from '../../data-display/DataViews/data-views-copy-context';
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

const under = (binding: NavigationBinding, part: React.ReactNode): React.JSX.Element => (
  <UiProvider>
    <NavigationProvider binding={binding}>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{part}</DataViewsCopyProvider>
    </NavigationProvider>
  </UiProvider>
);

const copy = { showMore: 'Mostrar mais', moreItems: 'Mais itens' };
/** Each part that takes an address, drawn with `to` as that address. */
const PARTS: readonly (readonly [string, (to: string) => React.JSX.Element])[] = [
  ['a menu row', (to) => <NavigationMenu items={[{ id: 'help', label: 'Ajuda', href: to }]} />],
  ['a settings chip', (to) => <SettingsSectionChips items={[{ id: 'help', label: 'Ajuda', href: to }]} ariaLabel="Seções" testIdPrefix="s" />],
  ['a settings row', (to) => <SettingsLayout groups={[{ id: 'g', label: 'Loja', items: [{ id: 'help', label: 'Ajuda', href: to }] }]} testIdPrefix="s" />],
  ['a crumb', (to) => <Breadcrumbs copy={copy} items={[{ label: 'Ajuda', href: to }, { label: 'Aqui' }]} />],
  ['a list card', (to) => <BaseListCard testId="card" title="Ajuda" href={to} />],
];

const setWidth = (width: number): void => {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  fireEvent(window, new Event('resize'));
};

beforeEach(() => {
  // Wide enough for the settings rail, whose rows are links.
  setWidth(1280);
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
  it.each(PARTS)('%s draws an address outside the app', (_part, draw) => {
    render(under(above, draw(HELP)));
    expect(screen.getAllByRole('link', { name: /Ajuda/ })).toHaveLength(1);
  });

  it.each(PARTS)('%s changes between an outside address and a path with no error from React', (_part, draw) => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(under(working, draw(HELP)));
    rerender(under(working, draw('/ajuda')));
    rerender(under(working, draw(HELP)));
    expect(screen.getAllByRole('link', { name: /Ajuda/ })).toHaveLength(1);
    expect(errors).not.toHaveBeenCalled();
  });

  it('a settings way back draws an address outside the app', () => {
    setWidth(390);
    render(
      under(above, <SettingsLayout groups={[{ id: 'g', label: 'Loja', items: [{ id: 'a', label: 'A' }] }]} activeId="a" navVariant="drilldown" indexHref={HELP} backLabel="Voltar" testIdPrefix="s" />),
    );
    expect(screen.getByTestId('s-back')).toHaveAttribute('href', HELP);
  });

  it('a trail that hides an outside address in its menu opens it from there', () => {
    const items = [{ label: 'Início' }, { label: 'Ajuda', href: HELP }, { label: 'C' }, { label: 'D' }, { label: 'E' }];
    render(under(above, <Breadcrumbs copy={copy} items={items} maxItems={3} />));
    fireEvent.click(screen.getByRole('button', { name: copy.showMore }));
    fireEvent.click(screen.getByText('Ajuda'));
    expect(Linking.openURL).toHaveBeenCalledExactlyOnceWith(HELP);
  });
});
