import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HeaderActions } from './HeaderActions.native';
import type { HeaderActionItem } from './HeaderActions.types.native';
import Add from '../../../icons/glyphs/Add';
import { Icon } from '../../../icons/Icon.native';
import { decomposeColor, recomposeColor } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { headerButtonInk } from '../HeaderButton/HeaderButton.native';

/** A theme colour, in hex or calculated, as jsdom reports it. */
const asRgb = (color: string): string => recomposeColor(decomposeColor(color));

const theme = createUiTheme();
const MORE = 'Mais ações';

const atWidth = (width: number): void => {
  vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });
};
const action = (id: string, text: string, rest: Partial<HeaderActionItem> = {}): HeaderActionItem => ({
  id,
  text,
  icon: <Text testID={`icon-${id}`}>i</Text>,
  ...rest,
});
const NEW = action('new', 'Novo produto');
const EXPORT = action('export', 'Exportar');
const IMPORT = action('import', 'Importar');

const trigger = (): HTMLElement => screen.getByRole('button', { name: MORE });
const openMenu = async (): Promise<void> => {
  fireEvent.click(trigger());
  await screen.findByRole('menu');
};
const buttons = (): (string | null)[] => screen.getAllByRole('button').map((node) => node.getAttribute('aria-label'));
const fillIn = (testId: string): string | null => screen.getByTestId(testId).querySelector('path')?.getAttribute('fill') ?? null;

describe('HeaderActions (native)', () => {
  beforeEach(() => atWidth(1200));
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['nothing declared', []],
    ['every action gated away', [action('a', 'A', { visible: false }), false, null, undefined]],
  ])('draws nothing for %s', (_, actions) => {
    const { container } = render(<HeaderActions actions={actions as HeaderActionItem[]} moreLabel={MORE} />);
    expect(container.childElementCount).toBe(0);
  });

  it('draws one action as a button with no menu trigger', () => {
    render(<HeaderActions actions={[NEW]} moreLabel={MORE} />);
    expect(buttons()).toEqual(['Novo produto']);
  });

  it('counts after the gate: the next action takes the button', () => {
    render(<HeaderActions actions={[{ ...NEW, visible: false }, false, EXPORT]} moreLabel={MORE} />);
    expect(buttons()).toEqual(['Exportar']);
  });

  it('draws the first of many as a button and the rest in the menu, in order', async () => {
    render(<HeaderActions actions={[NEW, EXPORT, IMPORT]} moreLabel={MORE} />);
    expect(buttons()).toEqual(['Novo produto', MORE]);

    await openMenu();
    expect(screen.getAllByRole('menuitem').map((row) => row.getAttribute('aria-label'))).toEqual(['Exportar', 'Importar']);
    expect(screen.getByTestId('icon-export')).toBeInTheDocument();
  });

  it('lays the pair out in one row with the web gap, no wider than it is', () => {
    const { container } = render(<HeaderActions actions={[NEW, EXPORT]} moreLabel={MORE} />);
    expect(container.childElementCount).toBe(1);
    const row = window.getComputedStyle(container.firstElementChild as Element);
    expect(row.flexDirection).toBe('row');
    expect(row.gap || row.columnGap).toBe('8px');
    expect(row.alignSelf).toBe('flex-start');
  });

  it('runs the primary action with no argument', () => {
    const onClick = vi.fn();
    render(<HeaderActions actions={[{ ...NEW, onClick }]} moreLabel={MORE} />);
    fireEvent.click(screen.getByTestId('new'));
    expect(onClick.mock.calls).toEqual([[]]);
  });

  it('runs the picked action once with no argument and closes', async () => {
    const onClick = vi.fn();
    render(<HeaderActions actions={[NEW, { ...EXPORT, onClick }]} moreLabel={MORE} />);
    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Exportar' }));
    expect(onClick.mock.calls).toEqual([[]]);
    await waitFor(() => expect(screen.queryAllByRole('menu')).toHaveLength(0));
  });

  it('holds a disabled action in both places', async () => {
    const onClick = vi.fn();
    render(<HeaderActions actions={[{ ...NEW, onClick, disabled: true }, { ...EXPORT, onClick, disabled: true }]} moreLabel={MORE} />);
    fireEvent.click(screen.getByTestId('new'));
    await openMenu();
    const row = screen.getByRole('menuitem', { name: 'Exportar' });
    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-disabled', 'true');
    expect(onClick).toHaveBeenCalledTimes(0);
  });

  it('says that the trigger opens a menu, and whether it is open', async () => {
    render(<HeaderActions actions={[NEW, EXPORT]} moreLabel={MORE} />);
    const node = trigger();
    expect(node).toHaveAttribute('aria-haspopup', 'menu');
    expect(node).toHaveAttribute('aria-expanded', 'false');
    await openMenu();
    expect(node).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByTestId('header-actions-more-menu-backdrop'));
    expect(node).toHaveAttribute('aria-expanded', 'false');
  });

  it('comes back closed after its actions went away while it was open', async () => {
    const { rerender } = render(<HeaderActions actions={[NEW, EXPORT]} moreLabel={MORE} />);
    await openMenu();
    rerender(<HeaderActions actions={[NEW]} moreLabel={MORE} />);
    expect(screen.queryAllByRole('menu')).toHaveLength(0);
    rerender(<HeaderActions actions={[NEW, EXPORT]} moreLabel={MORE} />);
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryAllByRole('menu')).toHaveLength(0);
  });

  it('keeps the test ids of an action wherever it lands, and prefixes its own', async () => {
    render(<HeaderActions actions={[NEW, EXPORT, { ...IMPORT, dataTestId: 'bring-in' }]} moreLabel={MORE} testIdPrefix="catalog" />);
    expect(screen.getByTestId('new')).toHaveAttribute('role', 'button');
    fireEvent.click(screen.getByTestId('catalog-more-trigger'));
    expect(await screen.findByTestId('catalog-more-menu')).toHaveAttribute('role', 'menu');
    expect(screen.getByTestId('export')).toHaveAttribute('role', 'menuitem');
    expect(screen.getByTestId('bring-in')).toHaveAttribute('role', 'menuitem');
  });

  it('uses the dataTestId of the primary over its id', () => {
    render(<HeaderActions actions={[{ ...NEW, dataTestId: 'create' }]} moreLabel={MORE} />);
    expect(screen.getByTestId('create')).toHaveAttribute('role', 'button');
  });

  it.each([
    [undefined, theme.breakpoints.md - 1, theme.breakpoints.md],
    ['sm', theme.breakpoints.sm - 1, theme.breakpoints.sm],
  ] as const)('collapses both buttons below %s and keeps their names', (collapseBelow, under, from) => {
    atWidth(under);
    const { unmount } = render(<HeaderActions actions={[NEW, EXPORT]} moreLabel={MORE} collapseBelow={collapseBelow} />);
    expect(buttons()).toEqual(['Novo produto', MORE]);
    expect(screen.queryAllByText(/Novo produto|Mais ações/)).toHaveLength(0);
    unmount();

    atWidth(from);
    render(<HeaderActions actions={[NEW, EXPORT]} moreLabel={MORE} collapseBelow={collapseBelow} />);
    expect(screen.getAllByText(/Novo produto|Mais ações/)).toHaveLength(2);
  });

  it('gives the primary its variant and colour, and its house icon the ink of that look', () => {
    const look = { variant: 'outlined', color: 'secondary' } as const;
    render(<HeaderActions actions={[{ ...NEW, ...look, icon: <Icon glyph={Add} testID="add" /> }]} moreLabel={MORE} />);
    expect(fillIn('add')).toBe(headerButtonInk(theme, look));
    expect(headerButtonInk(theme, look)).not.toBe(headerButtonInk(theme, {}));
    expect(window.getComputedStyle(screen.getByTestId('new')).borderTopWidth).toBe('1px');
    expect(window.getComputedStyle(screen.getByTestId('new')).borderTopColor).toBe(asRgb(theme.palette.secondary.main));
  });

  it.each([
    ['a string', '+'],
    ['a number', 7],
    ['a fragment', <>+</>],
  ])('writes %s given as the primary icon in a Text, in the ink of its button', (_, words) => {
    const raw = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<HeaderActions actions={[{ ...NEW, variant: 'outlined', icon: words }]} moreLabel={MORE} />);
    const run = screen.getByText(typeof words === 'number' ? '7' : '+');
    expect(window.getComputedStyle(run).color).toBe(headerButtonInk(theme, { variant: 'outlined' }));
    expect(raw).not.toHaveBeenCalled();
  });

  it('draws the two glyphs of the trigger in the ink of its button', () => {
    render(<HeaderActions actions={[NEW, EXPORT]} moreLabel={MORE} />);
    const fills = [...trigger().querySelectorAll('path')].map((shape) => shape.getAttribute('fill'));
    expect(fills).toEqual([headerButtonInk(theme, {}), headerButtonInk(theme, {})]);
  });

  it('writes the words of an element label in the menu row', async () => {
    render(<HeaderActions actions={[NEW, { ...EXPORT, text: <Text>Exportar tudo</Text> }]} moreLabel={MORE} />);
    await openMenu();
    expect(screen.getByRole('menuitem', { name: 'Exportar tudo' })).toBeInTheDocument();
  });
});
