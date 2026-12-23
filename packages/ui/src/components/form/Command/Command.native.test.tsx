/**
 * The native `Command`: what it draws in each state, and what each prop and
 * press does. The react-native elements are recorded because react-native-web
 * drops the props only a device reads.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Platform, StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandList,
  CommandLoading,
  CommandSeparator,
  type CommandInputProps,
  type CommandItem,
  type CommandProps,
} from './index.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha, getContrastRatio } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { createUiTheme } from '../../../tokens/theme';
import { COLOR_VALUES, SIZE_VALUES } from '../../../tokens/vocabulary';
import { DIALOG_PAPER_SHADOW } from '../../feedback/Dialog/Dialog.metrics';

const recorded: Array<Record<string, unknown>> = [];
const lastWith = (key: string, value: unknown) => recorded.filter((props) => props[key] === value).at(-1);
const styleOf = (testID: string): ViewStyle =>
  StyleSheet.flatten(lastWith('testID', testID)?.['style'] as StyleProp<ViewStyle>);
/** The style given to a text: jsdom misreads the `font` shorthand under it. */
const typeOf = (words: string): TextStyle => {
  const text = recorded.filter(({ children }) => [children].flat().join('') === words).at(-1);
  return StyleSheet.flatten(text?.['style'] as StyleProp<TextStyle>);
};

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const record = (component: unknown) =>
    React.forwardRef<unknown, Record<string, unknown>>(function Recorded(props, ref) {
      recorded.push(props);
      return React.createElement(component as React.ElementType, { ...props, ref });
    });
  return {
    ...actual,
    // jsdom lays nothing out, so its window is 0 high.
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 1, fontScale: 1 }),
    ScrollView: record(actual.ScrollView),
    Text: record(actual.Text),
    TextInput: record(actual.TextInput),
    View: record(actual.View),
  };
});

const items: CommandItem[] = [
  { id: 'home', label: 'Início', description: 'Ir para a página inicial', category: 'Navegação', shortcut: 'Ctrl+H' },
  { id: 'orders', label: 'Pedidos', category: 'Navegação', keywords: ['vendas'] },
  { id: 'export', label: 'Exportar', category: 'Ações', disabled: true },
];

const light = createUiTheme({ mode: 'light' });
const dark = createUiTheme({ mode: 'dark' });

const element = (props: Partial<CommandProps> = {}, theme = light) => (
  <UiProvider theme={theme}>
    <Command open dataTestId="cmd" items={items} placeholder="Buscar comando" clearLabel="Limpar" {...props} />
  </UiProvider>
);
const show = (props?: Partial<CommandProps>, theme = light) => render(element(props, theme));
const part = (node: React.ReactNode, theme = light) => render(<UiProvider theme={theme}>{node}</UiProvider>);

const field = (): HTMLInputElement => screen.getByTestId('cmd-input');
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const row = (id: string): HTMLElement => screen.getByTestId(`command-item-${id}`);
const rows = (): string[] => screen.queryAllByTestId(/^command-item-/).map((node) => node.getAttribute('data-testid') ?? '');

/** Puts the focus on a node, as the Tab key would. */
const moveFocusTo = (node: HTMLElement): void => {
  act(() => {
    node.focus();
  });
};

/** A colour as the DOM spells it, so a token compares with a computed style. */
const css = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};

beforeEach(() => {
  recorded.length = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('Command on React Native: the layer', () => {
  it('draws nothing while closed, and a dialog once open', () => {
    const { rerender } = show({ open: false });
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(element());
    expect(within(screen.getByRole('dialog')).getByTestId('cmd')).toBeInTheDocument();
  });

  it('closes on Escape, the hardware back button, and on a press on the backdrop', () => {
    const onOpenChange = vi.fn();
    show({ onOpenChange });
    fireEvent.keyUp(document, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    onOpenChange.mockClear();
    fireEvent.mouseDown(screen.getByTestId('cmd-backdrop'));
    fireEvent.mouseUp(screen.getByTestId('cmd-backdrop'));
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('keeps the query of a palette closed without a choice', () => {
    const { rerender } = show();
    type('ped');
    rerender(element({ open: false }));
    rerender(element());
    expect(field()).toHaveValue('ped');
  });
});

describe('Command on React Native: the field', () => {
  it('opens with the focus on it, its name and its placeholder', async () => {
    show();
    expect(field()).toHaveAttribute('placeholder', 'Buscar comando');
    expect(field()).toHaveAccessibleName('Buscar comando');
    await waitFor(() => expect(field()).toHaveFocus());
  });

  it('leaves autoFocus out when told to', () => {
    show({ autoFocus: false });
    expect(lastWith('testID', 'cmd-input')).toMatchObject({ autoFocus: false });
  });

  it('is focused after the window is shown on Android', async () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    show();
    expect(lastWith('testID', 'cmd-input')).toMatchObject({ autoFocus: false });
    await waitFor(() => expect(field()).toHaveFocus());
  });

  it('puts the keyboard away with the search key on a device, and keeps the caret in a browser', () => {
    show();
    expect(lastWith('testID', 'cmd-input')).toMatchObject({ blurOnSubmit: false });
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    show({ dataTestId: 'phone' });
    expect(lastWith('testID', 'phone-input')).toMatchObject({ blurOnSubmit: true });
  });

  it('reports what is typed and follows a new value', () => {
    const onValueChange = vi.fn();
    const { rerender } = show({ onValueChange, value: 'a' });
    type('ab');
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('ab');
    expect(field()).toHaveValue('ab');
    rerender(element({ onValueChange, value: 'z' }));
    expect(field()).toHaveValue('z');
  });

  it('is emptied by a named button that hands the focus back', () => {
    const onValueChange = vi.fn();
    show({ onValueChange, autoFocus: false });
    expect(screen.queryByRole('button', { name: 'Limpar' })).toBeNull();
    type('ped');
    const clear = screen.getByRole('button', { name: 'Limpar' });
    moveFocusTo(clear);
    expect(field()).not.toHaveFocus();
    fireEvent.click(clear);
    expect(onValueChange).toHaveBeenLastCalledWith('');
    expect(field()).toHaveValue('');
    expect(field()).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Limpar' })).toBeNull();
  });

  it('tells its focus and blur, and takes no text while disabled', () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const { rerender } = show({ onFocus, onBlur, autoFocus: false });
    onFocus.mockClear();
    onBlur.mockClear();
    fireEvent.focus(field());
    fireEvent.blur(field());
    expect(onFocus).toHaveBeenCalledExactlyOnceWith();
    expect(onBlur).toHaveBeenCalledExactlyOnceWith();
    rerender(element({ disabled: true }));
    expect(field()).toBeDisabled();
    expect(lastWith('testID', 'cmd-input')).toMatchObject({ editable: false });
  });
});

describe('Command on React Native: the list', () => {
  it('finds a command by its label, description or keywords', () => {
    show();
    expect(rows()).toEqual(['command-item-home', 'command-item-orders', 'command-item-export']);
    type('PEDIDOS');
    expect(rows()).toEqual(['command-item-orders']);
    type('página inicial');
    expect(rows()).toEqual(['command-item-home']);
    type('vendas');
    expect(rows()).toEqual(['command-item-orders']);
  });

  it('finds by the caller rule instead when there is one', () => {
    show({ customFilter: (item, search) => item.id === search });
    type('export');
    expect(rows()).toEqual(['command-item-export']);
  });

  it('groups by category, or not at all', () => {
    const { rerender } = show();
    expect(within(screen.getByTestId('command-group-Navegação')).getByText('Pedidos')).toBeInTheDocument();
    expect(within(screen.getByTestId('command-group-Ações')).getByText('Exportar')).toBeInTheDocument();
    rerender(element({ showCategories: false }));
    expect(screen.queryByTestId(/^command-group-/)).toBeNull();
    expect(rows()).toHaveLength(3);
  });

  it('draws descriptions and shortcuts until told not to', () => {
    const { rerender } = show();
    expect(screen.getByText('Ctrl+H')).toBeInTheDocument();
    expect(screen.getByText('Ir para a página inicial')).toBeInTheDocument();
    rerender(element({ showShortcuts: false, showDescriptions: false }));
    expect(screen.queryByText('Ctrl+H')).toBeNull();
    expect(screen.queryByText('Ir para a página inicial')).toBeNull();
  });

  it('runs, reports, closes and forgets the query on a tap', () => {
    const calls: string[] = [];
    show({
      items: [{ id: 'home', label: 'Início', action: () => calls.push('action') }],
      onSelect: (item) => calls.push(`select ${item.id}`),
      onOpenChange: (open) => calls.push(`open ${open}`),
    });
    type('in');
    fireEvent.click(row('home'));
    expect(calls).toEqual(['action', 'select home', 'open false']);
    expect(field()).toHaveValue('');
  });

  it('stays open with its query when closeOnSelect is off', () => {
    const onOpenChange = vi.fn();
    show({ onOpenChange, closeOnSelect: false });
    type('ped');
    fireEvent.click(row('orders'));
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(field()).toHaveValue('ped');
  });

  it('refuses a disabled command', () => {
    const onSelect = vi.fn();
    show({ onSelect });
    expect(row('export')).toHaveAttribute('aria-disabled', 'true');
    expect(row('export')).toHaveStyle({ opacity: '0.38' });
    fireEvent.click(row('export'));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('takes the first tap with the keyboard up, and leaves the focus in the field', () => {
    show();
    expect(recorded.some((props) => props['keyboardShouldPersistTaps'] === 'handled')).toBe(true);
    expect(fireEvent.mouseDown(row('home'))).toBe(false);
  });

  it('shows a ring on the row the keyboard is on', () => {
    show();
    expect(row('home')).toHaveStyle({ outlineWidth: '0px' });
    // jsdom has no `:focus-visible` for a synthetic focus: the row is asked for it.
    vi.spyOn(row('orders'), 'matches').mockReturnValue(true);
    fireEvent.focus(row('orders'));
    expect(row('orders')).toHaveStyle({ outlineWidth: '2px', outlineOffset: '-2px' });
    fireEvent.blur(row('orders'));
    expect(row('orders')).toHaveStyle({ outlineWidth: '0px' });
  });

  it('says it is busy, or that nothing was found, under the field', () => {
    const { rerender } = show({ loading: true });
    expect(screen.getByTestId('cmd-loading')).toHaveTextContent(EN_US_UI_LABELS.command.loading);
    expect(rows()).toEqual([]);
    rerender(element({ emptyMessage: 'Nenhum comando' }));
    type('zzz');
    expect(screen.getByTestId('cmd-empty')).toHaveTextContent('Nenhum comando');
    expect(screen.queryByTestId('cmd-list')).toBeNull();
  });

  it('keeps its children after the list, text included, at the size named', () => {
    show({ children: 'Dica: busque por vendas', size: 'xl' });
    const tip = screen.getByText('Dica: busque por vendas');
    expect(typeOf('Dica: busque por vendas')).toMatchObject({ fontSize: 20 });
    const list = screen.getByTestId('cmd-list');
    expect(list.compareDocumentPosition(tip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each([
    [undefined, 400],
    [300, 300],
    ['50%' as const, 422],
  ])('scrolls inside maxHeight %s', (maxHeight, height) => {
    show({ maxHeight });
    const scroll = lastWith('keyboardShouldPersistTaps', 'handled');
    expect(StyleSheet.flatten(scroll?.['style'] as StyleProp<ViewStyle>)).toMatchObject({ maxHeight: height, flexShrink: 1 });
  });
});

describe('Command on React Native: onClick', () => {
  it('hears a click on the paper in a browser, and none on the backdrop', () => {
    const onClick = vi.fn();
    show({ onClick });
    fireEvent.click(field());
    expect(onClick).toHaveBeenCalledExactlyOnceWith();
    fireEvent.click(screen.getByTestId('cmd-backdrop'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('hears a tap on a device, and not a scroll or a cancelled touch', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const onClick = vi.fn();
    show({ onClick });
    const paper = lastWith('testID', 'cmd') as Record<'onTouchStart' | 'onTouchEnd', (event: unknown) => void> & {
      onTouchCancel: () => void;
      onClick?: unknown;
    };
    const at = (pageX: number, pageY: number) => ({ nativeEvent: { pageX, pageY } });
    expect(paper.onClick).toBeUndefined();
    paper.onTouchStart(at(10, 10));
    paper.onTouchEnd(at(10, 60));
    paper.onTouchStart(at(10, 10));
    paper.onTouchCancel();
    paper.onTouchEnd(at(10, 10));
    expect(onClick).not.toHaveBeenCalled();
    paper.onTouchStart(at(10, 10));
    paper.onTouchEnd(at(12, 13));
    expect(onClick).toHaveBeenCalledExactlyOnceWith();
  });
});

describe('Command on React Native: the look', () => {
  it.each(SIZE_VALUES.map((size, index) => [size, 400 + 50 * index] as const))('is %s wide: %d', (size, width) => {
    show({ size });
    expect(styleOf('cmd')).toMatchObject({ width, maxWidth: '100%', maxHeight: '100%' });
  });

  it.each([light, dark])('paints each variant from the theme ($mode)', (theme) => {
    const accent = theme.palette.success;
    const look = (props: Partial<CommandProps>): ViewStyle => {
      show({ color: 'success', dataTestId: 'look', ...props }, theme).unmount();
      return styleOf('look');
    };
    const paper = theme.palette.background.paper;
    expect(look({})).toMatchObject({ backgroundColor: paper, boxShadow: DIALOG_PAPER_SHADOW });
    expect(look({ variant: 'glass' })).toMatchObject({ backgroundColor: paper, borderColor: alpha(accent.main, 0.2) });
    expect(look({ variant: 'gradient' })).toMatchObject({ backgroundColor: accent.main });
    expect(look({ variant: 'elevated', glow: true })).toMatchObject({ boxShadow: ELEVATION_SHADOWS[8] });
    expect(look({ variant: 'minimal', glow: true })).toMatchObject({ boxShadow: [] });
    expect(look({ glow: true }).boxShadow).toEqual([
      { offsetX: 0, offsetY: 0, blurRadius: 20, spreadDistance: 0, color: alpha(accent.main, 0.4) },
    ]);
  });

  it('writes in the colour contrastText over a gradient, quiet text included', () => {
    show({ variant: 'gradient', color: 'warning', children: 'Dica' });
    const ink = css(light.palette.warning.contrastText);
    for (const words of ['Pedidos', 'Navegação', 'Ir para a página inicial', 'Ctrl+H', 'Dica']) {
      expect(screen.getByText(words)).toHaveStyle({ color: ink });
    }
    expect(lastWith('testID', 'cmd-input')).toMatchObject({ placeholderTextColor: light.palette.warning.contrastText });
  });

  it.each([light, dark])('keeps every text on the plain paper at 4.5:1 or more ($mode)', (theme) => {
    show({}, theme);
    for (const words of ['Pedidos', 'Navegação', 'Ir para a página inicial', 'Ctrl+H']) {
      const { color } = window.getComputedStyle(screen.getByText(words));
      expect(getContrastRatio(color, theme.palette.background.paper)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('pulses in its colour, and stands still for a person who asked for less motion', async () => {
    const asked = vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const { unmount } = show({ pulse: true, color: 'danger' });
    expect(await screen.findByTestId('cmd-pulse')).toBeInTheDocument();
    expect(getComputedStyle(screen.getByTestId('cmd-pulse')).borderTopColor).toBe(css(light.palette.danger.main));
    unmount();
    asked.mockResolvedValue(true);
    show({ pulse: true });
    await asked.mock.results.at(-1)?.value;
    expect(screen.queryByTestId('cmd-pulse')).toBeNull();
  });

  it('takes a style of the caller over its own', () => {
    show({ style: { borderRadius: 3 } });
    expect(styleOf('cmd')).toMatchObject({ borderRadius: 3 });
  });

  it('names nothing when the caller gives no id', () => {
    show({ dataTestId: undefined });
    expect(screen.queryByTestId(/^undefined/)).toBeNull();
    expect(screen.queryByTestId(/-(input|list|backdrop)$/)).toBeNull();
  });
});

describe('the parts of Command on React Native, each on its own', () => {
  it('an input keeps the text its caller gives, and its button empties it', () => {
    const onChange = vi.fn();
    part(<CommandInput value="ped" onChange={onChange} placeholder="Buscar" testID="alone" style={{ padding: 3 }} />);
    fireEvent.change(screen.getByTestId('alone'), { target: { value: 'pedi' } });
    expect(onChange).toHaveBeenLastCalledWith('pedi');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(screen.getByTestId('alone')).toHaveFocus();
  });

  it('a list marks the selected row, and draws descriptions and shortcuts only when asked', () => {
    const onSelect = vi.fn();
    part(<CommandList items={items} selectedId="home" onSelect={onSelect} data-testid="alone" />);
    expect(row('home')).toHaveAttribute('aria-selected', 'true');
    expect(row('orders')).not.toHaveAttribute('aria-selected');
    expect(row('home')).toHaveStyle({ backgroundColor: css(alpha(light.palette.primary.main, 0.12)) });
    expect(typeOf('Início')).toMatchObject({ fontWeight: '600', fontSize: 14 });
    expect(typeOf('Pedidos')).toMatchObject({ fontWeight: '400', fontSize: 14 });
    expect(screen.queryByText('Ctrl+H')).toBeNull();
    fireEvent.click(row('orders'));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(items[1]);
  });

  it('a list says it is busy or empty under its own id', () => {
    const { unmount } = part(<CommandList loading testID="alone" />);
    expect(screen.getByTestId('alone-loading')).toBeInTheDocument();
    unmount();
    part(<CommandList emptyMessage="Nada" testID="alone" />);
    expect(screen.getByTestId('alone-empty')).toHaveTextContent('Nada');
  });

  it('a group is named by its caller first, then by its heading', () => {
    part(
      <>
        <CommandGroup heading="Ações" items={items.slice(0, 1)} />
        <CommandGroup heading="Ações" testID="mine" />
      </>,
    );
    expect(within(screen.getByTestId('command-group-Ações')).getByText('Início')).toBeInTheDocument();
    expect(screen.getByTestId('mine')).toHaveTextContent('Ações');
  });

  it('the messages have the web words by default, and the spinner is named by its message', () => {
    part(
      <>
        <CommandEmpty testID="empty" />
        <CommandLoading testID="loading" message="Carregando" />
        <CommandSeparator />
      </>,
    );
    expect(screen.getByTestId('empty')).toHaveTextContent(EN_US_UI_LABELS.command.empty);
    expect(within(screen.getByTestId('loading')).getByRole('progressbar', { name: 'Carregando' })).toBeInTheDocument();
    expect(screen.getByRole('separator')).toHaveStyle({ height: '1px', marginTop: '8px', marginBottom: '8px' });
  });
});

describe('the native Command types', () => {
  it('leave out what a device cannot do', () => {
    expectTypeOf<CommandProps>().not.toHaveProperty('className');
    expectTypeOf<CommandInputProps>().not.toHaveProperty('onKeyDown');
    expectTypeOf<CommandProps['color']>().toEqualTypeOf<(typeof COLOR_VALUES)[number] | undefined>();
  });
});
