/**
 * The native `Command`: what it draws in each state, and what each prop and
 * press does. The react-native elements are recorded because react-native-web
 * drops the props only a device reads.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { flushSync } from 'react-dom';
import { AccessibilityInfo, Modal, Platform, Pressable, StyleSheet, Text, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { inksFor, paperStyle } from './Command.look.native';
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
import * as keyboard from '../../../platform/keyboard-overlap.native';
import * as ring from '../../../platform/pulse-ring.native';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { UiProvider } from '../../../provider/UiProvider.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { alpha, blend, getContrastRatio } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { createUiTheme } from '../../../tokens/theme';
import { COLOR_VALUES, SIZE_VALUES } from '../../../tokens/vocabulary';
import { DIALOG_PAPER_SHADOW } from '../../feedback/Dialog/Dialog.metrics';

const recorded: Array<Record<string, unknown>> = [];
const lastWith = (key: string, value: unknown) => recorded.filter((props) => props[key] === value).at(-1);
const styleOf = (testID: string): ViewStyle =>
  StyleSheet.flatten(lastWith('testID', testID)?.['style'] as StyleProp<ViewStyle>);
/** Every plain style drawn so far. */
const stylesDrawn = (): ViewStyle[] =>
  recorded.map(({ style }) => (typeof style === 'function' ? {} : StyleSheet.flatten(style as StyleProp<ViewStyle>)));
/** The props of the last text drawn with these words. */
const textOf = (words: string) => recorded.filter(({ children }) => [children].flat().join('') === words).at(-1);
/** The style given to a text: jsdom misreads the `font` shorthand under it. */
const typeOf = (words: string): TextStyle => StyleSheet.flatten(textOf(words)?.['style'] as StyleProp<TextStyle>);

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const record = (component: unknown) =>
    React.forwardRef<unknown, Record<string, unknown>>(function Recorded(props, ref) {
      recorded.push(props);
      return React.createElement(component as React.ElementType, { ...props, ref });
    });
  return {
    ...actual,
    ActivityIndicator: record(actual.ActivityIndicator),
    // jsdom lays nothing out, so its window is 0 high.
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 1, fontScale: 1 }),
    Pressable: record(actual.Pressable),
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
const search = (value: string) => fireEvent.change(field(), { target: { value } });
const row = (id: string): HTMLElement => screen.getByTestId(`command-item-${id}`);
const rows = (): string[] => screen.queryAllByTestId(/^command-item-/).map((node) => node.getAttribute('data-testid') ?? '');

/** Nothing on the screen answers the query. */
const isGone = (query: () => HTMLElement | null): Promise<void> => waitFor(() => expect(query()).toBeNull());

/** Puts the focus on a node, as the Tab key would. */
const moveFocusTo = (node: HTMLElement): void => {
  act(() => {
    // eslint-disable-next-line test-flakiness/no-focus-check -- the caller waits for where the focus lands.
    node.focus();
  });
};

/** The event alone, for a handler: the focus stays where it is. */
const hearFocus = (node: HTMLElement): void => {
  // eslint-disable-next-line test-flakiness/no-focus-check -- no focus moves, so there is none to wait for.
  fireEvent.focus(node);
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
  it('draws nothing while closed, and a dialog once open', async () => {
    const { rerender } = show({ open: false });
    await isGone(() => screen.queryByRole('dialog'));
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

  it('keeps clear of the keyboard', () => {
    vi.spyOn(keyboard, 'useKeyboardOverlap').mockReturnValue({ overlap: 300, onLayout: () => undefined });
    show();
    expect(screen.getByTestId('cmd').parentElement).toHaveStyle({ paddingBottom: '316px' });
  });

  it('keeps the query of a palette closed without a choice', () => {
    const { rerender } = show();
    search('ped');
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

  it('ends a long placeholder in an ellipsis, for the eye alone, until something is typed', async () => {
    show();
    const drawn = () => screen.queryByText('Buscar comando');
    expect(textOf('Buscar comando')).toMatchObject({ numberOfLines: 1, ellipsizeMode: 'tail' });
    expect(drawn()?.closest('[aria-hidden="true"]')).toHaveStyle({ pointerEvents: 'none' });
    expect(lastWith('testID', 'cmd-input')).toMatchObject({ placeholderTextColor: 'transparent' });
    expect(field()).toHaveAccessibleName('Buscar comando');
    search('p');
    await isGone(drawn);
    search('');
    expect(drawn()).toBeInTheDocument();
  });

  it('draws no placeholder over a value of the parent, and draws it again once the button empties the field', async () => {
    const drawn = () => screen.queryByText('Buscar comando');
    const { rerender } = show({ value: 'ped' });
    expect(field()).toHaveValue('ped');
    await isGone(drawn);
    rerender(element({ value: '' }));
    expect(drawn()).toBeInTheDocument();
    rerender(element({ value: 'exp' }));
    await isGone(drawn);
    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(field()).toHaveValue('');
    expect(drawn()).toBeInTheDocument();
  });

  it('leaves autoFocus out when told to', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    show({ autoFocus: false });
    expect(lastWith('testID', 'cmd-input')).toMatchObject({ autoFocus: false });
  });

  it('gives the focus back, once closed, to what had it at opening', async () => {
    const page = (open: boolean) => (
      <>
        <button type="button">opener</button>
        {element({ open })}
      </>
    );
    const { rerender } = render(page(false));
    const opener = screen.getByRole('button', { name: 'opener' });
    moveFocusTo(opener);
    rerender(page(true));
    await waitFor(() => expect(field()).toHaveFocus());
    rerender(page(false));
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('is focused by its own autoFocus on iOS', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    show();
    expect(lastWith('testID', 'cmd-input')).toMatchObject({ autoFocus: true });
  });

  it('is focused after the window is shown on Android', async () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    show({ value: 'ped' });
    expect(lastWith('testID', 'cmd-input')).toMatchObject({ autoFocus: false });
    // The browser's modal has focused the field already: away from it first.
    moveFocusTo(screen.getByTestId('cmd-input-clear'));
    await waitFor(() => expect(field()).toHaveFocus());
  });

  it('puts the keyboard away with the search key on a device, and keeps the caret in a browser', () => {
    show();
    expect(lastWith('testID', 'cmd-input')).toMatchObject({ blurOnSubmit: false, returnKeyType: 'search' });
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    show({ dataTestId: 'phone' });
    expect(lastWith('testID', 'phone-input')).toMatchObject({ blurOnSubmit: true });
  });

  it('reports what is typed and follows a new value', () => {
    const onValueChange = vi.fn();
    const { rerender } = show({ onValueChange, value: 'a' });
    search('ab');
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('ab');
    expect(field()).toHaveValue('ab');
    rerender(element({ onValueChange, value: 'z' }));
    expect(field()).toHaveValue('z');
  });

  it('is emptied by a named button that hands the focus back', async () => {
    const onValueChange = vi.fn();
    show({ onValueChange, autoFocus: false });
    await isGone(() => screen.queryByRole('button', { name: 'Limpar' }));
    search('ped');
    const clear = screen.getByRole('button', { name: 'Limpar' });
    moveFocusTo(clear);
    await waitFor(() => expect(clear).toHaveFocus());
    fireEvent.click(clear);
    expect(onValueChange).toHaveBeenLastCalledWith('');
    expect(field()).toHaveValue('');
    await waitFor(() => expect(field()).toHaveFocus());
    await isGone(() => screen.queryByRole('button', { name: 'Limpar' }));
  });

  it('tells its focus and blur, and takes no text while disabled', () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const { rerender } = show({ onFocus, onBlur, autoFocus: false });
    onFocus.mockClear();
    onBlur.mockClear();
    hearFocus(field());
    fireEvent.blur(field());
    expect(onFocus).toHaveBeenCalledExactlyOnceWith();
    expect(onBlur).toHaveBeenCalledExactlyOnceWith();
    rerender(element({ disabled: true }));
    expect(field()).toBeDisabled();
    expect(lastWith('testID', 'cmd-input')).toMatchObject({
      editable: false,
      disabled: true,
      'aria-disabled': true,
    });
    expect(StyleSheet.flatten(lastWith('testID', 'cmd-input')?.['style'] as StyleProp<TextStyle>)).toMatchObject({ opacity: 0.38 });
  });
});

describe('Command on React Native: the list', () => {
  it('finds a command by its label, description or keywords', () => {
    show();
    expect(rows()).toEqual(['command-item-home', 'command-item-orders', 'command-item-export']);
    search('PEDIDOS');
    expect(rows()).toEqual(['command-item-orders']);
    search('página inicial');
    expect(rows()).toEqual(['command-item-home']);
    search('vendas');
    expect(rows()).toEqual(['command-item-orders']);
  });

  it('finds by the caller rule instead when there is one', () => {
    show({ customFilter: (item, query) => item.id === query });
    search('export');
    expect(rows()).toEqual(['command-item-export']);
  });

  it('groups by category, or not at all', async () => {
    const { rerender } = show();
    expect(within(screen.getByTestId('command-group-Navegação')).getByText('Pedidos')).toBeInTheDocument();
    expect(within(screen.getByTestId('command-group-Ações')).getByText('Exportar')).toBeInTheDocument();
    rerender(element({ showCategories: false }));
    await isGone(() => screen.queryByTestId(/^command-group-/));
    expect(rows()).toHaveLength(3);
  });

  it('draws descriptions and shortcuts until told not to', async () => {
    const { rerender } = show();
    expect(screen.getByText('Ctrl+H')).toBeInTheDocument();
    expect(screen.getByText('Ir para a página inicial')).toBeInTheDocument();
    rerender(element({ showShortcuts: false, showDescriptions: false }));
    await isGone(() => screen.queryByText('Ctrl+H'));
    await isGone(() => screen.queryByText('Ir para a página inicial'));
  });

  it('runs, reports, closes and forgets the query on a tap', () => {
    const calls: string[] = [];
    show({
      items: [{ id: 'home', label: 'Início', action: () => calls.push('action') }],
      onSelect: (item) => calls.push(`select ${item.id}`),
      onOpenChange: (open) => calls.push(`open ${open}`),
    });
    search('in');
    fireEvent.click(row('home'));
    expect(calls).toEqual(['action', 'select home', 'open false']);
    expect(field()).toHaveValue('');
  });

  it('stays open with its query when closeOnSelect is off', () => {
    const onOpenChange = vi.fn();
    show({ onOpenChange, closeOnSelect: false });
    search('ped');
    fireEvent.click(row('orders'));
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(field()).toHaveValue('ped');
  });

  it('refuses a disabled command', () => {
    const onSelect = vi.fn();
    show({ onSelect });
    expect(row('home')).toHaveAttribute('role', 'button');
    expect(row('export')).toHaveAttribute('aria-disabled', 'true');
    expect(row('export')).toHaveStyle({ opacity: '0.38' });
    fireEvent.click(row('export'));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('takes the first tap with the keyboard up, and leaves the focus in the field', () => {
    show();
    expect(lastWith('keyboardShouldPersistTaps', 'handled')).toBeDefined();
    expect(fireEvent.mouseDown(row('home'))).toBe(false);
  });

  it('shows a ring on the row the keyboard is on', () => {
    show();
    expect(row('home')).toHaveStyle({ outlineWidth: '0px' });
    // jsdom has no `:focus-visible` for a synthetic focus: the row is asked for it.
    vi.spyOn(row('orders'), 'matches').mockReturnValue(true);
    hearFocus(row('orders'));
    expect(row('orders')).toHaveStyle({ outlineWidth: '2px', outlineOffset: '-2px' });
    fireEvent.blur(row('orders'));
    expect(row('orders')).toHaveStyle({ outlineWidth: '0px' });
  });

  it('says it is busy, or that nothing was found, under the field', async () => {
    const { rerender } = show({ loading: true });
    expect(screen.getByTestId('cmd-loading')).toHaveTextContent(EN_US_UI_LABELS.command.loading);
    expect(rows()).toEqual([]);
    rerender(element({ emptyMessage: 'Nenhum comando' }));
    search('zzz');
    expect(screen.getByTestId('cmd-empty')).toHaveTextContent('Nenhum comando');
    await isGone(() => screen.queryByTestId('cmd-list'));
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

describe('Command on React Native: the rows', () => {
  const pressStyle = (testID: string, pressed: boolean): ViewStyle => {
    const style = lastWith('testID', testID)?.['style'] as (state: { pressed: boolean }) => StyleProp<ViewStyle>;
    return StyleSheet.flatten(style({ pressed }));
  };

  it('are washed while pressed, more so when selected, and tall enough to tap', () => {
    part(<CommandList items={items} selectedId="home" showCategories={false} />);
    const main = tintOf(light.palette.primary);
    expect(pressStyle('command-item-orders', false).backgroundColor).toBeUndefined();
    expect(pressStyle('command-item-orders', true)).toMatchObject({ backgroundColor: alpha(main, 0.08), minHeight: 40 });
    expect(pressStyle('command-item-home', true)).toMatchObject({ backgroundColor: alpha(main, 0.16) });
  });

  it('draw the icon of the caller before the words, text included', () => {
    part(<CommandGroup items={[{ id: 'home', label: 'Início', icon: 'H' }]} />);
    const icon = screen.getByText('H');
    expect(icon.compareDocumentPosition(screen.getByText('Início')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(typeOf('H')).toMatchObject({ color: light.palette.text.primary });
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

  it.each([
    ['a row', () => row('home')],
    ['the words of a row', () => screen.getByText('Ir para a página inicial')],
    ['a disabled row', () => row('export')],
    ['the button that empties the field', () => screen.getByRole('button', { name: 'Limpar' })],
    ['the field', field],
    ['the bare paper', () => screen.getByText('Navegação')],
    ['the icon of that button', () => screen.getByRole('button', { name: 'Limpar' }).querySelector('svg') as Element],
  ])('hears one click for one press in a browser: %s', (_place, target) => {
    const onClick = vi.fn();
    show({ onClick, value: 'a', customFilter: () => true, closeOnSelect: false });
    fireEvent.click(target());
    expect(onClick).toHaveBeenCalledExactlyOnceWith();
  });

  it('lets the press on a disabled row through to the paper: a browser clicks nothing on a disabled button', () => {
    show({ onClick: vi.fn() });
    const words = (id: string) => row(id).querySelector('div');
    expect(words('export')).toHaveStyle({ pointerEvents: 'none' });
    expect(words('home')).not.toHaveStyle({ pointerEvents: 'none' });
  });

  it('comes after what the press did, and the press that closes the palette counts', async () => {
    const calls: string[] = [];
    const Host = () => {
      const [open, setOpen] = React.useState(true);
      return element({
        open,
        onSelect: ({ id }) => calls.push(`select ${id}`),
        onOpenChange: (next) => {
          calls.push(`open ${next}`);
          setOpen(next);
        },
        onClick: () => calls.push('click'),
      });
    };
    render(<Host />);
    fireEvent.click(row('home'));
    expect(calls).toEqual(['select home', 'open false', 'click']);
    await isGone(() => screen.queryByTestId('cmd'));
  });

  it.each(['Enter', ' '])('is not called by the key %j on a row, as on the web, and is by the next press on it', (key) => {
    const onClick = vi.fn();
    const onSelect = vi.fn();
    show({ onClick, onSelect, closeOnSelect: false });
    // A browser follows the key with a click on the button.
    fireEvent.keyDown(row('home'), { key });
    fireEvent.click(row('home'));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.click(row('home'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('is called by a key on the button that empties the field, as on the web', () => {
    const onClick = vi.fn();
    show({ onClick, value: 'a' });
    const clear = screen.getByRole('button', { name: 'Limpar' });
    fireEvent.keyDown(clear, { key: ' ' });
    fireEvent.click(clear);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('hears nothing once taken away, and the new one once changed', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = show({ onClick: first, closeOnSelect: false });
    rerender(element({ onClick: second, closeOnSelect: false }));
    fireEvent.click(row('home'));
    rerender(element({ closeOnSelect: false }));
    fireEvent.click(row('home'));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });

  it('hears a click in a modal of its children, which React hands up to the paper', () => {
    const onClick = vi.fn();
    show({ onClick, children: <Modal visible><Text>Atalhos</Text></Modal> });
    fireEvent.click(screen.getByText('Atalhos'));
    expect(onClick).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByText('Navegação'));
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('does not hear a click that a child kept to itself, whatever the child holds', () => {
    const onClick = vi.fn();
    const kept = (inside: React.ReactNode) => <div onClick={(event) => event.stopPropagation()}>{inside}</div>;
    const children = (
      <>
        <div tabIndex={0}>{kept('Atalhos')}</div>
        {kept(<CommandGroup items={[{ id: 'mine', label: 'Meu comando' }]} />)}
      </>
    );
    show({ onClick, children });
    fireEvent.click(screen.getByText('Atalhos'));
    fireEvent.click(row('mine'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("does not hear a click that a row's icon kept to itself", () => {
    const onClick = vi.fn();
    const icon = <div onClick={(event) => event.stopPropagation()}>?</div>;
    show({ onClick, closeOnSelect: false, items: [{ id: 'home', label: 'Início', icon }, { id: 'orders', label: 'Pedidos', icon: '#' }] });
    fireEvent.click(screen.getByText('?'));
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('#'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('hears a mouse on a row after a key that made no click', () => {
    const onClick = vi.fn();
    show({ onClick, closeOnSelect: false });
    fireEvent.keyDown(row('home'), { key: ' ' });
    // A browser counts a mouse's clicks in `detail`; a key's click has 0.
    fireEvent.click(row('home'), { detail: 1 });
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('does not hear a button or a command in its children, as NATIVE-NOTES says', () => {
    const onClick = vi.fn();
    const children = (
      <>
        <Pressable role="button"><Text>Ajuda</Text></Pressable>
        <CommandGroup items={[{ id: 'mine', label: 'Meu comando' }]} />
      </>
    );
    show({ onClick, children });
    fireEvent.click(screen.getByText('Ajuda'));
    fireEvent.click(row('mine'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('leaves the rows of a palette in its children to that palette', () => {
    const outer = vi.fn();
    const inner = vi.fn();
    const children = element({ onClick: inner, closeOnSelect: false, items: [{ id: 'mine', label: 'Meu comando' }] });
    show({ onClick: outer, children });
    fireEvent.click(row('mine'));
    expect(inner).toHaveBeenCalledOnce();
    expect(outer).not.toHaveBeenCalled();
  });

  it('calls the handler it had at the press, though the command took it away', () => {
    const onClick = vi.fn();
    const Host = () => {
      const [on, setOn] = React.useState(true);
      return element({ closeOnSelect: false, onSelect: () => flushSync(() => setOn(false)), onClick: on ? onClick : undefined });
    };
    render(<Host />);
    fireEvent.click(row('home'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('does not count a click that something stopped, then or with the next one', () => {
    const onClick = vi.fn();
    show({ onClick, closeOnSelect: false });
    row('home').addEventListener('click', (event) => event.stopPropagation(), { once: true });
    fireEvent.click(row('home'));
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.click(row('home'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('leaves a device to the touch: the press of a row or the clear button is no second call', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const onClick = vi.fn();
    const onSelect = vi.fn();
    show({ onClick, onSelect, value: 'a', customFilter: () => true, closeOnSelect: false });
    fireEvent.click(row('home'));
    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onClick).not.toHaveBeenCalled();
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
    expect(look({})).toMatchObject({ borderRadius: theme.radius.md, backgroundColor: paper, boxShadow: DIALOG_PAPER_SHADOW });
    expect(look({ variant: 'glass' })).toMatchObject({
      backgroundColor: paper,
      borderWidth: 1,
      borderColor: alpha(accent.main, 0.2),
    });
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
    for (const words of ['Buscar comando', 'Pedidos', 'Navegação', 'Ir para a página inicial', 'Ctrl+H', 'Dica']) {
      expect(screen.getByText(words)).toHaveStyle({ color: ink });
    }
  });

  it.each(['#A7F3D0', '#1E3A8A', 'rgba(21, 101, 192, 0.4)'])('holds its words on the gradient of %s, a pressed row too', (primary) => {
    for (const mode of ['light', 'dark'] as const) {
      for (const text of [4.5, 7]) {
        const theme = createUiTheme({ mode, contrast: { text }, palette: { primary } });
        const surface = { variant: 'gradient', color: 'primary' } as const;
        const fill = paperStyle(theme, surface).backgroundColor as string;
        const inks = inksFor(theme, surface);
        for (const ground of [fill, blend(fill, inks.wash, 0.08), blend(fill, inks.wash, 0.16)]) {
          expect(exactSeen(inks.text, ground)).toBeGreaterThanOrEqual(text);
        }
      }
    }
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
    await isGone(() => screen.queryByTestId('cmd-pulse'));
  });

  it('pulses as the web does: ten px out, faded at seven tenths of two seconds', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const drawn = vi.spyOn(ring, 'PulseRing');
    show({ pulse: true });
    await screen.findByTestId('cmd-pulse');
    expect(drawn.mock.lastCall?.[0]).toMatchObject({
      radius: light.radius.md,
      spread: 10,
      durationMs: 2000,
      fadeAt: 0.7,
      opacity: 0.4,
    });
  });

  it('stands centred over a scrim, clear of the edges of the screen', () => {
    show();
    expect(stylesDrawn()).toContainEqual(expect.objectContaining({ alignItems: 'center', justifyContent: 'center', padding: 16 }));
    expect(screen.getByTestId('cmd-backdrop')).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0.5)' });
  });

  it('cuts what it holds to its corners, inside the hairline of glass', () => {
    const cut = (variant: CommandProps['variant']) => {
      show({ variant }).unmount();
      return stylesDrawn()
        .filter((style) => style?.overflow === 'hidden')
        .at(-1);
    };
    expect(cut('default')).toEqual({ flexShrink: 1, overflow: 'hidden', borderRadius: light.radius.md });
    expect(cut('glass')).toMatchObject({ borderRadius: light.radius.md - 1 });
  });

  it.each([
    ['default', light.palette.action.active, light.palette.divider, light.palette.primary.main],
    ['gradient', light.palette.success.contrastText, alpha(light.palette.success.contrastText, 0.4), light.palette.success.contrastText],
  ] as const)('draws its icons, hairline and spinner in the inks of %s', (variant, icon, hairline, accent) => {
    show({ variant, color: 'success', value: 'ped', loading: true });
    expect(screen.getByTestId('icon-Search')).toHaveAttribute('fill', icon);
    expect(screen.getByTestId('icon-Close')).toHaveAttribute('fill', icon);
    expect(stylesDrawn()).toContainEqual({ height: 1, backgroundColor: hairline });
    expect(lastWith('accessibilityLabel', EN_US_UI_LABELS.command.loading)).toMatchObject({ color: accent });
  });

  it('writes a category in capitals', () => {
    show();
    expect(typeOf('Navegação')).toMatchObject({ textTransform: 'uppercase', fontSize: 12, fontWeight: '600' });
  });

  it('takes a style of the caller over its own', () => {
    show({ style: { borderRadius: 3 } });
    expect(styleOf('cmd')).toMatchObject({ borderRadius: 3 });
  });

  it('names nothing when the caller gives no id', async () => {
    show({ dataTestId: undefined });
    await isGone(() => screen.queryByTestId(/^undefined/));
    await isGone(() => screen.queryByTestId(/-(input|list|backdrop)$/));
  });
});

/** The drawn box around a node. */
const boxOf = (node: HTMLElement): HTMLElement => node.parentElement as HTMLElement;

describe('Command on React Native: the boxes', () => {
  it('gives the field a whole row to tap, with no ring of its own', () => {
    show();
    expect(boxOf(boxOf(field()))).toHaveStyle({
      flexDirection: 'row',
      alignItems: 'center',
      gap: '8px',
      paddingLeft: '16px',
      paddingRight: '16px',
    });
    expect(styleOf('cmd-input')).toStrictEqual({
      fontFamily: light.typography.fontFamily,
      fontSize: 16,
      letterSpacing: expect.any(Number),
      color: light.palette.text.primary,
      opacity: 1,
      flex: 1,
      minWidth: 0,
      minHeight: 64,
      paddingVertical: 8,
      paddingHorizontal: 0,
      borderWidth: 0,
      outlineStyle: 'solid',
      outlineWidth: 0,
      includeFontPadding: false,
      textAlignVertical: 'center',
    });
  });

  it('gives a row the touch floor and room around its words', () => {
    show();
    expect(typeOf('Navegação')).toMatchObject({ paddingHorizontal: 16, paddingVertical: 8 });
    expect(row('home')).toHaveStyle({
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: `${TAP_FLOOR_PX}px`,
      paddingLeft: '16px',
      paddingRight: '16px',
      paddingTop: '12px',
      paddingBottom: '12px',
      outlineStyle: 'solid',
      outlineColor: light.palette.primary.main,
    });
  });

  it.each([
    [light, light.palette.grey[400]],
    [dark, dark.palette.grey[700]],
  ])('lets a long shortcut take a line of its own, never the room of the words ($mode)', (theme, hairline) => {
    show({}, theme);
    const text = boxOf(screen.getByText('Início'));
    const chip = boxOf(screen.getByText('Ctrl+H'));
    expect(boxOf(text)).toBe(boxOf(chip));
    expect(boxOf(text)).toHaveStyle({ flexGrow: '1', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: '8px' });
    expect(text).toHaveStyle({ flexGrow: '1', flexShrink: '1', maxWidth: '100%', marginTop: '4px', marginBottom: '4px' });
    expect(chip).toHaveStyle({
      maxWidth: '100%',
      minHeight: '20px',
      justifyContent: 'center',
      marginLeft: 'auto',
      paddingLeft: '7px',
      paddingRight: '7px',
      borderTopWidth: '1px',
      borderTopColor: hairline,
      borderTopLeftRadius: `${theme.radius.full}px`,
    });
    expect(typeOf('Ctrl+H')).toMatchObject({ fontFamily: theme.typography.fontFamily, fontSize: 11.2 });
    expect(typeOf('Ir para a página inicial')).toMatchObject({ fontSize: 12 });
  });

  it('keeps a column for the icon, which a long label cannot take', () => {
    show({ items: [{ id: 'a', label: 'Com ícone', icon: '★' }] });
    expect(boxOf(screen.getByText('★'))).toHaveStyle({ minWidth: '40px', alignItems: 'flex-start' });
  });

  it('centres its messages in the quiet ink', () => {
    part(<CommandEmpty testID="empty" message="Nada" />);
    expect(styleOf('empty')).toEqual({ alignItems: 'center', gap: 16, padding: 32 });
    part(<CommandLoading message="Carregando" />);
    expect(lastWith('accessibilityLabel', 'Carregando')).toMatchObject({ size: 24 });
    // iOS has two sizes only: a number there is Android's.
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    part(<CommandLoading message="Buscando" />);
    expect(lastWith('accessibilityLabel', 'Buscando')).toMatchObject({ size: 'small' });
    expect(typeOf('Nada')).toMatchObject({ fontSize: 14, textAlign: 'center', color: light.palette.text.secondary });
  });
});

describe('the parts of Command on React Native, each on its own', () => {
  it('an input keeps the text its caller gives, and its button empties it', async () => {
    const onChange = vi.fn();
    part(<CommandInput value="ped" onChange={onChange} placeholder="Buscar" testID="alone" style={{ padding: 3 }} />);
    fireEvent.change(screen.getByTestId('alone'), { target: { value: 'pedi' } });
    expect(onChange).toHaveBeenLastCalledWith('pedi');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onChange).toHaveBeenLastCalledWith('');
    await waitFor(() => expect(screen.getByTestId('alone')).toHaveFocus());
  });

  it('an input that holds its own text drops the placeholder at the first character', async () => {
    part(<CommandInput placeholder="Buscar" testID="alone" />);
    expect(screen.getByText('Buscar')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('alone'), { target: { value: 'p' } });
    await isGone(() => screen.queryByText('Buscar'));
  });

  it('a list marks the selected row, and draws descriptions and shortcuts only when asked', async () => {
    const onSelect = vi.fn();
    part(<CommandList items={items} selectedId="home" onSelect={onSelect} data-testid="alone" />);
    expect(row('home')).toHaveAttribute('aria-selected', 'true');
    expect(row('orders')).not.toHaveAttribute('aria-selected');
    expect(row('home')).toHaveStyle({ backgroundColor: css(alpha(tintOf(light.palette.primary), 0.12)) });
    expect(typeOf('Início')).toMatchObject({ fontWeight: '600', fontSize: 14 });
    expect(typeOf('Pedidos')).toMatchObject({ fontWeight: '400', fontSize: 14 });
    await isGone(() => screen.queryByText('Ctrl+H'));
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
        <CommandGroup heading="Ações" items={[{ id: 'home', label: 'Início' }]} />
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

describe('a style of the caller', () => {
  it.each([
    ['input', <CommandInput key="i" style={{ marginTop: 7 }} />],
    ['empty message', <CommandEmpty key="e" style={{ marginTop: 7 }} />],
    ['loading message', <CommandLoading key="l" style={{ marginTop: 7 }} />],
    ['separator', <CommandSeparator key="s" style={{ marginTop: 7 }} />],
    ['group', <CommandGroup key="g" style={{ marginTop: 7 }} />],
    ['list', <CommandList key="t" items={[{ id: 'home', label: 'Início' }]} style={{ marginTop: 7 }} />],
  ])('reaches the %s', (_part, node) => {
    part(node);
    expect(stylesDrawn()).toContainEqual(expect.objectContaining({ marginTop: 7 }));
  });
});

describe('the native Command types', () => {
  it('leave out what a device cannot do', () => {
    expectTypeOf<CommandProps>().not.toHaveProperty('className');
    expectTypeOf<CommandInputProps>().not.toHaveProperty('onKeyDown');
    expectTypeOf<CommandProps['color']>().toEqualTypeOf<(typeof COLOR_VALUES)[number] | undefined>();
  });
});
