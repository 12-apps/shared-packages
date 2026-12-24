/**
 * What the native settings shell draws, says and does, on both sides of its
 * breakpoint. `Pressable` is recorded: jsdom never holds one down, so its
 * pressed look is read from its style function.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { SettingsLayout as EntryLayout } from './index.native';
import type { SettingsNavGroup } from './SettingsLayout.base';
import { SettingsLayout } from './SettingsLayout.native';
import { BESIDE_WORD, rowInk, rowStyle } from './SettingsLayout.shell.native';
import type { SettingsLayoutProps } from './SettingsLayout.types.native';
import { Icon } from '../../../icons/Icon.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { inkOn, pageGrounds } from '../../../tokens/hold-contrast';
import { tintOf } from '../../../tokens/declared-role';
import { createUiTheme } from '../../../tokens/theme';
import { NavigationProvider } from '../../navigation/Link/navigation-context';

type StyleOf = (state: { pressed: boolean }) => ReactNative.StyleProp<ReactNative.ViewStyle>;
const { pressables, scrolls } = vi.hoisted(() => ({
  pressables: [] as Record<string, unknown>[],
  scrolls: [] as Record<string, unknown>[],
}));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const recorded = (name: 'Pressable' | 'ScrollView', into: Record<string, unknown>[]) =>
    React.forwardRef<unknown, Record<string, unknown>>(function Recorded(props, ref) {
      into.push(props);
      return React.createElement(actual[name] as React.ElementType, { ...props, ref });
    });
  return { ...actual, Pressable: recorded('Pressable', pressables), ScrollView: recorded('ScrollView', scrolls) };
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

const groups = (): SettingsNavGroup[] => [
  {
    id: 'store',
    label: 'Loja',
    description: 'O que o cliente vê.',
    items: [
      { id: 'profile', label: 'Perfil e marca', status: 'ok', statusLabel: 'Ligado' },
      {
        id: 'contact',
        label: 'Contato',
        keywords: ['telefone'],
        status: 'attention',
        statusText: 'Pendente',
        statusLabel: 'Pendente: falta o telefone',
      },
      { id: 'orders', label: 'Pedidos', inert: true, status: 'off', statusLabel: 'Desligado' },
    ],
  },
  { id: 'money', label: 'Dinheiro', items: [{ id: 'payments', label: 'Pagamentos', href: '/config/payments' }] },
];
const chips = () => [
  { id: 'profile', label: 'Perfil e marca', href: '/config/profile' },
  { id: 'hours', label: 'Horários', href: '/config/hours' },
];

const WIDE = 1280;
const NARROW = 390;
const window = vi.spyOn(ReactNative, 'useWindowDimensions');
const resize = (width: number): void => {
  window.mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });
};

/** An open screen that holds what was typed in it, and says when it is mounted again. */
const mounted = vi.fn();
function Screen(): React.JSX.Element {
  React.useEffect(() => void mounted(), []);
  return <ReactNative.TextInput testID="field" defaultValue="" />;
}

const tree = (props: Partial<SettingsLayoutProps> = {}, mode: 'light' | 'dark' = 'light') => (
  <UiProvider theme={createUiTheme({ mode })}>
    <NavigationProvider binding={binding}>
      <SettingsLayout title="Configuração" groups={groups()} activeItemId="profile" testIdPrefix="s" {...props}>
        <Screen />
      </SettingsLayout>
    </NavigationProvider>
  </UiProvider>
);
const draw = (width: number, props?: Partial<SettingsLayoutProps>, mode?: 'light' | 'dark') => {
  resize(width);
  return render(tree(props, mode));
};

const css = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};
const at = (id: string): HTMLElement => screen.getByTestId(`s-${id}`);
const missing = (id: string): boolean => screen.queryAllByTestId(`s-${id}`).length === 0;
/**
 * Only the asked-for properties: jsdom's whole declaration cannot be printed
 * when it differs. A font's are read from the element itself, since jsdom lets
 * react-native-web's `font` reset win over them.
 */
const drawn = (element: Element, wanted: Partial<CSSStyleDeclaration>) => {
  const all = getComputedStyle(element);
  const own = (element as HTMLElement).style;
  const read = (key: string) => (key.startsWith('font') ? own : all)[key as keyof CSSStyleDeclaration];
  return Object.fromEntries(Object.keys(wanted).map((key) => [key, read(key)]));
};
const expectDrawn = (element: Element, wanted: Partial<CSSStyleDeclaration>): void =>
  expect(drawn(element, wanted)).toEqual(wanted);
// eslint-disable-next-line test-flakiness/no-focus-check -- this gives the focus, it asserts none
const focus = (id: string): void => act(() => at(id).focus());
const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(at(id));
/** The look a pressable is given, held down or not, at its last render. */
const look = (id: string, pressed = false): ReactNative.ViewStyle => {
  const props = pressables.filter(({ testID }) => testID === `s-${id}`).at(-1);
  if (props === undefined) throw new Error(`no pressable ${id}`);
  return ReactNative.StyleSheet.flatten((props.style as StyleOf)({ pressed }));
};
/** How many lines a text may take before it is cut. */
const lines = (element: HTMLElement): string => element.style.getPropertyValue('-webkit-line-clamp');
const scroll = (id: string) => scrolls.filter(({ testID }) => testID === `s-${id}`).at(-1);
const field = (): HTMLInputElement => within(at('search')).getByRole('textbox');
const drilldown = { navVariant: 'drilldown', indexHref: '/config', backLabel: 'Voltar' } as const;

beforeEach(() => {
  for (const calls of [pressables, scrolls]) calls.length = 0;
  for (const mock of [navigate, openExternal, mounted]) mock.mockClear();
});

describe('SettingsLayout (native) contract', () => {
  it('is what the entry gives, and takes no linkComponent', () => {
    expect(EntryLayout).toBe(SettingsLayout);
    expect(SettingsLayout.displayName).toBe('SettingsLayout');
    expectTypeOf<SettingsLayoutProps>().not.toHaveProperty('linkComponent');
  });

  it('carries its variant and place on the root', () => {
    draw(WIDE, { ...drilldown, atIndex: true });
    expect(screen.getByTestId('s')).toHaveAttribute('data-nav-variant', 'drilldown');
    expect(screen.getByTestId('s')).toHaveAttribute('data-at-index', 'true');
  });

  it('defaults to a switcher named settings, off the index', () => {
    draw(WIDE, { testIdPrefix: undefined });
    expect(screen.getByTestId('settings')).toHaveAttribute('data-nav-variant', 'switcher');
    expect(screen.getByTestId('settings')).toHaveAttribute('data-at-index', 'false');
  });
});

describe('the shape follows the window, from the first frame', () => {
  it.each([
    ['md', 899, false],
    ['md', 900, true],
    ['lg', 1199, false],
    ['lg', 1200, true],
    [700, 699, false],
    [700, 700, true],
  ] as const)('breakpoint %s at %i has its own rail column: %s', (railBreakpoint, width, wide) => {
    draw(width, { railBreakpoint });
    expect(missing('toggle')).toBe(wide);
    expect(getComputedStyle(screen.getByTestId('s')).flexDirection).toBe(wide ? 'row' : 'column');
  });

  it.each(['switcher', 'drilldown'] as const)('%s puts the rail beside the panel when wide', (navVariant) => {
    draw(WIDE, { ...drilldown, navVariant, sectionChips: chips(), sectionTitle: 'Perfil' });
    expect(at('rail-body')).toBeVisible();
    expect(at('title')).toHaveTextContent('Configuração');
    expect(at('panel')).toBeVisible();
    for (const id of ['toggle', 'back', 'chips', 'section-header']) expect(missing(id)).toBe(true);
    expectDrawn(at('panel'), { flexGrow: '1', flexShrink: '1', minWidth: '0px' });
  });

  it('gives the narrow drilldown index to the list, with the panel mounted out of sight', () => {
    draw(NARROW, { ...drilldown, atIndex: true, sectionChips: chips() });
    expect(at('rail-body')).toBeVisible();
    expectDrawn(at('panel'), { display: 'none' });
    expect(screen.getByTestId('field')).toBeInTheDocument();
    for (const id of ['toggle', 'back', 'chips']) expect(missing(id)).toBe(true);
  });

  it('gives a narrow open section to the panel, under the way back and the strip', () => {
    draw(NARROW, { ...drilldown, sectionChips: chips() });
    expect(missing('rail')).toBe(true);
    expect(at('panel')).toBeVisible();
    expect(at('chip-profile')).toHaveAttribute('aria-current', 'page');
    expectDrawn(at('chips').parentElement!, { marginBottom: '8px' });
    expect(at('back').compareDocumentPosition(at('chips'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('draws no strip without chips, and no way back without an address', () => {
    draw(NARROW, { ...drilldown, indexHref: undefined, sectionTitle: 'Perfil' });
    for (const id of ['chips', 'back', 'section-header']) expect(missing(id)).toBe(true);
  });

  it.each([false, true])('keeps the open screen across the breakpoint (fillHeight %s)', (fillHeight) => {
    const props = { ...drilldown, fillHeight, sectionChips: chips() };
    const { rerender } = draw(NARROW, props);
    fireEvent.change(screen.getByTestId('field'), { target: { value: 'Padaria' } });
    for (const width of [WIDE, NARROW]) {
      resize(width);
      rerender(tree(props));
      expect(missing('rail')).toBe(width === NARROW);
      expect(missing('chips')).toBe(width === WIDE);
      expect(screen.getByTestId('field')).toHaveValue('Padaria');
    }
    expect(mounted).toHaveBeenCalledTimes(1);
  });

  it('keeps the search across the breakpoint', () => {
    const { rerender } = draw(WIDE);
    fireEvent.change(field(), { target: { value: 'telefone' } });
    resize(NARROW);
    rerender(tree());
    fireEvent.click(at('toggle'));
    expect(field()).toHaveValue('telefone');
    expect(missing('item-profile')).toBe(true);
  });
});

describe('the frame', () => {
  it('rules the rail off, 300 wide', () => {
    draw(WIDE);
    const { palette } = createUiTheme({ mode: 'light' });
    expect(at('rail')).toHaveAttribute('data-rail-variant', 'divided');
    expectDrawn(at('rail'), { width: '300px', borderRightWidth: '1px', paddingRight: '16px', flexShrink: '0' });
    expect(styleOf('rail').borderRightColor).toBe(css(palette.divider));
    expect(screen.getByTestId('s').style.gap).toBe('24px');
  });

  it.each(['light', 'dark'] as const)('draws the card on paper, in %s', (mode) => {
    draw(WIDE, { railVariant: 'card' }, mode);
    const { palette } = createUiTheme({ mode });
    expect(at('rail')).toHaveAttribute('data-rail-variant', 'card');
    expectDrawn(at('rail'), {
      width: '200px',
      borderTopWidth: '1px',
      borderTopLeftRadius: '14px',
      paddingTop: '16px',
      paddingLeft: '12px',
      alignSelf: 'flex-start',
    });
    expect(styleOf('rail').backgroundColor).toBe(css(palette.background.paper));
    expect(styleOf('rail').borderTopColor).toBe(css(palette.divider));
    expect(screen.getByTestId('s').style.gap).toBe('32px');
  });

  it('stacks with no frame when narrow, even as a card', () => {
    draw(NARROW, { railVariant: 'card' });
    expect(styleOf('rail').width).toBe('100%');
    expect(styleOf('rail').borderTopWidth).not.toBe('1px');
    expect(screen.getByTestId('s').style.gap).toBe('12px');
  });

  it('scrolls the rail and the panel by themselves with fillHeight, wide', () => {
    draw(WIDE, { fillHeight: true, railVariant: 'card' });
    expect(getComputedStyle(screen.getByTestId('s')).height).toBe('100%');
    expect(styleOf('rail').alignSelf).toBe('stretch');
    for (const id of ['rail', 'panel']) {
      expect(scroll(id)).toMatchObject({ scrollEnabled: true, keyboardShouldPersistTaps: 'handled' });
    }
    // The padding is the content's: on the scroll view itself it would cut what scrolls.
    expect(scroll('rail')?.contentContainerStyle).toMatchObject({ paddingHorizontal: 12, paddingVertical: 16 });
  });

  it('leaves the scroll to the page when narrow: as tall as its content, and still on a device', () => {
    const os = vi.spyOn(ReactNative.Platform, 'OS', 'get').mockReturnValue('android');
    draw(NARROW, { fillHeight: true });
    os.mockRestore();
    for (const id of ['rail', 'panel']) {
      expect(scroll(id)?.scrollEnabled).toBe(false);
      expectDrawn(at(id), { flexGrow: '0', flexShrink: '0' });
    }
    expect(getComputedStyle(screen.getByTestId('s')).height).not.toBe('100%');
  });

  it('keeps a narrow pane on in a browser, where one that is off takes the touches of the page', () => {
    draw(NARROW, { fillHeight: true });
    for (const id of ['rail', 'panel']) expect(scroll(id)?.scrollEnabled).toBe(true);
  });

  it('is no scroll view without fillHeight', () => {
    draw(WIDE);
    expect(scroll('rail')).toBeUndefined();
    expect(scroll('panel')).toBeUndefined();
  });
});

describe('the switcher', () => {
  it('folds the rail behind a disclosure that names the open section', () => {
    draw(NARROW);
    const toggle = screen.getByRole('button', { name: 'Configuração' });
    expect(toggle).toBe(at('toggle'));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('ConfiguraçãoPerfil e marca');
    expect(missing('title')).toBe(true);
    expect(missing('rail-body')).toBe(true);
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(at('rail-body')).toBeVisible();
    expect(getComputedStyle(toggle.lastElementChild!).transform).toBe('rotate(180deg)');
    expect(toggle.lastElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(lines(within(toggle).getByText('Perfil e marca'))).toBe('2');
    fireEvent.click(toggle);
    expect(missing('rail-body')).toBe(true);
    expect(getComputedStyle(toggle.lastElementChild!).transform).toBe('rotate(0deg)');
  });

  it.each(['contact', 'payments'])('folds again once %s is chosen', (id) => {
    draw(NARROW, { onSelectItem: vi.fn() });
    fireEvent.click(at('toggle'));
    fireEvent.click(at(`item-${id}`));
    expect(missing('rail-body')).toBe(true);
  });

  it.each(['light', 'dark'] as const)('is a 44 high outlined button, in %s', (mode) => {
    draw(NARROW, {}, mode);
    const { palette } = createUiTheme({ mode });
    expect(look('toggle')).toMatchObject({
      minHeight: 44,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginBottom: 8,
      borderWidth: 1,
      borderRadius: 6,
      borderColor: palette.divider,
    });
    expect(look('toggle', true).backgroundColor).toBe(palette.action.hover);
    expect(getComputedStyle(within(at('toggle')).getByText('Configuração')).color).toBe(css(palette.text.secondary));
    const open = within(at('toggle')).getByText('Perfil e marca');
    expectDrawn(open, { color: css(palette.text.primary), fontWeight: '600' });
    expect(look('toggle').outlineWidth).toBeUndefined();
    focus('toggle');
    expect(look('toggle')).toMatchObject({ outlineWidth: 2, outlineColor: palette.primary.main });
  });
});

describe('the title and the name', () => {
  it('is a heading, and names the navigation', () => {
    draw(WIDE);
    expect(screen.getByRole('heading', { level: 6, name: 'Configuração' })).toBe(at('title'));
    expect(screen.getByRole('navigation', { name: 'Configuração' })).toBe(at('rail'));
    expectDrawn(at('title'), { fontWeight: '700', marginBottom: '12px' });
  });

  it('draws a title that is a node as given, in no heading of its own', () => {
    draw(WIDE, { title: <ReactNative.Text testID="own">Loja</ReactNative.Text> });
    expect(within(at('title')).getByTestId('own')).toHaveTextContent('Loja');
    expect(screen.queryAllByRole('heading')).toHaveLength(0);
    expect(screen.getByRole('navigation', { name: 'Settings' })).toBe(at('rail'));
  });

  it('has none when none is given', () => {
    draw(WIDE, { title: undefined });
    expect(missing('title')).toBe(true);
  });
});

describe('the search', () => {
  it('filters by label and keyword, named by its placeholder', () => {
    draw(WIDE, { searchPlaceholder: 'Pesquisar' });
    expect(screen.getByRole('textbox', { name: 'Pesquisar' })).toBe(field());
    expect(field()).toHaveAttribute('placeholder', 'Pesquisar');
    fireEvent.change(field(), { target: { value: 'telefone' } });
    expect(at('item-contact')).toBeVisible();
    expect(missing('item-profile')).toBe(true);
    expect(missing('group-money')).toBe(true);
  });

  it('is a small field as wide as the rail, with its glass', () => {
    draw(WIDE);
    expect(at('search').querySelector('svg')).toBeVisible();
    expectDrawn(at('search').firstElementChild!, { width: '100%' });
    expect(getComputedStyle(field()).paddingTop).toBe('7.5px');
  });

  it('offers the way out of a term that matches nothing', () => {
    const onClear = vi.fn();
    draw(WIDE, {
      defaultQuery: 'zzzz',
      emptySearchLabel: 'Nada encontrado.',
      emptySearchAction: { label: 'Limpar a busca', onClear },
    });
    expect(field()).toHaveValue('zzzz');
    expect(at('empty')).toHaveTextContent('Nada encontrado.');
    expectDrawn(at('empty'), { paddingLeft: '8px', paddingTop: '16px' });
    const exit = screen.getByRole('button', { name: 'Limpar a busca' });
    expect(exit).toBe(at('empty-action'));
    expectDrawn(exit, { minHeight: '44px' });
    fireEvent.click(exit);
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(field()).toHaveValue('');
    expect(at('item-profile')).toBeVisible();
    expect(missing('empty')).toBe(true);
  });

  it('draws no exit it was not given', () => {
    draw(WIDE, { defaultQuery: 'zzzz' });
    expect(at('empty')).toBeVisible();
    expect(missing('empty-action')).toBe(true);
  });

  it('is absent, and filters nothing, when the area is not searchable', () => {
    draw(WIDE, { searchable: false });
    expect(missing('search')).toBe(true);
    expect(at('item-payments')).toBeVisible();
  });
});

describe('a group', () => {
  it('is its label, its description and a list', () => {
    draw(WIDE);
    const { palette } = createUiTheme({ mode: 'light' });
    const label = within(at('group-store')).getByText('Loja');
    expectDrawn(label, { textTransform: 'uppercase', fontWeight: '600', paddingLeft: '8px' });
    expect(getComputedStyle(label).color).toBe(css(palette.text.secondary));
    expect(parseFloat(getComputedStyle(label).letterSpacing)).toBeCloseTo(0.72);
    const description = within(at('group-store')).getByText('O que o cliente vê.');
    expectDrawn(description, { color: css(palette.text.secondary), marginTop: '2px', paddingLeft: '8px' });
    expect(within(at('group-store')).getAllByRole('listitem')).toHaveLength(3);
    expect(styleOf('group-store').marginBottom).toBe('16px');
  });

  it.each([
    [899, false],
    [900, true],
    [1200, false],
  ])('at %i wide the drilldown index has two columns: %s', (width, two) => {
    draw(width, { ...drilldown, railBreakpoint: 'lg', atIndex: true });
    const list = within(at('group-store')).getByRole('list');
    const [cell] = within(list).getAllByRole('listitem');
    expect(getComputedStyle(list).flexWrap === 'wrap').toBe(two);
    expect(getComputedStyle(list).marginLeft).toBe(two ? '-4px' : '0px');
    expect(getComputedStyle(cell!).width === '50%').toBe(two);
    expect(getComputedStyle(cell!).paddingLeft).toBe(two ? '4px' : '0px');
  });

  it('keeps one column off the index', () => {
    draw(1000, { railBreakpoint: 'lg' });
    fireEvent.click(at('toggle'));
    expect(getComputedStyle(within(at('group-store')).getByRole('list')).flexWrap).not.toBe('wrap');
  });
});

describe('a row', () => {
  it('calls back with its id, and moves nowhere', () => {
    const onSelectItem = vi.fn();
    draw(WIDE, { onSelectItem });
    fireEvent.click(screen.getByRole('button', { name: 'Contato Pendente: falta o telefone' }));
    expect(onSelectItem).toHaveBeenCalledExactlyOnceWith('contact');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('is a link by its href alone, moved by the host', () => {
    const onSelectItem = vi.fn();
    draw(WIDE, { onSelectItem });
    const link = screen.getByRole('link', { name: 'Pagamentos' });
    expect(link).toHaveAttribute('href', '/loja/config/payments');
    fireEvent.click(link);
    expect(navigate.mock.calls[0]?.[0]).toBe('/config/payments');
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(onSelectItem).not.toHaveBeenCalled();
  });

  it('opens no address a link may not', () => {
    // eslint-disable-next-line no-script-url -- the refused address is the subject
    draw(WIDE, { groups: [{ id: 'g', label: 'G', items: [{ id: 'bad', label: 'Mau', href: 'javascript:alert(1)' }] }] });
    fireEvent.click(at('item-bad'));
    expect(navigate).not.toHaveBeenCalled();
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('says which one is open, to a browser and to a device', () => {
    draw(WIDE);
    expect(at('item-profile')).toHaveAttribute('aria-current', 'page');
    expect(at('item-profile')).toHaveAttribute('aria-selected', 'true');
    expect(at('item-contact')).not.toHaveAttribute('aria-current');
  });

  it('is listed but is no control when inert, and its marker still speaks', () => {
    draw(WIDE);
    const row = at('item-orders');
    expect(row).toHaveAttribute('data-inert', 'true');
    expect(row).not.toHaveAttribute('role');
    expect(row).not.toHaveAttribute('aria-label');
    expect(within(row).getByRole('img', { name: 'Desligado' })).toBe(at('status-orders'));
  });

  it('is one element with one name on a device when inert', () => {
    const os = vi.spyOn(ReactNative.Platform, 'OS', 'get').mockReturnValue('ios');
    draw(WIDE);
    os.mockRestore();
    expect(at('item-orders')).toHaveAttribute('aria-label', 'Pedidos Desligado');
  });

  it('is never the open one when inert', () => {
    draw(WIDE, { activeItemId: 'orders' });
    expect(at('item-orders')).not.toHaveAttribute('aria-current');
    expect(styleOf('item-orders').backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  it('carries its marker, and the visible word only for attention', () => {
    draw(WIDE);
    expect(at('status-profile')).toHaveAttribute('data-status', 'ok');
    expect(at('status-text-contact')).toHaveTextContent('Pendente');
    expect(missing('status-text-profile')).toBe(true);
    expect(missing('status-payments')).toBe(true);
    // The row has the name: a labelled marker in it would be read a second time.
    expect(within(at('item-contact')).queryAllByRole('img')).toHaveLength(0);
  });

  it.each(['light', 'dark'] as const)('is inked and washed by the primary when open, in %s', (mode) => {
    draw(WIDE, {}, mode);
    const { palette } = createUiTheme({ mode });
    expect(look('item-profile').backgroundColor).toBe(alpha(tintOf(palette.primary), 0.12));
    expect(look('item-profile', true).backgroundColor).toBe(alpha(tintOf(palette.primary), 0.18));
    expect(look('item-contact').backgroundColor).toBeUndefined();
    expect(look('item-contact', true).backgroundColor).toBe(palette.action.hover);
    const open = screen.getByText('Perfil e marca');
    expectDrawn(open, { color: css(palette.primary[mode === 'dark' ? 'light' : 'dark']), fontWeight: '600' });
    const other = screen.getByText('Contato');
    expectDrawn(other, { color: css(palette.text.secondary), fontWeight: '500' });
  });

  it.each((['light', 'dark'] as const).flatMap((mode) => ['#0E9F6E', '#1565C0', '#D42B1F'].map((primary) => ({ mode, primary }))))(
    'holds a declared 7 while open, at rest and pressed, $mode, $primary',
    ({ mode, primary }) => {
      const theme = createUiTheme({ mode, contrast: { text: 7 }, palette: { primary } });
      for (const pressed of [false, true]) {
        const row = rowStyle(theme, { active: true, card: false, shape: { wide: true } as never, pressed, focused: false });
        for (const page of pageGrounds(theme)) {
          expect(exactSeen(rowInk(theme, true, false), inkOn(String(row.backgroundColor), page))).toBeGreaterThanOrEqual(7);
        }
      }
    },
  );

  it('shows its focus inside itself', () => {
    draw(WIDE);
    const { palette } = createUiTheme({ mode: 'light' });
    expect(look('item-contact').outlineWidth).toBeUndefined();
    focus('item-contact');
    expect(look('item-contact')).toMatchObject({
      outlineStyle: 'solid',
      outlineWidth: 2,
      outlineOffset: -2,
      outlineColor: palette.primary.main,
    });
    act(() => at('item-contact').blur());
    expect(look('item-contact').outlineWidth).toBeUndefined();
  });

  it('gives its label two lines, and what the marker leaves of the row', () => {
    draw(WIDE);
    const label = screen.getByText('Perfil e marca');
    expect(lines(label)).toBe('2');
    // The margin is what makes a row 44 high; shrinking is what keeps the marker in it.
    expectDrawn(label, { flexGrow: '1', flexShrink: '1', minWidth: '0px', marginTop: '4px', marginBottom: '4px' });
  });

  it('gives the word its own line when the whole label and the word do not fit on one', () => {
    draw(WIDE);
    const label = screen.getByText('Contato');
    expectDrawn(label.parentElement!, { flexWrap: 'wrap', alignItems: 'center', columnGap: '12px', flexGrow: '1', flexShrink: '1', minWidth: '0px' });
    expect(label.parentElement).toContainElement(at('status-text-contact'));
    // Its own text is what it asks for. It never shrinks, or a device would not wrap.
    expectDrawn(label, { flexBasis: 'auto', flexGrow: '1', flexShrink: '0' });
    // Read from the style: react-native-web caps a clamped text by itself, a device does not.
    expect(BESIDE_WORD.maxWidth).toBe('100%');
    expect(screen.getByText('Perfil e marca').parentElement).toBe(at('item-profile'));
  });

  it('gives a long word a second line, never past the row', () => {
    draw(WIDE);
    expect(lines(at('status-text-contact'))).toBe('2');
    expectDrawn(at('status-text-contact'), { maxWidth: '100%' });
  });

  it('is denser and darker on a card', () => {
    draw(WIDE, { railVariant: 'card' });
    const { palette } = createUiTheme({ mode: 'light' });
    expect(look('item-contact')).toMatchObject({ minHeight: 36, paddingVertical: 6 });
    expect(getComputedStyle(screen.getByText('Contato')).color).toBe(css(palette.text.primary));
  });

  it('is a touch target where the list is the page', () => {
    draw(NARROW, { ...drilldown, atIndex: true, railVariant: 'card' });
    expect(look('item-contact')).toMatchObject({ minHeight: 44, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 6 });
  });

  it('inks its icon like its label, and hides it from a reader', () => {
    const items = [{ id: 'a', label: 'A', icon: <Icon name="Search" /> }];
    draw(WIDE, { groups: [{ id: 'g', label: 'G', items }], activeItemId: 'a' });
    const icon = at('item-a').firstElementChild!;
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon.innerHTML).toContain(createUiTheme({ mode: 'light' }).palette.primary.dark);
  });
});

describe('the way back', () => {
  it('is a link to the index, with its word', () => {
    draw(NARROW, drilldown);
    const back = screen.getByRole('link', { name: 'Voltar' });
    expect(back).toHaveAttribute('href', '/loja/config');
    expect(back).toHaveTextContent('Voltar');
    expect(look('back')).toMatchObject({ minHeight: 44, alignSelf: 'flex-start' });
    expect(missing('section-header')).toBe(true);
    fireEvent.click(back);
    expect(navigate.mock.calls[0]?.[0]).toBe('/config');
  });

  it.each(['light', 'dark'] as const)('is a square beside the section title, in %s', (mode) => {
    draw(NARROW, { ...drilldown, sectionTitle: 'Perfil', sectionDescription: 'Nome e logo.' }, mode);
    const { palette } = createUiTheme({ mode });
    expect(look('back')).toMatchObject({ width: 44, height: 44, borderWidth: 1, borderRadius: 8, borderColor: palette.divider });
    expect(look('back', true).backgroundColor).toBe(palette.action.hover);
    expect(at('back')).toHaveAccessibleName('Voltar');
    expect(at('back')).toHaveTextContent('');
    const title = screen.getByRole('heading', { level: 2, name: 'Perfil' });
    expectDrawn(title, { fontSize: '16px', fontWeight: '600', color: css(palette.text.primary) });
    expect(parseFloat(title.style.lineHeight)).toBeCloseTo(20.8);
    const words = screen.getByText('Nome e logo.');
    expect([lines(title), lines(words)]).toEqual(['2', '2']);
    expectDrawn(title.parentElement!, { flexShrink: '1', minWidth: '0px' });
    expectDrawn(words, { fontSize: '13px', color: css(palette.text.secondary) });
    expect(styleOf('section-header').backgroundColor).toBe(css(palette.background.paper));
    expect(styleOf('section-header').borderBottomColor).toBe(css(palette.divider));
    expectDrawn(at('section-header'), { paddingTop: '12px', marginBottom: '8px', borderBottomWidth: '1px' });
    focus('back');
    expect(look('back').outlineWidth).toBe(2);
  });

  it.each([undefined, ''])('draws no line for a description of %j', (sectionDescription) => {
    draw(NARROW, { ...drilldown, sectionTitle: 'Perfil', sectionDescription });
    expect(screen.getByRole('heading', { level: 2 }).parentElement!.childElementCount).toBe(1);
  });
});
