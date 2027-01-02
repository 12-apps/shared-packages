/** The native `Menubar`, `MenubarGroup` and `MenubarSeparator`: what each draws, opens, runs and says. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Platform, TextInput } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Menubar, MenubarGroup, MenubarSeparator } from './index.native';
import type { MenubarGroupProps, MenubarItem, MenubarProps } from './index.native';
import { pressWithMouse } from '../../../__tests__/press.native';
import { Icon } from '../../../icons/Icon.native';
import { layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { UiProvider } from '../../../provider/index.native';
import { alpha, getContrastRatio } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';

const theme = createUiTheme();
const { palette } = theme;

let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 320, height: 500 }, { width: 200, height: 160 });
});
afterEach(() => {
  layout.undo();
  vi.restoreAllMocks();
});

const file = (over: Partial<MenubarItem> = {}): MenubarItem => ({
  id: 'file',
  label: 'File',
  children: [
    { id: 'new', label: 'New', shortcut: 'Ctrl+N' },
    { id: 'line', label: '', divider: true },
    { id: 'print', label: 'Print', disabled: true },
  ],
  ...over,
});
const help: MenubarItem = { id: 'help', label: 'Help' };

const draw = (props: Partial<MenubarProps> = {}): React.JSX.Element => (
  <Menubar ariaLabel="Main" items={[file(), help]} {...props} />
);
const button = (name: string): HTMLElement => screen.getByRole('button', { name, hidden: true });
const menus = (): HTMLElement[] => screen.queryAllByRole('menu');
const row = (name: RegExp): HTMLElement => screen.getByRole('menuitem', { name });
const bar = (): HTMLElement => screen.getByRole('banner', { hidden: true });
const toolbar = (): HTMLElement => screen.getByRole('toolbar', { hidden: true });
/** A colour as the browser writes it, for comparing with a computed style. */
const css = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};
const styleOf = (node: Element): CSSStyleDeclaration => window.getComputedStyle(node);
const inkOf = (name: string): string => styleOf(within(button(name)).getByText(name)).color;
const chevronsIn = (node: HTMLElement): number => node.getElementsByTagName('svg').length;

/** Focus through the prototype: the flakiness lint flags `.focus()` (as Tabs' tests do). */
const focusOn = (element: HTMLElement): void => act(() => HTMLElement.prototype.focus.call(element));

describe('Menubar (native), its items', () => {
  it('is a banner holding a toolbar by the given name', () => {
    render(draw({ 'data-testid': 'top' }));
    expect(screen.getByTestId('top')).toBe(bar());
    expect(within(bar()).getByRole('toolbar', { name: 'Main' })).toBeInTheDocument();
  });

  it.each([{ testID: 'a' }, { dataTestId: 'a' }])('takes its test id as %o', (props) => {
    render(draw(props));
    expect(screen.getByTestId('a')).toBe(bar());
  });

  it('runs the action of an item with no children, then tells the bar', () => {
    const calls: string[] = [];
    const item = { ...help, action: () => calls.push('action') };
    render(draw({ items: [item], onClick: (picked) => calls.push(picked.id) }));
    fireEvent.click(screen.getByTestId('menubar-button-help'));
    expect(calls).toEqual(['action', 'help']);
    expect(menus()).toHaveLength(0);
  });

  it('says which of its buttons open a menu, and whether it is open', () => {
    render(draw());
    expect(button('File')).toHaveAttribute('aria-haspopup', 'menu');
    expect(button('File')).toHaveAttribute('aria-expanded', 'false');
    expect(button('Help')).not.toHaveAttribute('aria-haspopup');
    expect(button('Help')).not.toHaveAttribute('aria-expanded');
    expect([chevronsIn(button('File')), chevronsIn(button('Help'))]).toEqual([1, 0]);
    fireEvent.click(button('File'));
    expect(button('File')).toHaveAttribute('aria-expanded', 'true');
  });

  it('counts an empty list of children as none', () => {
    const onClick = vi.fn();
    render(draw({ items: [file({ children: [] })], onClick }));
    fireEvent.click(button('File'));
    expect(onClick).toHaveBeenCalledOnce();
    expect(menus()).toHaveLength(0);
  });

  it('opens a menu whose rows run their action, tell the bar and close it', async () => {
    const calls: string[] = [];
    const items = [file({ children: [{ id: 'new', label: 'New', action: () => calls.push('action') }] })];
    const onClick = vi.fn((picked: MenubarItem) => calls.push(picked.id));
    render(draw({ items, onClick }));
    fireEvent.click(button('File'));
    expect(calls).toEqual([]);
    fireEvent.click(row(/New/));
    expect(calls).toEqual(['action', 'new']);
    expect(onClick).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'new' }));
    expect(menus()).toHaveLength(0);
    await waitFor(() => expect(button('File')).toHaveFocus());
  });

  it('draws the rows with their shortcut, rule, disabled state and icon', () => {
    const save = { id: 'save', label: 'Save', icon: <Icon name="Save" testID="save-icon" /> };
    const items = [file({ children: [...(file().children ?? []), save, { ...save, id: 'off', disabled: true, icon: <Icon name="Save" testID="off-icon" /> }] })];
    const onClick = vi.fn();
    render(draw({ items, onClick }));
    fireEvent.click(button('File'));
    expect(row(/New/)).toHaveTextContent('Ctrl+N');
    expect(within(screen.getByRole('menu')).getAllByRole('separator')).toHaveLength(1);
    expect(row(/Print/)).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(row(/Print/));
    expect(onClick).not.toHaveBeenCalled();
    const fillOf = (id: string): string => css(screen.getByTestId(id).getAttribute('fill') ?? styleOf(screen.getByTestId(id)).fill);
    expect([fillOf('save-icon'), fillOf('off-icon')]).toEqual([css(palette.text.primary), css(palette.text.disabled)]);
  });

  it('leaves out the children of a row', () => {
    const deep = { id: 'new', label: 'New', children: [{ id: 'deep', label: 'Deep' }] };
    const onClick = vi.fn();
    render(draw({ items: [file({ children: [deep] })], onClick }));
    fireEvent.click(button('File'));
    fireEvent.click(row(/New/));
    expect(menus()).toHaveLength(0);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('gives its menu the width the web does', () => {
    render(draw());
    fireEvent.click(button('File'));
    expect(screen.getByRole('menu')).toHaveStyle({ minWidth: '200px' });
  });

  it('closes on a press outside and on Escape, and hands the focus back', async () => {
    render(draw());
    fireEvent.click(button('File'));
    pressWithMouse(screen.getByTestId('dropdown-menu-backdrop'));
    expect(menus()).toHaveLength(0);
    await waitFor(() => expect(button('File')).toHaveFocus());
    fireEvent.click(button('File'));
    fireEvent.keyUp(document, { key: 'Escape' });
    expect(menus()).toHaveLength(0);
    expect(button('File')).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes a menu whose item goes away, or turns into a plain one, for good', () => {
    const { rerender } = render(draw());
    for (const items of [[help], [file({ children: undefined })]]) {
      fireEvent.click(button('File'));
      expect(menus()).toHaveLength(1);
      rerender(draw({ items }));
      expect(menus()).toHaveLength(0);
      rerender(draw());
      expect(menus()).toHaveLength(0);
    }
  });

  it('closes the menu of an item that is disabled, and leaves it closed after', () => {
    const { rerender } = render(draw());
    fireEvent.click(button('File'));
    rerender(draw({ disabled: true }));
    expect(menus()).toHaveLength(0);
    rerender(draw());
    expect(menus()).toHaveLength(0);
  });

  it('presses nothing while disabled, all of it or one item', () => {
    const onClick = vi.fn();
    const { rerender } = render(draw({ disabled: true, onClick }));
    expect(button('File')).toBeDisabled();
    expect(button('Help')).toBeDisabled();
    fireEvent.click(button('File'));
    fireEvent.click(button('Help'));
    rerender(draw({ items: [file(), { ...help, disabled: true }], onClick }));
    expect(button('File')).toBeEnabled();
    expect(button('Help')).toBeDisabled();
    expect(inkOf('Help')).toBe(css(palette.action.disabled));
    expect(onClick).not.toHaveBeenCalled();
    expect(menus()).toHaveLength(0);
  });

  it('tells when a button takes and loses the focus, and rings it', () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    render(draw({ onFocus, onBlur }));
    focusOn(button('Help'));
    expect(onFocus).toHaveBeenCalledOnce();
    // Inside the button: the scroller cuts off what is drawn past its edge.
    expect(button('Help')).toHaveStyle({ outlineWidth: '2px', outlineOffset: '-2px' });
    expect(styleOf(button('Help')).outlineColor).toBe(css(palette.text.primary));
    act(() => HTMLElement.prototype.blur.call(button('Help')));
    expect(onBlur).toHaveBeenCalledOnce();
    expect(button('Help')).toHaveStyle({ outlineWidth: '0px' });
  });

  it('washes a button while it is pressed', () => {
    render(draw());
    const washed = css(alpha(palette.text.primary, 0.08));
    fireEvent.mouseDown(button('Help'));
    return waitFor(() => expect(styleOf(button('Help')).backgroundColor).toBe(washed));
  });
});

describe('Menubar (native), its shape', () => {
  it('scrolls sideways inside the toolbar, with no other scroller', () => {
    render(draw());
    expect(toolbar()).toHaveStyle({ overflowX: 'auto' });
    expect(toolbar()).not.toHaveAttribute('tabindex');
    expect(toolbar()).toHaveStyle({ flexGrow: '0', flexShrink: '0' });
    expect(toolbar().firstElementChild).toHaveStyle({ flexDirection: 'row', flexGrow: '1' });
  });

  it('stands down the page when vertical, and is no banner then', () => {
    render(draw({ orientation: 'vertical', testID: 'side', items: [help, { id: 'line', label: '', divider: true }] }));
    expect(screen.queryAllByRole('banner')).toHaveLength(0);
    expect(within(screen.getByTestId('side')).getByRole('toolbar', { name: 'Main' })).toHaveStyle({ flexDirection: 'column' });
    expect(toolbar()).not.toHaveStyle({ overflowX: 'auto' });
    expect(screen.getByRole('separator')).toHaveStyle({ height: '1px' });
  });

  it('divides its items with a rule that stands', () => {
    render(draw({ items: [help, { id: 'line', label: '', divider: true }] }));
    expect(screen.getByRole('separator')).toHaveStyle({ width: '1px', alignSelf: 'stretch' });
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('is as wide as its room, or as its content', () => {
    const { rerender } = render(draw());
    expect(bar()).not.toHaveStyle({ alignSelf: 'flex-start' });
    rerender(draw({ fullWidth: false }));
    expect(bar()).toHaveStyle({ alignSelf: 'flex-start', maxWidth: '100%' });
  });

  it.each([
    ['xs', 40, 12, '4px', '8px'],
    ['sm', 48, 14, '6px', '12px'],
    ['md', 56, 16, '8px', '16px'],
    ['lg', 64, 18, '10px', '20px'],
    ['xl', 72, 20, '12px', '24px'],
  ] as const)('is sized %s as the web is', (size, minHeight, fontSize, paddingTop, paddingLeft) => {
    render(draw({ size }));
    expect(button('Help')).toHaveStyle({ minHeight: `${minHeight}px`, paddingTop, paddingLeft });
    const label = within(button('Help')).getByText('Help').style;
    expect([label.fontSize, label.lineHeight]).toEqual([`${fontSize}px`, `${fontSize * 1.75}px`]);
    expect(toolbar().firstElementChild).toHaveStyle({ paddingTop, paddingLeft });
  });

  it('is medium when it is given no size', () => {
    render(draw({ logo: 'Acme' }));
    expect(toolbar().firstElementChild).toHaveStyle({ paddingTop: '8px', paddingLeft: '16px' });
    expect(button('Help')).toHaveStyle({ minHeight: '56px' });
    expect(screen.getByText('Acme').style.fontSize).toBe('16px');
  });

  it('draws the logo first and the end content last, words in the ink of the bar', () => {
    render(draw({ color: 'primary', logo: 'Acme', endContent: 'v2', size: 'lg' }));
    expect(bar()).toHaveTextContent(/^Acme.*FileHelpv2$/);
    for (const words of ['Acme', 'v2']) {
      const { fontSize, color } = screen.getByText(words).style;
      expect([fontSize, color]).toEqual(['18px', css(palette.primary.contrastText)]);
    }
    expect(screen.getByText('v2').parentElement).toHaveStyle({ marginLeft: 'auto' });
  });

  it('keeps the focus in a field at its end when the bar around it is pressed', async () => {
    render(draw({ endContent: <TextInput aria-label="Search" /> }));
    const field = screen.getByRole('textbox', { name: 'Search' });
    focusOn(field);
    pressWithMouse(field);
    await waitFor(() => expect(field).toHaveFocus());
  });

  it('shows a spinner in place of its items while loading, and says it is busy', () => {
    const { rerender } = render(draw({ loading: true, logo: 'Acme', endContent: 'v2' }));
    expect(within(toolbar()).getByRole('progressbar')).toBeInTheDocument();
    expect(toolbar()).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(bar()).toHaveTextContent('Acmev2');
    rerender(draw());
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
    expect(toolbar()).not.toHaveAttribute('aria-busy', 'true');
  });

  it.each(['primary', 'warning'] as const)('draws the spinner of a %s bar in the ink of its words', (color) => {
    const { unmount } = render(draw({ color }));
    const ink = inkOf('Help');
    unmount();
    render(draw({ loading: true, color }));
    const strokes = [...screen.getByRole('progressbar').querySelectorAll('circle')].map((circle) => circle.style.stroke);
    expect(new Set(strokes.map(css))).toEqual(new Set([ink]));
  });

  it('is drawn with no items', () => {
    render(draw({ items: [] }));
    expect(toolbar()).toBeInTheDocument();
  });
});

describe('Menubar (native), its paint', () => {
  const paint = (props: Partial<MenubarProps>): { fill: string; ink: string; shadow: string; node: HTMLElement } => {
    render(draw(props));
    const node = bar();
    return { fill: styleOf(node).backgroundColor, ink: inkOf('Help'), shadow: node.style.boxShadow || styleOf(node).boxShadow, node };
  };

  it.each(['light', 'dark'] as const)('is the paper and its text by default, in %s', (mode) => {
    const own = createUiTheme({ mode }).palette;
    render(<UiProvider theme={{ mode }}>{draw()}</UiProvider>);
    expect(styleOf(bar()).backgroundColor).toBe(css(own.background.paper));
    expect(inkOf('Help')).toBe(css(own.text.primary));
  });

  it.each(['primary', 'secondary', 'success', 'warning', 'danger', 'info'] as const)('is filled with %s', (color) => {
    const { fill, ink } = paint({ color });
    expect(fill).toBe(css(palette[color].main));
    expect(getContrastRatio(ink, fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('is transparent when asked, in the ink of the page under it', () => {
    const { fill, ink } = paint({ color: 'primary', transparent: true });
    expect([fill, ink]).toEqual(['rgba(0, 0, 0, 0)', css(palette.text.primary)]);
  });

  it.each(
    ([['light', undefined], ['dark', undefined], ['light', '#1e293b'], ['dark', '#d8337b']] as const).flatMap(([mode, primary]) =>
      (['primary', 'secondary'] as const).map((color) => [mode, primary, color] as const),
    ),
  )('is transparent in an ink that reads on the filled Box around it, in %s with %s, %s', (mode, primary, color) => {
    render(
      <UiProvider theme={{ mode, palette: primary ? { primary } : {} }}>
        <Box bg="primary" bgStep="solid" dataTestId="fill">{draw({ color, transparent: true })}</Box>
      </UiProvider>,
    );
    expect(getContrastRatio(inkOf('Help'), styleOf(screen.getByTestId('fill')).backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    [true, 0.1],
    [false, 0.8],
  ])('lets what is behind a glass bar through, more when glass is %s', (glass, opacity) => {
    const { fill, node } = paint({ variant: 'glass', glass });
    expect(fill).toBe(css(alpha(palette.background.paper, opacity)));
    expect(node).toHaveStyle({ borderBottomWidth: '1px' });
    expect(styleOf(node).borderBottomColor).toBe(css(alpha(palette.divider, 0.1)));
  });

  it('fills the gradient variant flat without its flag, and with its first stop under a readable ink with it', () => {
    const flat = paint({ variant: 'gradient', color: 'success' });
    expect([flat.fill, flat.ink]).toEqual([css(palette.success.main), css(palette.success.contrastText)]);
    cleanup();
    const blended = paint({ variant: 'gradient', color: 'warning', gradient: true });
    expect(blended.fill).toBe(css(palette.warning.light));
    cleanup();
    const held = paint({ variant: 'gradient', color: 'primary', gradient: true });
    expect(held.fill).not.toBe(css(palette.primary.main));
    expect(getContrastRatio(held.ink, held.fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('borrows the primary for a neutral gradient', () => {
    const { fill } = paint({ variant: 'gradient' });
    expect(fill).toBe(css(palette.primary.main));
  });

  it.each([
    [4, ELEVATION_SHADOWS[4]],
    [undefined, ELEVATION_SHADOWS[4]],
    [7, ELEVATION_SHADOWS[6]],
    [24, ELEVATION_SHADOWS[16]],
    [0, 'none'],
  ])('lifts an elevated bar by %s', (elevation, shadow) => {
    expect(paint({ variant: 'elevated', elevation }).shadow.replaceAll(' ', '')).toBe(shadow.replaceAll(' ', ''));
  });

  it('casts no shadow by default, and none when minimal though it glows', () => {
    const { rerender } = render(draw());
    expect(bar().style.boxShadow).toBe('');
    rerender(draw({ variant: 'minimal', glow: true }));
    expect(bar().style.boxShadow).toBe('none');
  });

  it.each([
    ['neutral', 'default'],
    ['success', 'gradient'],
  ] as const)('glows in its accent: %s, %s', (color, variant) => {
    const accent = color === 'neutral' ? palette.primary : palette[color];
    const { shadow } = paint({ glow: true, color, variant });
    const glow = alpha(accent.main, 0.4).replaceAll(' ', '').replace('0.4)', '0.40)');
    expect(shadow.replaceAll(' ', '')).toBe(`0px0px20px0px${glow}`);
  });

  it.each([
    ['neutral', palette.divider],
    ['danger', palette.danger.main],
  ] as const)('underlines a bordered %s bar', (color, edge) => {
    const { node } = paint({ variant: 'bordered', color });
    expect(node).toHaveStyle({ borderBottomWidth: '2px' });
    expect(styleOf(node).borderBottomColor).toBe(css(edge));
  });

  it('inks an icon with no colour of its own as its label, and the caller’s own style wins', () => {
    const glyph = (testID: string): React.JSX.Element => <Icon name="Settings" testID={testID} />;
    const items = [{ ...help, icon: glyph('item') }];
    render(draw({ items, logo: glyph('logo'), endContent: glyph('end'), color: 'primary', style: { marginTop: 7 } }));
    const fillOf = (testID: string): string => css(screen.getByTestId(testID).getAttribute('fill') ?? '');
    expect(new Set(['item', 'logo', 'end'].map(fillOf))).toEqual(new Set([css(palette.primary.contrastText)]));
    expect(bar()).toHaveStyle({ marginTop: '7px' });
  });

  it('stands still when nobody asks it to pulse', async () => {
    const asked = vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    render(draw());
    await act(async () => {});
    expect(asked).toHaveBeenCalled();
    expect(bar().style.opacity).toBe('');
  });

  it('fades while it pulses, and stands still for a person who asked for less motion', async () => {
    const asked = vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const { unmount } = render(draw({ pulse: true }));
    await waitFor(() => expect(bar().style.opacity).not.toBe(''));
    unmount();
    asked.mockResolvedValue(true);
    render(draw({ pulse: true }));
    await act(async () => {});
    expect(bar().style.opacity).toBe('');
  });
});

describe('Menubar (native), on a device', () => {
  it('draws the same bar', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    render(draw());
    fireEvent.click(button('File'));
    expect(menus()).toHaveLength(1);
  });
});

describe('MenubarGroup (native)', () => {
  const items: MenubarItem[] = [{ id: 'one', label: 'One' }];
  const group = (props: Partial<MenubarGroupProps> = {}): React.JSX.Element => (
    <MenubarGroup label="Tools" items={items} {...props} />
  );

  it('opens and closes by itself, and says so', () => {
    const calls: unknown[] = [];
    const action = (): number => calls.push('action');
    render(
      group({
        items: [{ id: 'one', label: 'One', action }],
        onOpenChange: (open) => calls.push(open),
        onClick: (item) => calls.push(item.id),
      }),
    );
    fireEvent.click(button('Tools'));
    expect(button('Tools')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(row(/One/));
    expect(calls).toEqual([true, 'action', 'one', false]);
    expect(menus()).toHaveLength(0);
  });

  it('is open as its caller says, whatever is pressed', () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(group({ open: false, onOpenChange }));
    fireEvent.click(button('Tools'));
    expect(onOpenChange.mock.calls).toEqual([[true]]);
    expect(menus()).toHaveLength(0);
    rerender(group({ open: true, onOpenChange }));
    fireEvent.click(row(/One/));
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
    expect(menus()).toHaveLength(1);
  });

  it('takes an icon, a style and a test id, in the ink of a plain button', () => {
    render(group({ icon: <Icon name="Settings" testID="glyph" />, style: { marginTop: 7 }, 'data-testid': 'tools' }));
    expect(screen.getByTestId('tools')).toBe(button('Tools'));
    expect(button('Tools')).toHaveStyle({ marginTop: '7px', minHeight: '40px' });
    expect(within(button('Tools')).getByTestId('glyph')).toBeInTheDocument();
    expect(getContrastRatio(inkOf('Tools'), palette.background.paper)).toBeGreaterThanOrEqual(4.5);
    expect(chevronsIn(button('Tools'))).toBe(2);
  });

  it('opens nothing while disabled', () => {
    const onOpenChange = vi.fn();
    render(group({ disabled: true, onOpenChange }));
    fireEvent.click(button('Tools'));
    expect(button('Tools')).toBeDisabled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe('MenubarSeparator (native)', () => {
  it.each([
    [undefined, { width: '1px', marginLeft: '8px' }],
    ['horizontal', { width: '1px', marginLeft: '8px' }],
    ['vertical', { height: '1px', marginTop: '8px' }],
  ] as const)('divides a bar that is %s', (orientation, shape) => {
    render(<MenubarSeparator orientation={orientation} style={{ opacity: 0.5 }} />);
    const rule = screen.getByRole('separator');
    expect(rule).toHaveStyle({ ...shape, opacity: '0.5' });
    expect(styleOf(rule).backgroundColor).toBe(css(palette.divider));
  });
});
