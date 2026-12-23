import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { Keyboard, Platform, type EmitterSubscription } from 'react-native';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { MultiSelectDropdown } from './index.native';
import type { MultiSelectDropdownProps } from './MultiSelectDropdown.base';
import { drawnAt } from '../../../platform/__tests__/laid-out';
import { themeOnGrounds } from '../../../provider/PageTheme.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { getContrastRatio } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { createUiTheme } from '../../../tokens/theme';
import { inkOn } from '../../form/Button/Button.hover';
import { cardGradient } from '../Card/Card.gradient';
import { menuInks, pillLook, triggerInks } from './MultiSelectDropdown.look.native';

/** jsdom lays nothing out: the window, every box and the trigger's place are given here. */
const WINDOW = { width: 320, height: 568 };
const BOX = { width: 200, height: 100 };
const ANCHOR = { x: 180, y: 40, width: 100, height: 40 };

class LaidOut {
  constructor(private readonly tell: ResizeObserverCallback) {}
  observe(target: Element): void {
    this.tell([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
  unobserve(): void {}
  disconnect(): void {}
}

const setSize = (target: object, sizes: Record<string, number>): void => {
  for (const [key, value] of Object.entries(sizes)) {
    Object.defineProperty(target, key, { configurable: true, get: () => value });
  }
};

const resizeWindow = (width: number, height: number): void => {
  setSize(document.documentElement, { clientWidth: width, clientHeight: height });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
};

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', LaidOut);
  setSize(HTMLElement.prototype, {
    offsetWidth: BOX.width,
    offsetHeight: BOX.height,
    offsetLeft: 0,
    offsetTop: 0,
  });
});

beforeEach(() => {
  resizeWindow(WINDOW.width, WINDOW.height);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    ...ANCHOR,
    left: ANCHOR.x,
    top: ANCHOR.y,
    right: ANCHOR.x + ANCHOR.width,
    bottom: ANCHOR.y + ANCHOR.height,
    toJSON: () => ({}),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(() => {
  vi.unstubAllGlobals();
  for (const key of ['offsetWidth', 'offsetHeight', 'offsetLeft', 'offsetTop']) {
    Reflect.deleteProperty(HTMLElement.prototype, key);
  }
  for (const key of ['clientWidth', 'clientHeight']) Reflect.deleteProperty(document.documentElement, key);
});

const types = (): MultiSelectDropdownProps['options'] => [
  { value: 'bebidas', label: 'Bebidas', count: 12 },
  { value: 'lanches', label: 'Lanches' },
];

const many = (count: number): MultiSelectDropdownProps['options'] =>
  Array.from({ length: count }, (_, index) => ({ value: `item-${index}`, label: `Item ${index}` }));

type Overrides = Partial<MultiSelectDropdownProps> & { initial?: string[] };

/** The control with a selection of its own, as a screen holds it. */
function Held({ initial = [], onToggle, onClear, ...props }: Overrides): React.JSX.Element {
  const [selected, setSelected] = React.useState<ReadonlySet<string>>(() => new Set(initial));
  return (
    <MultiSelectDropdown
      label="Papéis"
      options={types()}
      clearText="Limpar"
      clearLabel="Limpar seleção"
      extraOptionsHeading="Opções"
      data-testid="roles"
      {...props}
      selected={props.selected ?? selected}
      onToggle={(value, checked) => {
        onToggle?.(value, checked);
        setSelected((now) => {
          const next = new Set(now);
          if (checked) next.add(value);
          else next.delete(value);
          return next;
        });
      }}
      onClear={() => {
        onClear?.();
        setSelected(new Set());
      }}
    />
  );
}

const trigger = (): HTMLElement => screen.getByTestId('roles');
const paper = (): HTMLElement => screen.getByTestId('roles-paper');
const option = (name: string): HTMLElement => screen.getByRole('checkbox', { name });
const openMenu = (): void => {
  fireEvent.click(trigger());
};
/** A whole mouse press on the backdrop, as a browser sends one. */
const pressOutside = (): void => {
  const backdrop = screen.getByTestId('roles-backdrop');
  fireEvent.mouseDown(backdrop);
  fireEvent.mouseUp(backdrop);
  fireEvent.click(backdrop);
};
/** A finger down and up on the backdrop, without the mouse events and the click a browser sends after it. */
const touchOutside = (): void => {
  const backdrop = screen.getByTestId('roles-backdrop');
  const finger = { identifier: 1, target: backdrop, clientX: 5, clientY: 5, pageX: 5, pageY: 5 };
  fireEvent.touchStart(backdrop, { touches: [finger], changedTouches: [finger] });
  fireEvent.touchEnd(backdrop, { touches: [], changedTouches: [finger] });
};
const closed = (): Promise<void> => waitFor(() => expect(screen.queryByTestId('roles-paper')).toBeNull());
const search = (): HTMLInputElement => screen.getByTestId('roles-search') as HTMLInputElement;
const type = (value: string): void => {
  fireEvent.change(search(), { target: { value } });
};
const css = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);
const rgb = (color: string): string => {
  const probe = document.createElement('div');
  probe.style.color = color;
  return probe.style.color.replaceAll(' ', '');
};
const paintOf = (color: string): string => color.replaceAll(' ', '').replace(/^rgba\((\d+,\d+,\d+),1(\.00)?\)$/, 'rgb($1)');
const sameColor = (painted: string, expected: string): void => {
  expect(paintOf(painted)).toBe(paintOf(rgb(expected)));
};

describe('MultiSelectDropdown (native) triggers', () => {
  it('names the inline trigger by the selection: all, one, the first and how many more', () => {
    const { rerender } = render(<Held selected={new Set()} />);
    expect(screen.getByText('Papéis:')).toBeInTheDocument();
    expect(trigger()).toHaveTextContent('All');
    rerender(<Held selected={new Set()} allLabel="Todas" />);
    expect(trigger()).toHaveTextContent('Todas');
    rerender(<Held selected={new Set(['lanches'])} allLabel="Todas" />);
    expect(trigger()).toHaveTextContent('Lanches');
    rerender(<Held selected={new Set(['lanches', 'bebidas'])} allLabel="Todas" />);
    expect(trigger()).toHaveTextContent('Todas');
    rerender(<Held selected={new Set(['lanches', 'bebidas'])} options={many(3).concat(types())} />);
    expect(trigger()).toHaveTextContent('Lanches (+1)');
    rerender(<Held selected={new Set(['gone'])} allLabel="Todas" />);
    expect(trigger()).toHaveTextContent('Todas');
  });

  it.each(['inline', 'stacked', 'pill'] as const)(
    'says on the %s trigger that it has a menu, and whether it is open',
    (layoutName) => {
      render(<Held layout={layoutName} />);
      expect(trigger()).toHaveAttribute('aria-haspopup', 'menu');
      expect(trigger()).toHaveAttribute('aria-expanded', 'false');
      openMenu();
      expect(trigger()).toHaveAttribute('aria-expanded', 'true');
      expect(paper()).toBeInTheDocument();
    },
  );

  it('names the stacked trigger by label and value, under a visible label', () => {
    render(<Held layout="stacked" allLabel="Todas" />);
    expect(screen.getByRole('button', { name: 'Papéis Todas' })).toBe(trigger());
    expect(screen.getByText('Papéis')).toBeInTheDocument();
    expect(trigger()).toHaveTextContent('Todas');
  });

  it('counts the selection on the pill and offers to clear it only then', async () => {
    const onClear = vi.fn();
    const onOpenChange = vi.fn();
    render(<Held layout="pill" onClear={onClear} onOpenChange={onOpenChange} />);
    expect(trigger()).toHaveTextContent(/^Papéis$/);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Limpar seleção' })).toBeNull());
    openMenu();
    fireEvent.click(option('Lanches'));
    pressOutside();
    await closed();
    expect(trigger()).toHaveTextContent('Papéis (1)');
    onOpenChange.mockClear();
    const cross = screen.getByRole('button', { name: 'Limpar seleção' });
    expect(cross).toBe(screen.getByTestId('roles-clear'));
    expect(trigger()).not.toContainElement(cross);
    fireEvent.click(cross);
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveTextContent(/^Papéis$/);
  });

  it('tints and outlines the pill, cross included, only while something is selected', () => {
    const theme = createUiTheme();
    const { rerender } = render(<Held layout="pill" selected={new Set()} />);
    const rest = pillLook(theme, false);
    sameColor(css(trigger()).backgroundColor, rest.ground);
    sameColor(css(trigger()).borderTopColor, rest.edge);
    expect(css(trigger()).paddingLeft).toBe(`${theme.spacing(1.5)}px`);
    rerender(<Held layout="pill" selected={new Set(['lanches'])} />);
    const active = pillLook(theme, true);
    sameColor(css(trigger()).backgroundColor, active.ground);
    sameColor(css(trigger()).borderTopColor, theme.palette.primary.main);
    expect(css(trigger()).paddingLeft).toBe(`${theme.spacing(0.5)}px`);
    const cross = css(screen.getByTestId('roles-clear'));
    expect(cross.width).toBe('40px');
    sameColor(cross.backgroundColor, active.ground);
    for (const side of [cross.borderTopColor, cross.borderBottomColor, cross.borderLeftColor]) {
      sameColor(side, active.edge);
    }
  });

  it('outlines the stacked field in the field edge on its paper', () => {
    const theme = createUiTheme();
    render(<Held layout="stacked" />);
    sameColor(css(trigger()).borderTopColor, resolveFieldEdge(theme.palette.divider, theme.palette.background.paper, theme.contrast.nonText));
    expect(css(trigger()).borderTopWidth).toBe('1px');
    sameColor(css(trigger()).backgroundColor, theme.palette.background.paper);
  });

  it.each([
    ['inline', 14, '600'],
    ['stacked', 14, '400'],
    ['pill', 13, '600'],
  ] as const)('writes the %s trigger at the web size and weight, on one line', (layoutName, size, weight) => {
    render(<Held layout={layoutName} selected={new Set(['lanches'])} />);
    const text = within(trigger()).getByText(layoutName === 'pill' ? 'Papéis (1)' : 'Lanches');
    expect(text.style.fontSize).toBe(`${size}px`);
    expect(text.style.fontWeight).toBe(weight);
    expect(css(text).textOverflow).toBe('ellipsis');
  });

  it('works without a test id', async () => {
    render(<Held data-testid={undefined} layout="pill" initial={['lanches']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Papéis (1)' }));
    expect(option('Lanches')).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('[data-testid*="undefined"]')).toBeNull());
  });
});

describe('MultiSelectDropdown (native) menu', () => {
  it('draws one checkbox per option, named with its count and saying whether it is checked', () => {
    render(<Held initial={['lanches']} />);
    openMenu();
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(option('Bebidas (12)')).toHaveAttribute('aria-checked', 'false');
    expect(option('Lanches')).toHaveAttribute('aria-checked', 'true');
    expect(option('Bebidas (12)')).toHaveTextContent('Bebidas (12)');
    expect(css(option('Lanches')).minHeight).toBe('48px');
  });

  it('stays open while options are toggled, and tells the caller each change', () => {
    const onToggle = vi.fn();
    render(<Held onToggle={onToggle} />);
    openMenu();
    fireEvent.click(option('Bebidas (12)'));
    expect(onToggle).toHaveBeenLastCalledWith('bebidas', true);
    expect(option('Bebidas (12)')).toHaveAttribute('aria-checked', 'true');
    expect(trigger()).toHaveTextContent('Bebidas');
    fireEvent.click(option('Bebidas (12)'));
    expect(onToggle).toHaveBeenLastCalledWith('bebidas', false);
    expect(paper()).toBeInTheDocument();
  });

  it('toggles once from a keyboard with Space, without scrolling the list, and with no other key', () => {
    const onToggle = vi.fn();
    render(<Held onToggle={onToggle} />);
    openMenu();
    expect(fireEvent.keyDown(option('Lanches'), { key: 'a' })).toBe(true);
    expect(onToggle).not.toHaveBeenCalled();
    // `false`: the default, a browser scrolling the list, was prevented.
    expect(fireEvent.keyDown(option('Lanches'), { key: ' ' })).toBe(false);
    fireEvent.keyUp(option('Lanches'), { key: ' ' });
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith('lanches', true);
  });

  it('toggles once while Space is held, and keeps the list still', () => {
    const onToggle = vi.fn();
    render(<Held onToggle={onToggle} />);
    openMenu();
    expect(fireEvent.keyDown(option('Lanches'), { key: ' ' })).toBe(false);
    expect(fireEvent.keyDown(option('Lanches'), { key: ' ', repeat: true })).toBe(false);
    fireEvent.keyUp(option('Lanches'), { key: ' ' });
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  /** Where the keys of a held Enter go once the menu it opened has taken the focus. */
  const focused = (): Element => document.activeElement as Element;

  it('presses no row with an Enter that was already held as the row took the focus', async () => {
    const onToggle = vi.fn();
    render(<Held onToggle={onToggle} />);
    openMenu();
    await waitFor(() => expect(option('Bebidas (12)')).toHaveFocus());
    // The key let go without a repeat: its keydown was the trigger's.
    fireEvent.keyUp(focused(), { key: 'Enter' });
    fireEvent.keyDown(focused(), { key: 'Enter', repeat: true });
    fireEvent.keyDown(focused(), { key: 'Enter', repeat: true });
    fireEvent.keyUp(focused(), { key: 'Enter' });
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('presses a row once with an Enter first pressed on it, however long it is held', () => {
    const onToggle = vi.fn();
    render(<Held onToggle={onToggle} />);
    openMenu();
    fireEvent.keyDown(option('Lanches'), { key: 'Enter' });
    fireEvent.keyDown(option('Lanches'), { key: 'Enter', repeat: true });
    fireEvent.keyUp(option('Lanches'), { key: 'Enter' });
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith('lanches', true);
  });

  it('keeps a held Enter off the rows of a searchable menu, whose field takes the focus', async () => {
    const onToggle = vi.fn();
    render(<Held searchable onToggle={onToggle} />);
    openMenu();
    await waitFor(() => expect(search()).toHaveFocus());
    fireEvent.keyDown(focused(), { key: 'Enter', repeat: true });
    fireEvent.keyUp(focused(), { key: 'Enter' });
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('draws the box as a picture, out of reach of a screen reader, the keyboard and the pointer', () => {
    render(<Held initial={['lanches']} />);
    openMenu();
    const box = within(option('Lanches')).getByRole('checkbox', { hidden: true });
    expect(box).toHaveAttribute('aria-checked', 'true');
    expect(box).toHaveAttribute('tabindex', '-1');
    const holder = box.closest('[aria-hidden="true"]') as HTMLElement;
    expect(css(holder).pointerEvents).toBe('none');
    expect(css(holder).marginTop).toBe('-9px');
  });

  it('follows options that change while it is open', async () => {
    const { rerender } = render(<Held />);
    openMenu();
    rerender(<Held options={[{ value: 'doces', label: 'Doces' }]} />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(option('Doces')).toBeInTheDocument();
    rerender(<Held options={[]} />);
    await waitFor(() => expect(screen.queryByRole('checkbox')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('roles-no-results')).toBeNull());
    expect(screen.getByTestId('roles-clear')).toBeInTheDocument();
  });

  it('is named by the label for a screen reader', () => {
    render(<Held />);
    openMenu();
    expect(screen.getByRole('dialog', { name: 'Papéis' })).toContainElement(paper());
  });

  it('puts the focus on the first option, as the web menu, and never on the backdrop', async () => {
    render(<Held />);
    openMenu();
    await waitFor(() => expect(option('Bebidas (12)')).toHaveFocus());
  });

  it.each([false, true])('gives the focus back to the trigger on close, searchable: %s', async (searchable) => {
    render(<Held searchable={searchable} />);
    for (const dismiss of [pressOutside, () => fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' })]) {
      openMenu();
      await waitFor(() => expect(searchable ? search() : option('Bebidas (12)')).toHaveFocus());
      dismiss();
      await closed();
      await waitFor(() => expect(trigger()).toHaveFocus());
    }
  });

  it('closes on the click that follows a touch outside, not before, so nothing under the menu gets it', async () => {
    render(<Held />);
    openMenu();
    touchOutside();
    // Still covering the screen: the click the browser sends next lands here.
    expect(screen.getByTestId('roles-backdrop')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('roles-backdrop'));
    await closed();
  });

  it('closes on the first mouse press after a touch dismissal', async () => {
    render(<Held />);
    openMenu();
    touchOutside();
    // The browser's click after the touch, if the backdrop is still there to take it.
    fireEvent.click(screen.queryByTestId('roles-backdrop') ?? document.body);
    await closed();
    openMenu();
    pressOutside();
    await closed();
  });

  it('answers the touch itself on a device, which sends no click', async () => {
    const os = vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    try {
      render(<Held />);
      openMenu();
      touchOutside();
      await closed();
    } finally {
      os.mockRestore();
      // react-native-web ignores the mouse after a touch until a `mouseup`, which jsdom will not send by itself.
      fireEvent.mouseUp(document.body);
    }
  });

  it('closes on a press outside and on Back, saying so, and not on a press inside', async () => {
    const onOpenChange = vi.fn();
    render(<Held onOpenChange={onOpenChange} />);
    openMenu();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    fireEvent.click(paper());
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('roles-backdrop')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('roles-backdrop')).not.toHaveAttribute('tabindex');
    const cover = css(screen.getByTestId('roles-backdrop'));
    expect([cover.position, cover.top, cover.right, cover.bottom, cover.left]).toEqual(['absolute', '0px', '0px', '0px', '0px']);
    pressOutside();
    await closed();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    openMenu();
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    await closed();
    expect(onOpenChange).toHaveBeenCalledTimes(4);
  });

  it('goes without a word when it is taken off the screen while open', () => {
    const onOpenChange = vi.fn();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { unmount } = render(<Held onOpenChange={onOpenChange} />);
    openMenu();
    unmount();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });
});

describe('MultiSelectDropdown (native) search', () => {
  it('comes by itself past eight options, unless the caller says otherwise', async () => {
    const { rerender } = render(<Held options={many(8)} />);
    openMenu();
    await waitFor(() => expect(screen.queryByTestId('roles-search')).toBeNull());
    rerender(<Held options={many(9)} />);
    expect(search()).toHaveAttribute('placeholder', 'Search…');
    expect(search()).toHaveAccessibleName('Search…');
    rerender(<Held options={many(9)} searchable={false} />);
    await waitFor(() => expect(screen.queryByTestId('roles-search')).toBeNull());
    rerender(<Held options={many(2)} searchable searchPlaceholder="Buscar…" />);
    expect(search()).toHaveAttribute('placeholder', 'Buscar…');
  });

  it('takes the focus as the menu opens, with its icon beside it', async () => {
    render(<Held searchable />);
    openMenu();
    await waitFor(() => expect(search()).toHaveFocus());
    // In a browser the `Modal`'s focus trap gives it too; a device has only the prop.
    expect(handed(search(), 'autoFocus')).toBe(true);
    expect(search().parentElement?.querySelector('svg')).not.toBeNull();
    expect(search().parentElement?.querySelector('svg')).toHaveAttribute('width', '16');
  });

  it('filters by label in any case, and says when nothing matches', async () => {
    render(<Held searchable />);
    openMenu();
    type('  LAN ');
    await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(1));
    expect(option('Lanches')).toBeInTheDocument();
    type('zzz');
    await waitFor(() => expect(screen.queryByRole('checkbox')).toBeNull());
    expect(screen.getByTestId('roles-no-results')).toHaveTextContent('No results');
  });

  it('says it with the caller words', async () => {
    render(<Held searchable noResultsLabel="Nenhum resultado" />);
    openMenu();
    type('zzz');
    await waitFor(() => expect(screen.getByTestId('roles-no-results')).toHaveTextContent('Nenhum resultado'));
  });

  it('forgets the search when it closes', async () => {
    render(<Held searchable />);
    openMenu();
    type('lan');
    pressOutside();
    await closed();
    openMenu();
    expect(search().value).toBe('');
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
  });

  it('scrolls all sixty options between a search and a footer that stay put', () => {
    render(<Held options={many(60)} />);
    openMenu();
    expect(screen.getAllByRole('checkbox')).toHaveLength(60);
    const list = screen.getByRole('checkbox', { name: 'Item 59' }).parentElement?.parentElement as HTMLElement;
    expect(css(list).overflowY).toBe('auto');
    expect(css(list).flexGrow).toBe('0');
    expect(css(list).flexShrink).toBe('1');
    expect(list).not.toContainElement(search());
    expect(list).not.toContainElement(screen.getByTestId('roles-clear'));
  });

  it('pads the top of a list that has no search above it', () => {
    const { rerender } = render(<Held />);
    openMenu();
    const content = (): HTMLElement => option('Lanches').parentElement as HTMLElement;
    expect(css(content()).paddingTop).toBe('8px');
    rerender(<Held searchable />);
    expect(css(content()).paddingTop).not.toBe('8px');
  });
});

describe('MultiSelectDropdown (native) options section and clear', () => {
  it('draws the extra toggles under their heading, whatever the search says', () => {
    const onCheckedChange = vi.fn();
    render(
      <Held searchable extraOptions={[{ id: 'archived', label: 'Arquivados', checked: false, onCheckedChange }]} />,
    );
    openMenu();
    expect(screen.getByRole('heading', { name: 'Opções' })).toBeInTheDocument();
    type('zzz');
    fireEvent.click(option('Arquivados'));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(paper()).toBeInTheDocument();
  });

  it('ticks an extra toggle that is on', () => {
    render(<Held extraOptions={[{ id: 'x', label: 'Extra', checked: true, onCheckedChange: vi.fn() }]} />);
    openMenu();
    expect(option('Extra')).toHaveAttribute('aria-checked', 'true');
  });

  it('has no section when there is no extra toggle', async () => {
    const { rerender } = render(<Held />);
    openMenu();
    await waitFor(() => expect(screen.queryByText('Opções')).toBeNull());
    rerender(<Held extraOptions={[]} />);
    await waitFor(() => expect(screen.queryByText('Opções')).toBeNull());
  });

  it('clears the selection and closes', async () => {
    const onClear = vi.fn();
    const onOpenChange = vi.fn();
    render(<Held initial={['lanches']} onClear={onClear} onOpenChange={onOpenChange} />);
    openMenu();
    expect(screen.getByRole('button', { name: 'Limpar' })).toBe(screen.getByTestId('roles-clear'));
    fireEvent.click(screen.getByTestId('roles-clear'));
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await closed();
  });

  it('has nothing to clear until something is selected or an extra is on', () => {
    const onClear = vi.fn();
    const extra = (checked: boolean) => [{ id: 'x', label: 'Extra', checked, onCheckedChange: vi.fn() }];
    const { rerender } = render(<Held onClear={onClear} extraOptions={extra(false)} />);
    openMenu();
    expect(screen.getByTestId('roles-clear')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByTestId('roles-clear'));
    expect(onClear).not.toHaveBeenCalled();
    rerender(<Held onClear={onClear} extraOptions={extra(true)} />);
    expect(screen.getByTestId('roles-clear')).not.toHaveAttribute('aria-disabled', 'true');
  });
});

describe('MultiSelectDropdown (native) placement', () => {
  const at = (x: number, y: number): Promise<void> => waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: x, top: y }));

  it.each(['inline', 'pill'] as const)('opens under the %s trigger, right edges flush', async (layoutName) => {
    render(<Held layout={layoutName} />);
    openMenu();
    await at(ANCHOR.x + ANCHOR.width - BOX.width, ANCHOR.y + ANCHOR.height);
    expect(css(paper()).minWidth).toBe('180px');
    expect(css(paper()).maxWidth).toBe(`${WINDOW.width - 32}px`);
    expect(css(paper()).maxHeight).toBe('360px');
  });

  it('keeps the gap from the window edge', async () => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue({
      x: 8, y: 40, left: 8, top: 40, width: 40, height: 40, right: 48, bottom: 80, toJSON: () => ({}),
    });
    render(<Held />);
    openMenu();
    await at(16, 80);
  });

  it('opens a stacked select as wide as its trigger, left edges flush', async () => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue({
      x: 20, y: 40, left: 20, top: 40, width: 240, height: 40, right: 260, bottom: 80, toJSON: () => ({}),
    });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(240);
    render(<Held layout="stacked" />);
    openMenu();
    await at(20, 80);
    await waitFor(() => expect(css(paper()).width).toBe('240px'));
  });

  it('grows a stacked menu to the right when it is wider than its trigger', async () => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue({
      x: 100, y: 40, left: 100, top: 40, width: 100, height: 40, right: 200, bottom: 80, toJSON: () => ({}),
    });
    render(<Held layout="stacked" />);
    openMenu();
    await at(100, 80);
  });

  it('takes the room a rotated window has', async () => {
    render(<Held />);
    openMenu();
    resizeWindow(568, 320);
    await waitFor(() => expect(css(paper()).maxHeight).toBe(`${320 - 32}px`));
    expect(css(paper()).maxWidth).toBe(`${568 - 32}px`);
  });

  it('paints the popover paper', () => {
    render(<Held />);
    openMenu();
    const theme = createUiTheme();
    sameColor(css(paper()).backgroundColor, theme.palette.background.paper);
    expect(css(paper()).borderTopLeftRadius).toBe(`${theme.radius.md}px`);
    expect(css(paper()).overflowX).toBe('hidden');
  });

  describe('with the keyboard up', () => {
    const listeners = new Map<string, (event: unknown) => void>();

    beforeEach(() => {
      listeners.clear();
      // The full-window view is the paper's parent: it is as tall as the window.
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
        return this.querySelector(':scope > [data-testid="roles-paper"]') ? WINDOW.height : BOX.height;
      });
      vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
        listeners.set(name, listener as (event: unknown) => void);
        return { remove: () => listeners.delete(name) } as unknown as EmitterSubscription;
      });
    });

    const keyboard = (event: 'keyboardDidShow' | 'keyboardDidHide', screenY: number): void => {
      act(() => {
        listeners.get(event)?.({ endCoordinates: { screenY } });
      });
    };

    it('fits above it and moves up as far as it must, then back', async () => {
      render(<Held searchable />);
      openMenu();
      await at(80, 80);
      keyboard('keyboardDidShow', 200);
      // Room from the gap to the gap above the keyboard: 200 - 2 * 16.
      await waitFor(() => expect(css(paper()).maxHeight).toBe('168px'));
      // It would end at 80 + 100, four under 200 - 16 less than that: nothing to lift.
      expect(css(paper()).top).toBe('0px');
      keyboard('keyboardDidShow', 150);
      await waitFor(() => expect(css(paper()).top).toBe('-46px'));
      keyboard('keyboardDidHide', 0);
      await waitFor(() => expect(css(paper()).maxHeight).toBe('360px'));
      expect(css(paper()).top).toBe('0px');
    });
  });
});

describe('MultiSelectDropdown (native) inks', () => {
  const ratio = (ink: string, ground: string): number => getContrastRatio(inkOn(ink, ground), ground);

  it.each(['light', 'dark'] as const)('holds every label at 4.5:1 on its ground in %s', (mode) => {
    const theme = createUiTheme({ mode });
    const { paper: card, default: page } = theme.palette.background;
    const triggers = triggerInks(theme);
    for (const ink of [triggers.text, triggers.muted]) {
      expect(ratio(ink, card)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(ink, page)).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(triggers.fieldMuted, card)).toBeGreaterThanOrEqual(4.5);
    for (const active of [false, true]) {
      const pill = pillLook(theme, active);
      const grounds = active ? [inkOn(pill.ground, card), inkOn(pill.ground, page)] : [card];
      for (const ground of grounds) {
        expect(ratio(pill.text, ground)).toBeGreaterThanOrEqual(4.5);
        expect(ratio(pill.cross, ground)).toBeGreaterThanOrEqual(3);
      }
    }
    const menu = menuInks(theme, card);
    for (const ground of [card, menu.pressed]) {
      expect(ratio(menu.text, ground)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(menu.muted, ground)).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(menu.clear, card)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['light', 'dark'] as const)('holds every label at the ratio the theme declares in %s', (mode) => {
    const theme = createUiTheme({ mode, contrast: { text: 7 }, palette: { primary: '#0E9F6E' } });
    const { paper: card, default: page } = theme.palette.background;
    const { text: min, nonText } = theme.contrast;
    expect(min).toBe(7);
    const triggers = triggerInks(theme);
    const menu = menuInks(theme, card);
    const pill = pillLook(theme, true);
    const read: Array<[string, string]> = [
      ...[card, page].flatMap((ground): Array<[string, string]> => [[triggers.text, ground], [triggers.muted, ground]]),
      [triggers.fieldMuted, card],
      ...[card, menu.pressed].flatMap((ground): Array<[string, string]> => [[menu.text, ground], [menu.muted, ground]]),
      [menu.clear, card],
      ...[card, page].map((ground): [string, string] => [pill.text, inkOn(pill.ground, ground)]),
    ];
    for (const [ink, ground] of read) expect(ratio(ink, ground)).toBeGreaterThanOrEqual(min);
    for (const ground of [card, page]) expect(ratio(pill.cross, inkOn(pill.ground, ground))).toBeGreaterThanOrEqual(nonText);
  });

  /** A theme whose own secondary ink and divider fail everywhere, so a skipped hold shows. */
  const faint = () => {
    const base = createUiTheme();
    const pale = base.palette.background.paper;
    return {
      ...base,
      palette: {
        ...base.palette,
        text: { ...base.palette.text, primary: pale, secondary: pale },
        primary: { ...base.palette.primary, main: pale },
      },
    };
  };
  it('holds every ink on its ground when the theme one would vanish into it', () => {
    const theme = faint();
    const { paper: card, default: page } = theme.palette.background;
    const triggers = triggerInks(theme);
    const menu = menuInks(theme, card);
    const pill = pillLook(theme, false);
    for (const ink of [triggers.text, triggers.muted]) expect(ratio(ink, page)).toBeGreaterThanOrEqual(4.5);
    for (const ink of [triggers.fieldMuted, menu.text, menu.muted, menu.clear, pill.text]) {
      expect(ratio(ink, card)).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(pill.cross, card)).toBeGreaterThanOrEqual(3);
  });

  it.each(['light', 'dark'] as const)('outlines the resting pill at 3:1 on its paper in %s', (mode) => {
    const theme = createUiTheme({ mode });
    expect(theme.mode).toBe(mode);
    render(
      <UiProvider theme={theme}>
        <Held layout="pill" />
      </UiProvider>,
    );
    expect(ratio(css(trigger()).borderTopColor, theme.palette.background.paper)).toBeGreaterThanOrEqual(3);
  });

  it('keeps a pressed row legible under an ink that only just passes on the paper', () => {
    const base = createUiTheme();
    const card = base.palette.background.paper;
    const edgy = '#767676';
    const theme = {
      ...base,
      palette: {
        ...base.palette,
        background: { paper: card, default: card },
        text: { ...base.palette.text, primary: edgy, secondary: edgy },
        action: { ...base.palette.action, hover: 'rgba(0, 0, 0, 0.1)' },
      },
    };
    const menu = menuInks(theme, card);
    const pressed = inkOn(theme.palette.action.hover, card);
    expect(menu.pressed).toBe(pressed);
    expect(ratio(edgy, card)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(edgy, pressed)).toBeLessThan(4.5);
    expect(ratio(menu.text, pressed)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(menu.muted, pressed)).toBeGreaterThanOrEqual(4.5);
  });

  it('tints the pill while something is selected', () => {
    const { rerender } = render(<Held layout="pill" />);
    const theme = createUiTheme();
    sameColor(css(trigger()).backgroundColor, theme.palette.background.paper);
    rerender(<Held layout="pill" selected={new Set(['lanches'])} />);
    sameColor(css(trigger()).backgroundColor, theme.palette.action.selected);
  });

  const paints = (text: string, ink: string): void => sameColor(css(screen.getByText(text)).color, ink);

  it('keeps the trigger and the clear action legible over the wash a press paints', () => {
    const base = createUiTheme();
    const card = base.palette.background.paper;
    // Just legible on white, and no longer so under a tenth of black.
    const edgy = '#767676';
    const theme = {
      ...base,
      palette: {
        ...base.palette,
        background: { paper: card, default: card },
        text: { ...base.palette.text, primary: edgy, secondary: edgy },
        neutral: { ...base.palette.neutral, main: '#000000' },
      },
    };
    const washed = inkOn('rgba(0, 0, 0, 0.1)', card);
    expect(ratio(edgy, card)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(edgy, washed)).toBeLessThan(4.5);
    expect(ratio(triggerInks(theme).text, washed)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(menuInks(theme, card).clear, washed)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['light', 'dark'] as const)('reads on every stop of a gradient Card in %s', (mode) => {
    const page = createUiTheme({ mode, contrast: { text: 7 }, palette: { primary: 'rgba(21, 101, 192, 0.4)' } });
    const stops = cardGradient(page, [page.palette.primary, page.palette.secondary], false).grounds;
    const theme = themeOnGrounds(page, stops);
    const inks = triggerInks(theme);
    const card = theme.palette.background.paper;
    for (const stop of stops) {
      expect(ratio(inks.text, stop)).toBeGreaterThanOrEqual(7);
      expect(ratio(inks.muted, stop)).toBeGreaterThanOrEqual(7);
    }
    expect(ratio(inks.fieldText, card)).toBeGreaterThanOrEqual(7);
    expect(ratio(inks.fieldMuted, card)).toBeGreaterThanOrEqual(7);
  });

  it('paints each inline and menu text in the held ink, not the theme one', () => {
    const theme = faint();
    render(
      <UiProvider theme={theme}>
        <Held
          searchable
          initial={['bebidas']}
          extraOptions={[{ id: 'x', label: 'Extra', checked: false, onCheckedChange: vi.fn() }]}
        />
      </UiProvider>,
    );
    const inks = triggerInks(theme);
    paints('Papéis:', inks.muted);
    sameColor(css(within(trigger()).getByText('Bebidas')).color, inks.text);
    openMenu();
    const surface = css(paper()).backgroundColor;
    const menu = menuInks(theme, surface);
    paints('Extra', menu.text);
    paints('(12)', menu.muted);
    paints('Opções', menu.muted);
    paints('Limpar', menu.clear);
    sameColor(search().parentElement?.querySelector('svg')?.getAttribute('fill') ?? '', menu.muted);
    type('zzz');
    paints('No results', menu.muted);
  });

  it('paints the stacked and pill texts in the held inks', () => {
    const theme = faint();
    const { rerender } = render(
      <UiProvider theme={theme}>
        <Held layout="stacked" />
      </UiProvider>,
    );
    paints('Papéis', triggerInks(theme).muted);
    paints('All', triggerInks(theme).text);
    sameColor(trigger().querySelector('svg')?.getAttribute('fill') ?? '', triggerInks(theme).fieldMuted);
    rerender(
      <UiProvider theme={theme}>
        <Held layout="pill" selected={new Set(['lanches'])} />
      </UiProvider>,
    );
    const pill = pillLook(theme, true);
    paints('Papéis (1)', pill.text);
    sameColor(trigger().querySelector('svg')?.getAttribute('fill') ?? '', pill.text);
    sameColor(screen.getByTestId('roles-clear').querySelector('svg')?.getAttribute('fill') ?? '', pill.cross);
  });
});

/** A prop react-native-web draws nothing for, read where it was handed over: up from the DOM node. */
const handed = (element: Element, name: string, type?: string): unknown => {
  type Fiber = { memoizedProps: Record<string, unknown>; return: Fiber | null };
  const key = Object.keys(element).find((k) => k.startsWith('__reactFiber')) as string;
  const climb = (node: Fiber | null): unknown => {
    const prop = node?.memoizedProps[name];
    const found = type === undefined ? prop !== undefined : typeof prop === type;
    return node === null || found ? prop : climb(node.return);
  };
  return climb((element as unknown as Record<string, Fiber | null>)[key] ?? null);
};

/** Every side or property asked for, as the browser computes it. */
const styleOf = (element: Element, ...names: string[]): string[] =>
  names.map((name) => css(element).getPropertyValue(name));

describe('MultiSelectDropdown (native) measures', () => {
  const theme = createUiTheme();
  const px = (units: number): string => `${theme.spacing(units)}px`;
  const holder = (element: Element): HTMLElement => element.parentElement as HTMLElement;

  it('lays the inline trigger out as a row that gives way', () => {
    render(<Held selected={new Set(['lanches'])} />);
    const name = screen.getByText('Papéis:');
    expect(styleOf(holder(name), 'flex-direction', 'align-items', 'align-self', 'max-width', 'gap')).toEqual([
      'row', 'center', 'flex-start', '100%', px(1),
    ]);
    expect(styleOf(name, 'text-overflow', 'flex-shrink', 'min-width')).toEqual(['ellipsis', '1', '0px']);
    expect(name.style.fontSize).toBe('14px');
    // The value gives way long before the label, down to what keeps it readable.
    expect(styleOf(trigger(), 'flex-shrink', 'min-width', 'padding-left', 'padding-right', 'gap')).toEqual([
      '1000000', '80px', px(1), px(1), px(0.5),
    ]);
    // A text button: no fill and no outline of its own.
    expect(styleOf(trigger(), 'background-color', 'border-top-width')).toEqual(['rgba(0, 0, 0, 0)', '0px']);
    const value = within(trigger()).getByText('Lanches');
    expect(styleOf(value, 'flex-shrink', 'min-width')).toEqual(['1', '0px']);
    expect(trigger().querySelector('svg')).toHaveAttribute('width', '14');
    // The chevron comes after the words.
    expect(value.compareDocumentPosition(trigger().querySelector('svg') as Element)).toBe(4);
  });

  it('lays the stacked trigger out as a field across its column', () => {
    render(<Held layout="stacked" />);
    const name = screen.getByText('Papéis');
    expect(styleOf(holder(name), 'align-self', 'gap')).toEqual(['stretch', px(1)]);
    expect([name.style.fontSize, name.style.fontWeight]).toEqual(['12px', '500']);
    expect(styleOf(trigger(), 'align-self', 'padding-left', 'padding-right')).toEqual(['stretch', px(1.5), px(1.5)]);
    const value = within(trigger()).getByText('All');
    expect(styleOf(value, 'flex-grow', 'text-align')).toEqual(['1', 'left']);
    expect(trigger().querySelector('svg')).toHaveAttribute('width', '18');
    expect(value.compareDocumentPosition(trigger().querySelector('svg') as Element)).toBe(4);
  });

  it('lays the pill out as one row, its cross joined to the left end', () => {
    render(<Held layout="pill" selected={new Set(['lanches'])} />);
    expect(styleOf(holder(trigger()), 'flex-direction', 'align-self', 'max-width')).toEqual(['row', 'flex-start', '100%']);
    expect(styleOf(trigger(), 'flex-shrink', 'min-width', 'padding-right')).toEqual(['1', '0px', px(1.5)]);
    expect(
      styleOf(trigger(), 'border-left-width', 'border-top-left-radius', 'border-bottom-left-radius'),
    ).toEqual(['0px', '0px', '0px']);
    const value = within(trigger()).getByText('Papéis (1)');
    expect(styleOf(value, 'flex-shrink', 'min-width')).toEqual(['1', '0px']);
    const chevron = trigger().querySelector('svg') as Element;
    expect(chevron).toHaveAttribute('width', '16');
    expect(value.compareDocumentPosition(chevron)).toBe(4);
    const cross = screen.getByTestId('roles-clear');
    expect(cross.compareDocumentPosition(trigger())).toBe(4);
    const radius = `${createUiTheme().radius.field}px`;
    expect(
      styleOf(cross, 'border-top-width', 'border-bottom-width', 'border-left-width', 'border-right-width'),
    ).toEqual(['1px', '1px', '1px', '0px']);
    expect(styleOf(cross, 'border-top-left-radius', 'border-bottom-left-radius')).toEqual([radius, radius]);
    expect(styleOf(cross, 'align-items', 'justify-content')).toEqual(['center', 'center']);
    expect(cross.querySelector('svg')).toHaveAttribute('width', '14');
  });

  it('writes every word in the family of the theme', async () => {
    const themed = { ...theme, typography: { ...theme.typography, fontFamily: 'Courier' } };
    const family = (text: string): string => screen.getByText(text).style.fontFamily;
    const view = (layout: 'inline' | 'stacked' | 'pill', searchable = false) => (
      <UiProvider theme={themed}>
        <Held
          layout={layout}
          searchable={searchable}
          selected={new Set(['lanches'])}
          extraOptions={[{ id: 'x', label: 'Extra', checked: false, onCheckedChange: vi.fn() }]}
        />
      </UiProvider>
    );
    const { rerender } = render(view('inline', true));
    expect([family('Papéis:'), family('Lanches')]).toEqual(['Courier', 'Courier']);
    openMenu();
    expect(['Extra', 'Opções', 'Limpar'].map(family)).toEqual(['Courier', 'Courier', 'Courier']);
    type('zzz');
    await waitFor(() => expect(family('No results')).toBe('Courier'));
    rerender(view('stacked'));
    expect([family('Papéis'), family('Lanches')]).toEqual(['Courier', 'Courier']);
    rerender(view('pill'));
    expect(family('Papéis (1)')).toBe('Courier');
  });

  it('draws a row as the web menu item', () => {
    render(<Held />);
    openMenu();
    const row = option('Bebidas (12)');
    expect(
      styleOf(row, 'flex-direction', 'align-items', 'gap', 'padding-left', 'padding-right', 'padding-top', 'padding-bottom'),
    ).toEqual(['row', 'center', px(1), px(2), px(2), px(0.75), px(0.75)]);
    const words = within(row).getByText('Bebidas', { exact: false, selector: '[dir="auto"]' });
    expect(words.style.fontSize).toBe('16px');
    // A word longer than the row breaks: without the floor at 0 it runs past the panel's edge.
    expect(styleOf(words, 'flex-shrink', 'flex-grow', 'min-width')).toEqual(['1', '1', '0px']);
    const box = within(row).getByRole('checkbox', { hidden: true });
    expect(handed(box, 'importantForAccessibility')).toBe('no-hide-descendants');
  });

  it('washes a row while it is pressed', () => {
    render(<Held />);
    openMenu();
    const key = Object.keys(option('Lanches')).find((k) => k.startsWith('__reactFiber')) as string;
    type Fiber = { memoizedProps: { style?: unknown }; return: Fiber | null };
    let fiber = (option('Lanches') as unknown as Record<string, Fiber>)[key] as Fiber;
    while (typeof fiber.memoizedProps.style !== 'function') fiber = fiber.return as Fiber;
    const style = fiber.memoizedProps.style as (state: { pressed: boolean }) => Array<{ backgroundColor?: string } | null>;
    const washed = (pressed: boolean) => style({ pressed }).map((part) => part?.backgroundColor).filter(Boolean);
    expect(washed(false)).toEqual([]);
    expect(washed(true)).toEqual([menuInks(theme, css(paper()).backgroundColor).pressed]);
  });

  it('holds a small search field to the query, and leaves the clear action unfilled', () => {
    render(<Held searchable initial={['lanches']} />);
    openMenu();
    expect([handed(search(), 'size'), handed(search(), 'value')]).toEqual(['sm', '']);
    expect(styleOf(screen.getByTestId('roles-clear'), 'background-color')).toEqual(['rgba(0, 0, 0, 0)']);
  });

  it('draws the no-results line as a row', () => {
    render(<Held searchable />);
    openMenu();
    type('zzz');
    const line = screen.getByTestId('roles-no-results');
    expect(styleOf(line, 'min-height', 'padding-left', 'padding-top', 'align-items')).toEqual([
      '48px', px(2), px(0.75), 'center',
    ]);
    expect((line.firstElementChild as HTMLElement).style.fontSize).toBe('13px');
  });

  it('rules off and heads the options section', () => {
    render(<Held extraOptions={[{ id: 'x', label: 'Extra', checked: false, onCheckedChange: vi.fn() }]} />);
    openMenu();
    const heading = screen.getByRole('heading', { name: 'Opções' });
    expect([heading.style.fontSize, heading.style.fontWeight]).toEqual(['12px', '600']);
    expect(styleOf(heading, 'padding-left', 'padding-top')).toEqual([px(1), px(0.75)]);
    const rule = heading.previousElementSibling as HTMLElement;
    expect(styleOf(rule, 'height', 'margin-top', 'margin-bottom')).toEqual(['1px', px(1), px(1)]);
    sameColor(css(rule).backgroundColor, theme.palette.divider);
  });

  it('frames the search and the clear footer', () => {
    render(<Held searchable initial={['lanches']} />);
    openMenu();
    const field = paper().firstElementChild as HTMLElement;
    expect(field).toContainElement(search());
    expect(styleOf(field, 'padding-left', 'padding-top')).toEqual([px(1), px(0.75)]);
    const clear = screen.getByTestId('roles-clear');
    const footer = holder(clear);
    expect(styleOf(footer, 'flex-direction', 'justify-content', 'border-top-width', 'padding-left', 'padding-top')).toEqual([
      'row', 'flex-end', '1px', px(1), px(0.75),
    ]);
    sameColor(css(footer).borderTopColor, theme.palette.divider);
    expect(styleOf(clear, 'min-width', 'padding-left', 'padding-right')).toEqual(['0px', px(1), px(1)]);
    const words = screen.getByText('Limpar');
    expect([words.style.fontSize, words.style.fontWeight]).toEqual(['12px', '400']);
  });

  it('lets a press reach a row while the search has the keyboard up', () => {
    render(<Held searchable />);
    openMenu();
    expect(handed(option('Lanches').parentElement as HTMLElement, 'keyboardShouldPersistTaps')).toBe('handled');
  });
});
