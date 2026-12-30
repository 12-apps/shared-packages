/**
 * What the native section chips draw, say and do. Where the strip scrolls is
 * `SettingsSectionChips.scroll.native.test.tsx`. `Pressable` is recorded: jsdom
 * never holds one down, so its pressed look is read from its children function.
 */
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import type { SettingsNavItem } from './SettingsLayout.base';
import { chipTextStyle, statusWordStyle } from './SettingsLayout.look.native';
import type { SettingsSectionChipsProps } from './SettingsLayout.types.native';
import { SettingsSectionChips } from './SettingsSectionChips.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha, blend } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { NavigationProvider } from '../../navigation/Link/navigation-context';

interface Recorded {
  testID?: string;
  role?: string;
  children: (state: { pressed: boolean }) => React.ReactElement<{ style: StyleProp<ViewStyle> }>;
}
const pressables: Recorded[] = [];

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>(function Pressable(props, ref) {
    pressables.push(props as unknown as Recorded);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

const navigate = vi.fn();
const openExternal = vi.fn();
const binding = {
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
  useHref: (to: string) => `/loja${to}`,
  openExternal,
};

const everyStatus = (): SettingsNavItem[] => [
  { id: 'profile', label: 'Perfil', status: 'ok', statusLabel: 'Ligado' },
  { id: 'hours', label: 'Horários', status: 'off', statusLabel: 'Desligado' },
  { id: 'fiscal', label: 'Notas fiscais', status: 'new', statusLabel: 'Não visitado' },
  { id: 'address', label: 'Endereço', status: 'attention', statusText: 'Pendente', statusLabel: 'Pendente: falta o CNPJ' },
  { id: 'domain', label: 'Domínio', status: 'locked', statusLabel: 'Incluído no plano Pro' },
  { id: 'plain', label: 'Sem marca' },
];

const strip = (props: Partial<SettingsSectionChipsProps> = {}) => (
  <SettingsSectionChips items={everyStatus()} ariaLabel="Seções" testIdPrefix="s" {...props} />
);
/** No `NavigationProvider`: chips that only call back need none. */
const draw = (props: Partial<SettingsSectionChipsProps> = {}, mode: 'light' | 'dark' = 'light') =>
  render(<UiProvider theme={createUiTheme({ mode })}>{strip(props)}</UiProvider>);
const drawBound = (items: SettingsNavItem[], onSelectItem?: (id: string) => void) =>
  render(
    <UiProvider theme={createUiTheme({ mode: 'light' })}>
      <NavigationProvider binding={binding}>{strip({ items, onSelectItem })}</NavigationProvider>
    </UiProvider>,
  );

/** The pill as the chip draws it, held down or not. */
const ground = (testId: string, pressed: boolean) => {
  const { children } = pressables.find(({ testID }) => testID === testId)!;
  return StyleSheet.flatten(children({ pressed }).props.style).backgroundColor;
};
const roleGiven = (testId: string) => pressables.find(({ testID }) => testID === testId)?.role;
const css = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};
const chip = (id: string): HTMLElement => screen.getByTestId(`s-chip-${id}`);
const pill = (id: string): CSSStyleDeclaration => getComputedStyle(chip(id).firstElementChild!);

beforeEach(() => {
  pressables.length = 0;
  navigate.mockClear();
  openExternal.mockClear();
});

describe('SettingsSectionChips (native)', () => {
  it('takes no linkComponent', () => {
    expectTypeOf<SettingsSectionChipsProps>().not.toHaveProperty('linkComponent');
  });

  it('is a named navigation holding one chip an item, in order', () => {
    draw();
    expect(screen.getByRole('navigation', { name: 'Seções' })).toBe(screen.getByTestId('s-chips'));
    expect(screen.getAllByRole('button').map((el) => el.getAttribute('data-testid'))).toEqual(
      everyStatus().map(({ id }) => `s-chip-${id}`),
    );
  });

  it('names each chip once, by what its marker means and its label', () => {
    draw();
    expect(screen.getAllByRole('button').map((el) => el.getAttribute('aria-label'))).toEqual([
      'Ligado Perfil',
      'Desligado Horários',
      'Não visitado Notas fiscais',
      'Pendente: falta o CNPJ Endereço',
      'Incluído no plano Pro Domínio',
      'Sem marca',
    ]);
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });

  it('says the visible word when an attention item has no statusLabel', () => {
    draw({ items: [{ id: 'a', label: 'Endereço', status: 'attention', statusText: ' Pendente ' }] });
    expect(screen.getByRole('button', { name: 'Pendente Endereço' })).toBe(chip('a'));
  });

  it('draws each status beside its label, and the word for attention only', () => {
    draw({ items: everyStatus().map((item) => ({ ...item, statusText: 'Pendente' })) });
    for (const { id, status } of everyStatus().filter((item) => item.status)) {
      expect(screen.getByTestId(`s-chip-status-${id}`)).toHaveAttribute('data-status', status);
    }
    expect(screen.getAllByTestId(/^s-chip-status-(?!text)/)).toHaveLength(5);
    expect(screen.getAllByText('Pendente')).toEqual([screen.getByTestId('s-chip-status-text-address')]);
    expect(screen.getByText('·')).toBeInTheDocument();
  });

  it('marks the open chip as current for a browser and selected for a device', () => {
    draw({ activeItemId: 'hours' });
    expect(chip('hours')).toHaveAttribute('aria-current', 'page');
    expect(chip('hours')).toHaveAttribute('aria-selected', 'true');
    expect(chip('profile')).not.toHaveAttribute('aria-current');
    expect(chip('profile')).toHaveAttribute('aria-selected', 'false');
  });

  it('draws a 34px pill inside a 44px touch target', () => {
    draw();
    expect(getComputedStyle(chip('profile')).minHeight).toBe('44px');
    expect(pill('profile').minHeight).toBe('34px');
  });

  it('spaces the chips in one row, and keeps a browser focus ring inside the strip', () => {
    draw();
    const row = getComputedStyle(screen.getByTestId('s-chips').firstElementChild!);
    expect(row.flexDirection).toBe('row');
    expect([row.gap, row.paddingLeft, row.paddingRight]).toEqual(['6px', '2px', '6px']);
    expect(getComputedStyle(chip('profile')).outlineOffset).toBe('-2px');
  });

  it.each(['light', 'dark'] as const)('tones the open, the attention and the other chips (%s)', (mode) => {
    draw({ activeItemId: 'hours' }, mode);
    const { palette } = createUiTheme({ mode });
    const ink = (label: string): string => getComputedStyle(screen.getByText(label)).color;
    const soft = blend(palette.background.paper, palette.warning.main, 0.08);
    expect(pill('hours').backgroundColor).toBe(css(alpha(palette.primary.main, 0.12)));
    expect(pill('hours').borderTopColor).toBe(css(alpha(palette.primary.main, 0.4)));
    expect(pill('address').backgroundColor).toBe(css(soft));
    expect(pill('address').borderTopColor).toBe(css(alpha(palette.warning.main, 0.5)));
    expect(pill('profile').borderTopColor).toBe(css(palette.divider));
    expect(ink('Horários')).toBe(css(palette.primary[mode === 'dark' ? 'light' : 'dark']));
    expect(ink('Perfil')).toBe(css(palette.text.secondary));
    expect([true, false].map((active) => chipTextStyle(createUiTheme({ mode }), active).fontWeight)).toEqual(['700', '500']);
    expect(chipTextStyle(createUiTheme({ mode }), true).letterSpacing).toBe(0);
  });

  it.each(['light', 'dark'] as const)('tones a down chip red, with its word and its full name (%s)', (mode) => {
    const down: SettingsNavItem = {
      id: 'domains',
      label: 'Domínios',
      status: 'down',
      statusText: 'Parou',
      statusLabel: 'Parou: o domínio não responde',
    };
    draw({ items: [...everyStatus().slice(0, 1), down] }, mode);
    const { palette } = createUiTheme({ mode });
    expect(pill('domains').backgroundColor).toBe(css(blend(palette.background.paper, palette.danger.main, 0.08)));
    expect(pill('domains').borderTopColor).toBe(css(alpha(palette.danger.main, 0.5)));
    expect(screen.getByRole('button', { name: 'Parou: o domínio não responde Domínios' })).toBe(chip('domains'));
    expect(screen.getByTestId('s-chip-status-domains')).toHaveAttribute('data-status', 'down');
    const mark = getComputedStyle(screen.getByTestId('s-chip-status-domains').firstElementChild!);
    expect([mark.width, mark.backgroundColor]).toEqual(['10px', css(palette.danger.main)]);
    const word = screen.getByTestId('s-chip-status-text-domains');
    expect(word).toHaveTextContent(/^Parou$/);
    const theme = createUiTheme({ mode });
    const red = css(String(statusWordStyle(theme, 'error').color));
    expect(red).not.toBe(css(String(statusWordStyle(theme, 'warning').color)));
    expect(getComputedStyle(word).color).toBe(red);
  });

  it('washes a chip while it is pressed', () => {
    draw();
    expect(ground('s-chip-profile', false)).toBe('transparent');
    expect(ground('s-chip-profile', true)).toBe(createUiTheme({ mode: 'light' }).palette.action.hover);
  });

  it('calls onSelectItem with the id of a chip with no href', () => {
    const onSelectItem = vi.fn();
    draw({ onSelectItem });
    fireEvent.click(chip('address'));
    expect(onSelectItem.mock.calls).toEqual([['address']]);
  });
});

describe('SettingsSectionChips links (native)', () => {
  it('moves through the bound navigator, with no linkComponent and no onSelectItem call', () => {
    const onSelectItem = vi.fn();
    drawBound([{ id: 'a', label: 'Endereço', href: '/endereco' }], onSelectItem);
    const link = screen.getByRole('link', { name: 'Endereço' });
    expect(link).toHaveAttribute('href', '/loja/endereco');
    // An anchor is a link by itself; a device has only the role.
    expect(roleGiven('s-chip-a')).toBe('link');
    const click = createEvent.click(link);
    fireEvent(link, click);
    expect(navigate).toHaveBeenCalledWith('/endereco');
    expect(click.defaultPrevented).toBe(true);
    expect(onSelectItem).not.toHaveBeenCalled();
  });

  it('leaves a modified click to the browser', () => {
    drawBound([{ id: 'a', label: 'Endereço', href: '/endereco' }]);
    // The link stays the browser's to follow, which jsdom cannot do and logs.
    const click = createEvent.click(chip('a'), { ctrlKey: true });
    fireEvent(chip('a'), click);
    expect(click.defaultPrevented).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('opens an outside address with the host opener', () => {
    drawBound([{ id: 'a', label: 'Ajuda', href: 'https://ajuda.example/x' }]);
    expect(chip('a')).toHaveAttribute('href', 'https://ajuda.example/x');
    const click = createEvent.click(chip('a'));
    fireEvent(chip('a'), click);
    expect(click.defaultPrevented).toBe(true);
    expect(openExternal).toHaveBeenCalledWith('https://ajuda.example/x');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('is inert for an address a link may not open', () => {
    drawBound([{ id: 'a', label: 'Ruim', href: 'javascript:alert(1)' }]);
    expect(chip('a')).toHaveAttribute('aria-disabled', 'true');
    expect(chip('a')).not.toHaveAttribute('href');
    fireEvent.click(chip('a'));
    expect([navigate, openExternal].some((fn) => fn.mock.calls.length > 0)).toBe(false);
  });
});
