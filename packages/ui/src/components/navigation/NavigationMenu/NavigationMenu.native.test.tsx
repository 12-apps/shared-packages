import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Linking, Platform, Text, type View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NavigationMenu } from './NavigationMenu.native';
import type { NavigationMenuItem, NavigationMenuProps } from './NavigationMenu.types.native';
import { Icon } from '../../../icons/Icon.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha, blend, getContrastRatio } from '../../../tokens/color';
import { ATTENTION_INK } from '../../../tokens/ink.core';
import { createUiTheme } from '../../../tokens/theme';
import type { NavigationBinding } from '../Link/Link.types.native';
import { NavigationProvider } from '../Link/navigation-context';

const theme = createUiTheme({ mode: 'light' });
const night = createUiTheme({ mode: 'dark' });
const { palette } = theme;

const ICON = <Icon name="Home" size={24} testID="home-icon" />;
const SUBMENU: NavigationMenuItem = {
  id: 'reports',
  label: 'Relatórios',
  children: [
    { id: 'sales', label: 'Vendas' },
    { id: 'more', label: 'Mais', children: [{ id: 'taxes', label: 'Impostos' }] },
  ],
};
const HOME: NavigationMenuItem = { id: 'home', label: 'Início', icon: ICON };

/** Two sections of a `mega` menu. */
const SECTIONS: NavigationMenuItem[] = [
  { id: 'store', label: 'Loja', children: [{ id: 'products', label: 'Produtos', description: 'O que você vende' }] },
  { id: 'money', label: 'Dinheiro', children: [SUBMENU] },
];

function draw(items: NavigationMenuItem[], props: Partial<NavigationMenuProps> = {}) {
  const navigate = vi.fn();
  const binding: NavigationBinding = {
    useNavigate: () => navigate,
    useLocation: () => ({ pathname: '/', search: '', hash: '' }),
    useParams: () => ({}),
    useHref: (to) => `/base${to}`,
  };
  const menu = (nextItems: NavigationMenuItem[], nextProps: Partial<NavigationMenuProps> = {}) => (
    <NavigationProvider binding={binding}>
      <NavigationMenu items={nextItems} {...nextProps} />
    </NavigationProvider>
  );
  const { rerender } = render(menu(items, props));
  return {
    navigate,
    again: (nextItems: NavigationMenuItem[], nextProps?: Partial<NavigationMenuProps>) => rerender(menu(nextItems, nextProps)),
  };
}

const root = (): HTMLElement => screen.getByTestId('navigation-menu');
const row = (id: string): HTMLElement => screen.getByTestId(`navigation-menu-item-${id}`);
const styleOf = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);
/** A colour as the DOM writes it, for comparing with a computed one. */
const asCss = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};
const hex = (css: string): string =>
  `#${css.match(/\d+/g)!.slice(0, 3).map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
/** A mouse press on `element`, and whether the browser was left to do its own work with it. */
const click = (element: HTMLElement, init: MouseEventInit = {}): boolean => {
  const event = createEvent.click(element, init);
  // jsdom cannot move to another page, and says so on the console: the check comes first, then the click ends here.
  let left = false;
  const stop = (caught: Event): void => {
    left = !caught.defaultPrevented;
    caught.preventDefault();
  };
  // The press stops at React's root, so that is where it is caught.
  const page = element.closest('body > *')!;
  page.addEventListener('click', stop);
  fireEvent(element, event);
  page.removeEventListener('click', stop);
  return left;
};
const onDevice = () => vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
const settle = async (): Promise<void> => {
  await act(async () => undefined);
};

const watched = new Map<Element, ResizeObserverCallback>();
class LayoutObserver {
  constructor(private readonly notify: ResizeObserverCallback) {}
  observe(element: Element): void {
    watched.set(element, this.notify);
  }
  unobserve(element: Element): void {
    watched.delete(element);
  }
  disconnect(): void {}
}
/** Gives everything under `scope` that asks for its layout a width, as a device's layout pass does. */
async function layOut(scope: HTMLElement, width: number): Promise<void> {
  await act(async () => {
    for (const [element, notify] of watched) {
      if (!scope.contains(element)) continue;
      Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
      Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 40 });
      notify([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    }
    await new Promise((resolve) => { setTimeout(resolve, 0); });
  });
}

beforeEach(() => {
  watched.clear();
  vi.stubGlobal('ResizeObserver', LayoutObserver);
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('NavigationMenu (native): the box', () => {
  it('is a column 280 wide, as tall as its place, with every item in one list', () => {
    draw([HOME, SUBMENU]);
    expect(styleOf(root())).toMatchObject({ width: '280px', height: '100%', maxWidth: '100%' });
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(2);
  });

  it('takes the width of its place as a bar, and puts the items side by side', () => {
    draw([HOME, SUBMENU], { variant: 'horizontal' });
    expect(styleOf(root()).width).toBe('100%');
    expect(styleOf(screen.getByRole('list')).flexDirection).toBe('row');
  });

  it('takes a test id, a ref, a style over its own and the props of a view', () => {
    const ref = React.createRef<View>();
    render(<NavigationMenu ref={ref} items={[HOME]} dataTestId="rail" style={{ width: 240 }} aria-label="Principal" color="success" />);
    const box = screen.getByTestId('rail');
    expect(ref.current).toBe(box);
    expect(styleOf(box).width).toBe('240px');
    expect(box).toHaveAttribute('aria-label', 'Principal');
    expect(box).not.toHaveAttribute('color');
  });

  it('keeps its defaults when a prop is undefined', () => {
    draw([HOME], { variant: undefined, size: undefined, minimal: undefined });
    expect(styleOf(root()).width).toBe('280px');
  });

  it('draws paper and a shadow, and neither when minimal', () => {
    const { again } = draw([HOME]);
    expect(styleOf(root().firstElementChild!).backgroundColor).toBe(asCss(palette.background.paper));
    expect(root().style.boxShadow).not.toBe('');
    again([HOME], { minimal: true });
    expect(styleOf(root().firstElementChild!).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(root().style.boxShadow).toBe('');
  });

  it('parts the items with a rule before each but the first', () => {
    const { again } = draw([HOME, SUBMENU, { id: 'help', label: 'Ajuda' }], { showDividers: true });
    const rules = () => screen.getAllByRole('listitem').map((entry) => entry.children.length - 1);
    expect(rules()).toEqual([0, 1, 1]);
    again([HOME, SUBMENU, { id: 'help', label: 'Ajuda' }]);
    expect(rules()).toEqual([0, 0, 0]);
  });

  it('draws the rule upright in a bar', () => {
    draw([HOME, SUBMENU], { variant: 'horizontal', showDividers: true });
    expect(styleOf(screen.getAllByRole('listitem')[1]!.firstElementChild!)).toMatchObject({ width: '1px', alignSelf: 'stretch' });
  });

  it('writes a bare word given as the logo or the end content in the text ink', () => {
    render(
      <UiProvider theme={night}>
        <NavigationMenu items={[HOME]} logo="Mercado" endContent="Sair" />
      </UiProvider>,
    );
    for (const word of ['Mercado', 'Sair']) expect(styleOf(screen.getByText(word)).color).toBe(asCss(night.palette.text.primary));
  });

  it('has a logo in the column and the mega menu, and an end panel in the column and the bar', () => {
    const slots = { logo: <Text>logo</Text>, endContent: <Text>fim</Text> };
    const { again } = draw([HOME], slots);
    const drawn = () => [screen.queryByText('logo') !== null, screen.queryByText('fim') !== null];
    expect(drawn()).toEqual([true, true]);
    again([HOME], { ...slots, variant: 'horizontal' });
    expect(drawn()).toEqual([false, true]);
    again(SECTIONS, { ...slots, variant: 'mega' });
    expect(drawn()).toEqual([true, false]);
  });
});

describe('NavigationMenu (native): a row', () => {
  it('is a button at least 44 tall that runs its onClick', () => {
    const onClick = vi.fn();
    draw([{ ...HOME, onClick }]);
    expect(row('home')).toHaveAttribute('role', 'button');
    expect(Number.parseFloat(styleOf(row('home')).minHeight)).toBeGreaterThanOrEqual(44);
    fireEvent.click(row('home'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['sm', '8px', '12px', '0.85', '14px'],
    ['md', '8px', '16px', '1', '16px'],
    ['lg', '16px', '20px', '1.15', '20px'],
    ['xl', '8px', '16px', '1', '16px'],
  ] as const)('is drawn at %s', (size, paddingTop, paddingLeft, scale, type) => {
    draw([HOME], { size });
    expect(styleOf(row('home'))).toMatchObject({ paddingTop, paddingLeft });
    expect(styleOf(row('home').firstElementChild!).transform).toBe(`scale(${scale})`);
    expect(screen.getByText('Início').style.fontSize).toBe(type);
  });

  it('says it is the open page, in its ink, its ground and its weight', () => {
    draw([{ ...HOME, active: true }, { id: 'orders', label: 'Pedidos', href: '/orders', active: true }, { id: 'help', label: 'Ajuda' }]);
    expect(row('home')).toHaveAttribute('aria-current', 'true');
    expect(row('orders')).toHaveAttribute('aria-current', 'page');
    expect(row('help')).not.toHaveAttribute('aria-current');
    // react-native-web writes two decimals of the 0.125.
    expect(styleOf(row('home')).backgroundColor).toBe(asCss(alpha(palette.primary.main, 0.13)));
    expect(screen.getByText('Início').style.fontWeight).toBe('600');
    expect(screen.getByText('Ajuda').style.fontWeight).toBe('400');
    expect(styleOf(screen.getByTestId('home-icon')).color).not.toBe(styleOf(screen.getByText('Ajuda')).color);
  });

  it.each([['light', theme], ['dark', night]] as const)('reads at 4.5:1 or more while active, in %s', (_mode, scheme) => {
    render(
      <UiProvider theme={scheme}>
        <NavigationMenu items={[{ ...HOME, active: true, badge: 3 }]} />
      </UiProvider>,
    );
    const ground = blend(scheme.palette.background.paper, scheme.palette.primary.main, 0.125);
    expect(getContrastRatio(hex(styleOf(screen.getByText('Início')).color), ground)).toBeGreaterThanOrEqual(4.5);
    const count = hex(styleOf(screen.getByText('3')).color);
    const badge = blend(ATTENTION_INK.from, ATTENTION_INK.to, 0.5);
    expect(getContrastRatio(count, badge)).toBeGreaterThanOrEqual(4.5);
  });

  it('is announced as selected on a device', () => {
    onDevice();
    draw([{ ...HOME, active: true }]);
    expect(row('home')).toHaveAttribute('aria-selected', 'true');
    expect(row('home')).not.toHaveAttribute('aria-current');
  });

  it('does nothing while disabled, as a button or a link, and says so', () => {
    const onClick = vi.fn();
    const { navigate } = draw([{ ...HOME, disabled: true, onClick }, { id: 'orders', label: 'Pedidos', href: '/orders', disabled: true, onClick }, { ...SUBMENU, disabled: true }]);
    for (const id of ['home', 'orders', 'reports']) {
      expect(row(id)).toHaveAttribute('aria-disabled', 'true');
      expect(styleOf(row(id)).opacity).toBe('0.38');
      fireEvent.click(row(id));
    }
    expect(row('orders')).not.toHaveAttribute('href');
    expect(onClick).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.queryByText('Vendas')).toBeNull();
  });

  it.each([
    [0, false],
    ['', false],
    [undefined, false],
    ['0', true],
    [12, true],
    ['Novo', true],
  ])('with a badge of %j draws one: %s', (badge, drawn) => {
    draw([{ ...HOME, badge }]);
    expect(screen.queryByTestId('navigation-menu-badge-home') !== null).toBe(drawn);
    if (drawn) expect(screen.getByTestId('navigation-menu-badge-home')).toHaveTextContent(String(badge));
  });

  it('keeps a count still under reduced motion', async () => {
    draw([{ ...HOME, badge: 2 }]);
    await settle();
    expect(screen.queryByTestId('navigation-menu-badge-home-pulse')).toBeNull();
  });

  it('pulses a count and not a word', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    draw([{ ...HOME, badge: 2 }, { id: 'new', label: 'Cupons', badge: 'Novo' }]);
    await settle();
    expect(screen.getByTestId('navigation-menu-badge-home-pulse')).toBeInTheDocument();
    expect(screen.queryByTestId('navigation-menu-badge-new-pulse')).toBeNull();
  });

  it('writes the description under the label', () => {
    draw([{ ...HOME, description: 'Resumo do dia' }]);
    expect(styleOf(screen.getByText('Resumo do dia')).color).toBe(asCss(palette.text.secondary));
  });

  it('shows a ring to the keyboard and none to the mouse', () => {
    draw([HOME]);
    const ring = () => `${styleOf(row('home')).outlineWidth} ${styleOf(row('home')).outlineStyle}`;
    const bare = ring();
    fireEvent.keyDown(document.body, { key: 'Tab' });
    act(() => row('home').focus());
    expect(ring()).not.toBe(bare);
    act(() => row('home').blur());
    expect(ring()).toBe(bare);
  });
});

describe('NavigationMenu (native): a row with an address', () => {
  const link = (item: Partial<NavigationMenuItem> = {}): NavigationMenuItem[] => [{ id: 'orders', label: 'Pedidos', href: '/orders', ...item }];

  it('is a link that runs its onClick and then moves through the bound navigator', () => {
    const onClick = vi.fn();
    const { navigate } = draw(link({ onClick: () => onClick(navigate.mock.calls.length) }));
    expect(screen.getByRole('link', { name: 'Pedidos' })).toHaveAttribute('href', '/base/orders');
    expect(click(row('orders'))).toBe(false);
    expect(onClick).toHaveBeenCalledWith(0);
    expect(navigate).toHaveBeenCalledWith('/orders');
  });

  it('stays when its onClick cancels the press', () => {
    const { navigate } = draw(link({ onClick: (event) => event.preventDefault() }));
    click(row('orders'));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('leaves a click with a modifier to the browser', () => {
    const { navigate } = draw(link());
    expect(click(row('orders'), { ctrlKey: true })).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    ['another tab', { target: '_blank' }, '/base/orders', '_blank'],
    ['an address outside the app', { href: 'https://example.com/' }, 'https://example.com/', null],
  ] as const)('leaves %s to the browser', (_name, item, href, target) => {
    const { navigate } = draw(link(item));
    expect(row('orders')).toHaveAttribute('href', href);
    expect(row('orders').getAttribute('target')).toBe(target);
    if (target) expect(row('orders')).toHaveAttribute('rel', 'noopener noreferrer');
    expect(click(row('orders'))).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('on a device moves in the app even for another tab, and opens an outside address with the system', () => {
    onDevice();
    const openURL = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const { navigate } = draw([...link({ target: '_blank' }), { id: 'site', label: 'Site', href: 'https://example.com/' }]);
    fireEvent.click(row('orders'));
    expect(navigate).toHaveBeenCalledWith('/orders');
    fireEvent.click(row('site'));
    expect(openURL).toHaveBeenCalledWith('https://example.com/');
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('is a plain button when the address is one it must not open', () => {
    const { navigate } = draw(link({ href: 'javascript:alert(1)' }));
    expect(row('orders')).toHaveAttribute('role', 'button');
    expect(row('orders')).not.toHaveAttribute('href');
    fireEvent.click(row('orders'));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('opens its submenu instead when it has one', () => {
    const { navigate } = draw([{ ...SUBMENU, href: '/reports' }]);
    expect(row('reports')).toHaveAttribute('role', 'button');
    fireEvent.click(row('reports'));
    expect(screen.getByText('Vendas')).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('NavigationMenu (native): a submenu in the column', () => {
  it('opens and closes under its row, at any depth, each level further in', () => {
    const onClick = vi.fn();
    draw([{ ...SUBMENU, onClick }]);
    expect(row('reports')).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(row('reports'));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(row('reports')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(row('more'));
    const inset = (id: string): string => styleOf(row(id).parentElement!).getPropertyValue('padding-inline-start') || styleOf(row(id).parentElement!).paddingLeft;
    expect([inset('reports'), inset('sales'), inset('taxes')]).toEqual(['0px', '16px', '32px']);
    fireEvent.click(row('reports'));
    expect(screen.queryByText('Vendas')).toBeNull();
  });

  it('turns the chevron over while open', () => {
    draw([SUBMENU]);
    const chevron = (): Element => within(row('reports')).getByTestId('icon-ExpandMore').parentElement!;
    expect(styleOf(chevron()).transform).toBe('rotate(0deg)');
    fireEvent.click(row('reports'));
    expect(styleOf(chevron()).transform).toBe('rotate(180deg)');
  });

  it('is not an opener with an empty list of children', () => {
    draw([{ ...HOME, children: [] }]);
    expect(row('home')).not.toHaveAttribute('aria-expanded');
  });

  it('starts closed again when its items went away and new ones came', () => {
    const { again } = draw([SUBMENU]);
    fireEvent.click(row('reports'));
    again([{ ...SUBMENU, children: undefined }]);
    again([SUBMENU]);
    expect(row('reports')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Vendas')).toBeNull();
  });
});

describe('NavigationMenu (native): a submenu in a bar', () => {
  const FLYOUT = 'navigation-menu-flyout-reports';
  const bar = (item: Partial<NavigationMenuItem> = {}) => {
    const drawn = draw([{ ...SUBMENU, ...item }], { variant: 'horizontal' });
    return drawn;
  };

  it('opens over the page on a press, named by its item', () => {
    const onClick = vi.fn();
    bar({ onClick });
    expect(row('reports')).toHaveAttribute('aria-haspopup', 'dialog');
    expect(row('reports')).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(row('reports'));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId(FLYOUT)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Relatórios' })).toBeInTheDocument();
    expect(row('reports')).toHaveAttribute('aria-expanded', 'true');
  });

  it('closes after a leaf runs its onClick, at any depth, and stays for an inner submenu', async () => {
    const onClick = vi.fn();
    bar({ children: [{ id: 'more', label: 'Mais', children: [{ id: 'taxes', label: 'Impostos', onClick }] }] });
    fireEvent.click(row('reports'));
    fireEvent.click(row('more'));
    expect(screen.getByTestId(FLYOUT)).toBeInTheDocument();
    fireEvent.click(row('taxes'));
    expect(onClick).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId(FLYOUT)).toBeNull());
  });

  it('closes after a link moves, and on a press outside', async () => {
    const { navigate } = bar({ children: [{ id: 'sales', label: 'Vendas', href: '/sales' }] });
    fireEvent.click(row('reports'));
    click(row('sales'));
    expect(navigate).toHaveBeenCalledWith('/sales');
    await waitFor(() => expect(screen.queryByTestId(FLYOUT)).toBeNull());
    fireEvent.click(row('reports'));
    const backdrop = screen.getByTestId(`${FLYOUT}-backdrop`);
    fireEvent.mouseDown(backdrop, { button: 0, buttons: 1 });
    fireEvent.mouseUp(backdrop, { button: 0 });
    await waitFor(() => expect(screen.queryByTestId(FLYOUT)).toBeNull());
  });

  it('is measured from its row', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function box(this: HTMLElement) {
      return this.dataset.testid === 'navigation-menu-item-reports' ? new DOMRect(60, 100, 120, 44) : new DOMRect(0, 0, 0, 0);
    });
    bar();
    fireEvent.click(row('reports'));
    const paper = screen.getByTestId(`${FLYOUT}-paper`);
    await layOut(paper.parentElement!, 200);
    await waitFor(() => expect(styleOf(paper).left).toBe('60px'));
    expect(styleOf(paper).top).toBe('148px');
  });

  it('keeps the bar as wide as its place and no row wider than it', async () => {
    draw([HOME, SUBMENU], { variant: 'horizontal' });
    await layOut(root(), 320);
    for (const entry of screen.getAllByRole('listitem')) expect(styleOf(entry).maxWidth).toBe('320px');
  });

  it('starts closed after the menu was a column', () => {
    const { again } = bar();
    fireEvent.click(row('reports'));
    again([SUBMENU], { variant: 'vertical' });
    expect(row('reports')).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('NavigationMenu (native): collapsed', () => {
  it('draws the icons alone, 80 wide, each row still named by its label', () => {
    draw([{ ...HOME, badge: 2 }], { collapsed: true });
    expect(styleOf(root()).width).toBe('80px');
    expect(screen.queryByText('Início')).toBeNull();
    expect(screen.queryByTestId('navigation-menu-badge-home')).toBeNull();
    expect(screen.getByRole('button', { name: 'Início' })).toBe(row('home'));
    expect(styleOf(row('home'))).toMatchObject({ minHeight: '56px', justifyContent: 'center' });
  });

  it('collapses and expands on its own, telling the caller', () => {
    const onCollapseChange = vi.fn();
    draw([HOME], { collapsible: true, onCollapseChange });
    const control = () => screen.getByTestId('navigation-menu-collapse');
    expect(control()).toHaveAccessibleName('Collapse');
    expect(control()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(control());
    expect(onCollapseChange).toHaveBeenLastCalledWith(true);
    expect(styleOf(root()).width).toBe('80px');
    expect(control()).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(control());
    expect(onCollapseChange).toHaveBeenLastCalledWith(false);
    expect(styleOf(root()).width).toBe('280px');
  });

  it('leaves the state to the caller who holds it', () => {
    const onCollapseChange = vi.fn();
    draw([HOME], { collapsible: true, collapsed: true, onCollapseChange });
    fireEvent.click(screen.getByTestId('navigation-menu-collapse'));
    expect(onCollapseChange).toHaveBeenCalledWith(false);
    expect(styleOf(root()).width).toBe('80px');
  });

  it("takes the control's words from the caller", () => {
    const words = { collapsible: true, collapseLabel: 'Recolher', expandLabel: 'Expandir' };
    const { again } = draw([HOME], words);
    expect(screen.getByRole('button', { name: 'Recolher' })).toBeInTheDocument();
    again([HOME], { ...words, collapsed: true });
    expect(screen.getByRole('button', { name: 'Expandir' })).toBeInTheDocument();
  });

  it('has no control in a bar, nor unless asked for', () => {
    const { again } = draw([HOME]);
    expect(screen.queryByTestId('navigation-menu-collapse')).toBeNull();
    again([HOME], { variant: 'horizontal', collapsible: true });
    expect(screen.queryByTestId('navigation-menu-collapse')).toBeNull();
  });

  it('gives the logo place to a menu glyph', () => {
    draw([HOME], { collapsed: true, logo: <Text>Mercado</Text> });
    expect(screen.queryByText('Mercado')).toBeNull();
    expect(screen.getByTestId('icon-Menu')).toBeInTheDocument();
  });

  it('hides an open submenu, claims none, and shows it again when expanded', () => {
    const { again } = draw([SUBMENU], { collapsed: false });
    fireEvent.click(row('reports'));
    again([SUBMENU], { collapsed: true });
    expect(screen.queryByTestId('navigation-menu-item-sales')).toBeNull();
    expect(row('reports')).not.toHaveAttribute('aria-expanded');
    again([SUBMENU], { collapsed: false });
    expect(row('sales')).toBeInTheDocument();
  });
});

describe('NavigationMenu (native): mega', () => {
  const cell = (id: string): HTMLElement => screen.getByTestId(`navigation-menu-section-${id}`).parentElement!;
  const share = (id: string): number => Number.parseFloat(styleOf(cell(id)).width);

  it('titles each section with a level 6 heading over its own list', () => {
    draw(SECTIONS, { variant: 'mega', collapsed: true });
    expect(screen.getAllByRole('heading', { level: 6 }).map((title) => title.textContent)).toEqual(['Loja', 'Dinheiro']);
    expect(screen.getAllByRole('list')).toHaveLength(2);
    expect(screen.getByText('O que você vende')).toBeInTheDocument();
  });

  it('opens a submenu in place', () => {
    draw(SECTIONS, { variant: 'mega' });
    fireEvent.click(row('reports'));
    expect(within(screen.getByTestId('navigation-menu-section-money')).getByText('Vendas')).toBeInTheDocument();
  });

  it('is one column until measured, then as many as its own width holds', async () => {
    draw(SECTIONS, { variant: 'mega' });
    expect(share('store')).toBe(100);
    await layOut(root(), 583);
    expect(share('store')).toBe(100);
    await layOut(root(), 584);
    expect(share('store')).toBe(50);
    await layOut(root(), 1400);
    expect(share('store')).toBe(50);
    await layOut(root(), 300);
    expect(share('store')).toBe(100);
  });

  it('is no wider than maxWidth, which is the mega menu’s alone', () => {
    const { again } = draw(SECTIONS, { variant: 'mega', maxWidth: 900 });
    expect(styleOf(root()).maxWidth).toBe('900px');
    again([HOME], { maxWidth: 900 });
    expect(styleOf(root()).maxWidth).toBe('100%');
  });
});
