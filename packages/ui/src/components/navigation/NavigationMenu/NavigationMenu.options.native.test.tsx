/**
 * FUT-8970: on the native build, a collapsed rail opens an entry's children
 * beside it, a collapsed row with no icon shows its first letter, the `mega`
 * menu draws `endContent` and `showDividers`, and `color` sets the accents.
 * The rest of the native menu is in `NavigationMenu.native.test.tsx`.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NavigationMenu } from './NavigationMenu.native';
import type { NavigationMenuItem, NavigationMenuProps } from './NavigationMenu.types.native';
import { Icon } from '../../../icons/Icon.native';
import { drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha, blend, getContrastRatio } from '../../../tokens/color';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';

const light = createUiTheme({ mode: 'light' });
const dark = createUiTheme({ mode: 'dark' });
const SCHEMES = [['light', light], ['dark', dark]] as const;

const ICON = <Icon name="Home" size={24} testID="home-icon" />;
const HOME: NavigationMenuItem = { id: 'home', label: 'Início', icon: ICON };
const STOCK: NavigationMenuItem = {
  id: 'stock',
  label: 'Estoque',
  icon: <Icon name="Settings" size={24} />,
  children: [
    { id: 'entries', label: 'Entradas' },
    { id: 'more', label: 'Mais', children: [{ id: 'losses', label: 'Perdas' }] },
  ],
};
const SECTIONS: NavigationMenuItem[] = [
  { id: 'store', label: 'Loja', children: [{ id: 'products', label: 'Produtos' }, { id: 'combos', label: 'Combos' }] },
  { id: 'money', label: 'Dinheiro', children: [{ id: 'sales', label: 'Vendas' }] },
];

function draw(items: NavigationMenuItem[], props: Partial<NavigationMenuProps> = {}, scheme: UiTheme = light) {
  const menu = (nextItems: NavigationMenuItem[], nextProps: Partial<NavigationMenuProps>) => (
    <UiProvider theme={scheme}>
      <NavigationMenu items={nextItems} {...nextProps} />
    </UiProvider>
  );
  const { rerender } = render(menu(items, props));
  return { again: (nextItems: NavigationMenuItem[], nextProps: Partial<NavigationMenuProps> = {}) => rerender(menu(nextItems, nextProps)) };
}

const row = (id: string): HTMLElement => screen.getByTestId(`navigation-menu-item-${id}`);
const styleOf = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);
const asCss = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};
const hex = (css: string): string =>
  `#${css.match(/\d+/g)!.slice(0, 3).map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
const hidden = (element: Element): boolean => element.closest('[aria-hidden="true"]') !== null;
const FLYOUT = 'navigation-menu-flyout-stock';

let screenLayout: LaidOut;
/** The open panel lays out `width` wide (capped by its `maxWidth`) and its placement settles. */
const growTo = async (width: number): Promise<void> => {
  screenLayout.grow({ width, height: 40 });
  await screenLayout.settle();
};

/** Tells the renderer everything is laid out, as a device's layout pass does. */
const settleLayout = async (): Promise<void> => {
  screenLayout.grow({ width: 200, height: 40 });
  await screenLayout.settle();
};
/** Moves the focus, as a Tab press landing on `element` does. */
async function focusOn(element: HTMLElement): Promise<void> {
  await act(async () => {
    HTMLElement.prototype.focus.call(element);
  });
}
beforeEach(() => {
  screenLayout = layOut({ width: 1280, height: 800 }, { width: 200, height: 40 }, { quiet: true });
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  screenLayout.undo();
});

describe('NavigationMenu (native): a parent on a collapsed rail', () => {
  it('opens its children beside it on a press, and says so', () => {
    draw([HOME, STOCK], { collapsed: true });
    expect(row('stock')).toHaveAttribute('aria-expanded', 'false');
    expect(row('stock')).toHaveAttribute('aria-haspopup', 'dialog');
    fireEvent.click(row('stock'));
    const flyout = screen.getByRole('dialog', { name: 'Estoque' });
    expect(row('stock')).toHaveAttribute('aria-expanded', 'true');
    // Drawn as an open column: the labels show and a nested parent opens in place.
    expect(within(flyout).getByRole('button', { name: 'Entradas' })).toBeInTheDocument();
    fireEvent.click(row('more'));
    expect(within(flyout).getByText('Perdas')).toBeInTheDocument();
  });

  it('is reached by the keyboard: the row and the rows it opens are buttons in the tab order', async () => {
    draw([STOCK], { collapsed: true });
    // A native button: the browser turns Enter and Space on it into the click that opens it.
    expect(row('stock').tagName).toBe('BUTTON');
    expect(row('stock')).not.toHaveAttribute('tabindex', '-1');
    await focusOn(row('stock'));
    await waitFor(() => expect(row('stock')).toHaveFocus());
    fireEvent.click(row('stock'));
    const entry = row('entries');
    expect(entry.tagName).toBe('BUTTON');
    expect(entry).not.toHaveAttribute('tabindex', '-1');
    await focusOn(entry);
    await waitFor(() => expect(entry).toHaveFocus());
  });

  it('closes on Escape, on a press outside and after a leaf', async () => {
    const onClick = vi.fn();
    draw([{ ...STOCK, children: [{ id: 'entries', label: 'Entradas', onClick }] }], { collapsed: true });
    fireEvent.click(row('stock'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.keyUp(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId(FLYOUT)).toBeNull());
    expect(row('stock')).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(row('stock'));
    const backdrop = screen.getByTestId(`${FLYOUT}-backdrop`);
    fireEvent.mouseDown(backdrop, { button: 0, buttons: 1 });
    fireEvent.mouseUp(backdrop, { button: 0 });
    await waitFor(() => expect(screen.queryByTestId(FLYOUT)).toBeNull());

    fireEvent.click(row('stock'));
    fireEvent.click(row('entries'));
    expect(onClick).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId(FLYOUT)).toBeNull());
  });

  it('stands beside its row, level with its top', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function box(this: HTMLElement) {
      return this.dataset.testid === 'navigation-menu-item-stock' ? new DOMRect(4, 100, 72, 56) : new DOMRect(0, 0, 0, 0);
    });
    draw([STOCK], { collapsed: true });
    fireEvent.click(row('stock'));
    const paper = screen.getByTestId(`${FLYOUT}-paper`);
    await settleLayout();
    expect(drawnAt(paper)).toMatchObject({ left: 76, top: 100 });
  });

  it('never opens by itself on collapse, and keeps a column submenu for when it expands', () => {
    const { again } = draw([STOCK]);
    fireEvent.click(row('stock'));
    again([STOCK], { collapsed: true });
    expect(screen.queryAllByTestId(FLYOUT)).toHaveLength(0);
    expect(screen.queryAllByTestId('navigation-menu-item-entries')).toHaveLength(0);
    expect(row('stock')).toHaveAttribute('aria-expanded', 'false');
    again([STOCK], { collapsed: false });
    expect(row('entries')).toBeInTheDocument();
  });

  it('closes its flyout when the rail expands, so collapsing again opens nothing by itself', async () => {
    const { again } = draw([STOCK], { collapsed: true });
    fireEvent.click(row('stock'));
    expect(screen.getByTestId(FLYOUT)).toBeInTheDocument();
    again([STOCK], { collapsed: false });
    expect(row('stock')).toHaveAttribute('aria-expanded', 'false');
    again([STOCK], { collapsed: true });
    await waitFor(() => expect(screen.queryByTestId(FLYOUT)).toBeNull());
    expect(row('stock')).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('NavigationMenu (native): a collapsed row with no icon', () => {
  it.each(SCHEMES)('shows the first letter of its label, hidden from a screen reader, in %s', (_mode, scheme) => {
    draw([{ id: 'reports', label: ' relatórios' }, { id: 'open', label: 'Ajuda', active: true }], { collapsed: true }, scheme);
    const letter = within(row('reports')).getByText('R');
    expect(hidden(letter)).toBe(true);
    expect(row('reports')).toHaveAccessibleName('relatórios');
    expect(styleOf(letter).color).toBe(asCss(scheme.palette.text.primary));
    expect(styleOf(within(row('open')).getByText('A')).color).not.toBe(asCss(scheme.palette.text.primary));
  });

  it('shows the icon and no letter when it has one, and the label when expanded', () => {
    const { again } = draw([HOME], { collapsed: true });
    expect(within(row('home')).queryAllByText('I')).toHaveLength(0);
    again([{ id: 'reports', label: 'Relatórios' }]);
    expect(within(row('reports')).queryAllByText('R')).toHaveLength(0);
    expect(within(row('reports')).getByText('Relatórios')).toBeInTheDocument();
  });
});

describe('NavigationMenu (native): mega options', () => {
  it('draws endContent after the sections', () => {
    draw(SECTIONS, { variant: 'mega', endContent: <Text>Ver tudo</Text> });
    const end = screen.getByText('Ver tudo');
    const last = screen.getByTestId('navigation-menu-section-money');
    expect(last.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('parts the items of each section with a rule when showDividers is on', () => {
    const { again } = draw(SECTIONS, { variant: 'mega', showDividers: true });
    const rules = () => screen.getAllByRole('listitem').map((entry) => entry.children.length - 1);
    expect(rules()).toEqual([0, 1, 0]);
    expect(hidden(row('combos').closest('[role="listitem"]')!.firstElementChild!)).toBe(true);
    again(SECTIONS, { variant: 'mega' });
    expect(rules()).toEqual([0, 0, 0]);
  });
});

describe('NavigationMenu (native): color', () => {
  const ACTIVE: NavigationMenuItem = { ...HOME, active: true };
  const inks = () => ({
    label: styleOf(screen.getByText('Início')).color,
    ground: styleOf(row('home')).backgroundColor,
  });

  it.each(SCHEMES)('leaves the look as it is for primary or none, in %s', (_mode, scheme) => {
    const { again } = draw([ACTIVE], {}, scheme);
    const none = inks();
    expect(none.ground).toBe(asCss(alpha(scheme.palette.primary.main, 0.13)));
    again([ACTIVE], { color: 'primary' });
    expect(inks()).toEqual(none);
  });

  it.each(SCHEMES)('draws the accents in secondary, in %s', (_mode, scheme) => {
    draw([ACTIVE], { color: 'secondary', logo: <Text>logo</Text> }, scheme);
    const { secondary, mode } = scheme.palette;
    expect(inks().ground).toBe(asCss(alpha(secondary.main, 0.13)));
    expect(inks().label).toBe(asCss(secondary[mode === 'dark' ? 'light' : 'dark']));
    expect(styleOf(screen.getByText('logo').parentElement!).borderBottomColor).toBe(asCss(alpha(secondary.main, 0.2)));
  });

  it.each(SCHEMES)('draws the accents in the text and divider colours for neutral, in %s', (_mode, scheme) => {
    draw(SECTIONS, { variant: 'mega', color: 'neutral' }, scheme);
    const [strip, title, rule] = [...screen.getByTestId('navigation-menu-section-store').children] as [Element, Element, Element];
    expect(styleOf(strip).backgroundColor).toBe(asCss(scheme.palette.divider));
    expect(styleOf(rule).backgroundColor).toBe(asCss(scheme.palette.divider));
    expect(styleOf(title).color).toBe(asCss(scheme.palette.text.primary));
  });

  it.each(SCHEMES)('keeps the active label at 4.5:1 or more in every colour, in %s', (_mode, scheme) => {
    for (const color of ['primary', 'secondary', 'neutral'] as const) {
      const { unmount } = render(
        <UiProvider theme={scheme}>
          <NavigationMenu items={[ACTIVE]} color={color} />
        </UiProvider>,
      );
      const washed = hex(styleOf(row('home')).backgroundColor);
      const ground = blend(scheme.palette.background.paper, washed, 0.125);
      expect(getContrastRatio(hex(styleOf(screen.getByText('Início')).color), ground)).toBeGreaterThanOrEqual(4.5);
      unmount();
    }
  });
});

describe('NavigationMenu (native): an open flyout', () => {
  it.each(SCHEMES)('washes the row whose submenu is open, collapsed or expanded, in %s', (_mode, scheme) => {
    // The pressed wash (0.115), as react-native-web draws it: two places.
    const open = asCss(alpha(scheme.palette.primary.main, 0.11));
    const { again } = draw([STOCK], { collapsed: true }, scheme);
    const rest = styleOf(row('stock')).backgroundColor;
    fireEvent.click(row('stock'));
    expect(styleOf(row('stock')).backgroundColor).toBe(open);
    again([STOCK], { collapsed: false });
    expect(styleOf(row('stock')).backgroundColor).toBe(rest);
    fireEvent.click(row('stock'));
    expect(styleOf(row('stock')).backgroundColor).toBe(open);
  });

  it.each([
    ['a collapsed rail', { collapsed: true }],
    ['a bar', { variant: 'horizontal' }],
  ] as const)('moves between its children with the arrows on %s', async (_where, props) => {
    draw([STOCK], props);
    fireEvent.click(row('stock'));
    await focusOn(row('entries'));
    fireEvent.keyDown(row('entries'), { key: 'ArrowDown' });
    await waitFor(() => expect(row('more')).toHaveFocus());
    fireEvent.keyDown(row('more'), { key: 'ArrowDown' });
    await waitFor(() => expect(row('entries')).toHaveFocus());
    fireEvent.keyDown(row('entries'), { key: 'ArrowUp' });
    await waitFor(() => expect(row('more')).toHaveFocus());
    fireEvent.keyDown(row('more'), { key: 'Home' });
    await waitFor(() => expect(row('entries')).toHaveFocus());
  });


  it('skips a disabled child with the arrows, and End and Home reach the last and first', async () => {
    const children = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', disabled: true }, { id: 'c', label: 'C' }];
    draw([{ ...STOCK, children }], { collapsed: true });
    fireEvent.click(row('stock'));
    await focusOn(row('a'));
    fireEvent.keyDown(row('a'), { key: 'ArrowDown' });
    await waitFor(() => expect(row('c')).toHaveFocus());
    fireEvent.keyDown(row('c'), { key: 'ArrowUp' });
    await waitFor(() => expect(row('a')).toHaveFocus());
    fireEvent.keyDown(row('a'), { key: 'End' });
    await waitFor(() => expect(row('c')).toHaveFocus());
  });

  it('goes to the last child with End', async () => {
    draw([STOCK], { collapsed: true });
    fireEvent.click(row('stock'));
    await focusOn(row('entries'));
    fireEvent.keyDown(row('entries'), { key: 'End' });
    await waitFor(() => expect(row('more')).toHaveFocus());
  });

  it('claims an arrow it moves on, and leaves one held with Ctrl, Alt or Meta to the browser', async () => {
    draw([STOCK], { collapsed: true });
    fireEvent.click(row('stock'));
    await focusOn(row('entries'));
    // fireEvent returns false when the handler called preventDefault.
    expect(fireEvent.keyDown(row('entries'), { key: 'ArrowDown', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(row('entries'), { key: 'ArrowDown', altKey: true })).toBe(true);
    expect(fireEvent.keyDown(row('entries'), { key: 'ArrowDown', metaKey: true })).toBe(true);
    await waitFor(() => expect(row('entries')).toHaveFocus());
    expect(fireEvent.keyDown(row('entries'), { key: 'ArrowDown' })).toBe(false);
    await waitFor(() => expect(row('more')).toHaveFocus());
  });
});

describe.each([320, 390])('NavigationMenu (native): a long flyout at %i', (width) => {
  beforeEach(() => {
    screenLayout.undo();
    screenLayout = layOut({ width, height: 800 }, { width: 360, height: 40 }, { quiet: true });
  });

  it('fits a long child beside the rail, never over it', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function box(this: HTMLElement) {
      return this.dataset.testid === 'navigation-menu-item-stock' ? new DOMRect(4, 100, 72, 56) : new DOMRect(0, 0, 0, 0);
    });
    const long = 'Entradas de mercadoria recebidas do fornecedor com nota fiscal conferida';
    draw([{ ...STOCK, children: [{ id: 'entries', label: long }] }], { collapsed: true });
    fireEvent.click(row('stock'));
    const paper = screen.getByTestId(`${FLYOUT}-paper`);
    await growTo(360);
    const at = drawnAt(paper);
    expect(at.left).toBe(76);
    expect(at.right).toBeLessThanOrEqual(width - 16);
  });
});
