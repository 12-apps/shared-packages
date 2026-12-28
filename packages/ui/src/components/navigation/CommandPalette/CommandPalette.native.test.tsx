/**
 * The native `CommandPalette`: what it draws in each state, and what each prop
 * and press does. The react-native elements are recorded because
 * react-native-web drops the props only a device reads.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { Platform, StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { beforeEach, afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { PaletteSearch } from './CommandPalette.parts.native';
import { CommandPalette, type CommandPaletteProps, type PaletteCommand } from './index.native';
import * as keyboard from '../../../platform/keyboard-overlap.native';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { UiProvider } from '../../../provider/UiProvider.native';
import { PT_BR_COMMAND_PALETTE_COPY } from '../../../pt-BR';
import { alpha, blend, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { DIALOG_PAPER_SHADOW } from '../../feedback/Dialog/Dialog.metrics';

const recorded: Array<Record<string, unknown>> = [];
const lastWith = (key: string, value: unknown) => recorded.filter((props) => props[key] === value).at(-1);
const styleOf = (testID: string): ViewStyle =>
  StyleSheet.flatten(lastWith('testID', testID)?.['style'] as StyleProp<ViewStyle>);
/** The props of the last text drawn with these words. */
const textOf = (words: string) => recorded.filter(({ children }) => [children].flat().join('') === words).at(-1);
/** The style given to a text: jsdom misreads the `font` shorthand under it. */
const typeOf = (words: string): TextStyle => StyleSheet.flatten(textOf(words)?.['style'] as StyleProp<TextStyle>);
const contentOf = (testID: string): ViewStyle =>
  StyleSheet.flatten(lastWith('testID', testID)?.['contentContainerStyle'] as StyleProp<ViewStyle>);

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
    useWindowDimensions: () => ({ width: 390, height: 800, scale: 1, fontScale: 1 }),
    Pressable: record(actual.Pressable),
    ScrollView: record(actual.ScrollView),
    Text: record(actual.Text),
    TextInput: record(actual.TextInput),
    View: record(actual.View),
  };
});

const command = (id: string, label: string, more: Partial<PaletteCommand> = {}): PaletteCommand => ({
  id,
  label,
  action: () => undefined,
  ...more,
});
const commands: PaletteCommand[] = [
  command('home', 'Início', { description: 'Ir para a página inicial', category: 'Navegação', shortcut: 'Ctrl+H' }),
  command('orders', 'Pedidos', { category: 'Navegação', keywords: ['vendas'] }),
  command('export', 'Exportar', { category: 'Ações rápidas' }),
  command('help', 'Ajuda'),
];

const light = createUiTheme({ mode: 'light' });
const dark = createUiTheme({ mode: 'dark' });
const noop = (): void => undefined;

const element = (props: Partial<CommandPaletteProps> = {}, theme = light) => (
  <UiProvider theme={theme}>
    <CommandPalette open copy={PT_BR_COMMAND_PALETTE_COPY} onClose={noop} commands={commands} {...props} />
  </UiProvider>
);
const show = (props?: Partial<CommandPaletteProps>, theme = light) => render(element(props, theme));

const field = (): HTMLInputElement => screen.getByTestId('command-palette-input');
const search = (value: string) => fireEvent.change(field(), { target: { value } });
const row = (id: string): HTMLElement => screen.getByTestId(`command-palette-item-${id}`);
const rows = (): string[] =>
  screen
    .queryAllByTestId(/^command-palette-item-/)
    .map((node) => (node.getAttribute('data-testid') ?? '').replace('command-palette-item-', ''));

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

beforeEach(() => {
  recorded.length = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('CommandPalette on React Native: the layer', () => {
  it('draws nothing while closed, and a dialog once open', async () => {
    const { rerender } = show({ open: false });
    await isGone(() => screen.queryByRole('dialog'));
    rerender(element());
    expect(within(screen.getByRole('dialog')).getByTestId('command-palette')).toBeInTheDocument();
  });

  it('closes on Escape, the hardware back button, on its button and on a press on the backdrop', () => {
    const onClose = vi.fn();
    show({ onClose });
    fireEvent.keyUp(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: PT_BR_COMMAND_PALETTE_COPY.closeSearch }));
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.mouseDown(screen.getByTestId('command-palette-backdrop'));
    fireEvent.mouseUp(screen.getByTestId('command-palette-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('opens again with an empty field', () => {
    const { rerender } = show();
    search('ped');
    expect(rows()).toEqual(['orders']);
    expect(lastWith('testID', 'command-palette-input')).toMatchObject({ value: 'ped' });
    rerender(element({ open: false }));
    rerender(element());
    expect(field()).toHaveValue('');
    expect(rows()).toHaveLength(4);
  });

  it.each([['dataTestId'], ['testID'], ['data-testid']])('names its parts after %s', (prop) => {
    show({ [prop]: 'acoes' });
    expect(screen.getByTestId('acoes')).toBeInTheDocument();
    for (const part of ['input', 'close', 'list', 'backdrop', 'item-home', 'group-ações-rápidas']) {
      expect(screen.getByTestId(`acoes-${part}`)).toBeInTheDocument();
    }
  });
});

describe('CommandPalette on React Native: the field', () => {
  it('ends a long placeholder in an ellipsis, for the eye alone, until something is typed', async () => {
    const words = PT_BR_COMMAND_PALETTE_COPY.placeholder ?? '';
    show();
    const drawn = () => screen.queryByText(words);
    expect(textOf(words)).toMatchObject({ numberOfLines: 1, ellipsizeMode: 'tail' });
    expect(drawn()?.closest('[aria-hidden="true"]')).toHaveStyle({ pointerEvents: 'none' });
    expect(lastWith('testID', 'command-palette-input')).toMatchObject({ placeholderTextColor: 'transparent' });
    expect(field()).toHaveAccessibleName(words);
    search('p');
    await isGone(drawn);
    search('');
    expect(drawn()).toBeInTheDocument();
  });

  it('draws no placeholder over a value of the parent, and draws it again once the parent empties the field', async () => {
    const searchRow = (value: string) => (
      <UiProvider theme={light}>
        <PaletteSearch
          testId="alone"
          fieldRef={{ current: null }}
          autoFocus={false}
          value={value}
          placeholder="Buscar"
          closeLabel="Fechar"
          onChange={noop}
          onClose={noop}
        />
      </UiProvider>
    );
    const drawn = () => screen.queryByText('Buscar');
    const { rerender } = render(searchRow('ped'));
    expect(screen.getByTestId('alone-input')).toHaveValue('ped');
    await isGone(drawn);
    rerender(searchRow(''));
    expect(drawn()).toBeInTheDocument();
    rerender(searchRow('exp'));
    await isGone(drawn);
  });

  it('opens with the focus on it, named by its placeholder', async () => {
    const { rerender } = show();
    expect(field()).toHaveAccessibleName(PT_BR_COMMAND_PALETTE_COPY.placeholder ?? '');
    await waitFor(() => expect(field()).toHaveFocus());
    rerender(element({ placeholder: 'O que você procura?' }));
    expect(field()).toHaveAttribute('placeholder', 'O que você procura?');
    expect(field()).toHaveAccessibleName('O que você procura?');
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
    expect(lastWith('testID', 'command-palette-input')).toMatchObject({ autoFocus: true });
  });

  it('is focused after the window is shown on Android', async () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    show();
    expect(lastWith('testID', 'command-palette-input')).toMatchObject({ autoFocus: false });
    // The browser's modal has focused the field already: away from it first.
    moveFocusTo(screen.getByTestId('command-palette-close'));
    await waitFor(() => expect(field()).toHaveFocus());
  });

  it('leaves the words as they are typed, and tells the keyboard what its key is', () => {
    show();
    expect(lastWith('testID', 'command-palette-input')).toMatchObject({
      autoCapitalize: 'none',
      autoComplete: 'off',
      autoCorrect: false,
      spellCheck: false,
      returnKeyType: 'search',
      blurOnSubmit: false,
    });
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    show({ dataTestId: 'phone' });
    expect(lastWith('testID', 'phone-input')).toMatchObject({ blurOnSubmit: true });
  });
});

describe('CommandPalette on React Native: the list', () => {
  it('finds a command by its label, description, category or keywords, a typo forgiven', () => {
    show();
    search('pedidso');
    expect(rows()).toEqual(['orders']);
    search('página inicial');
    expect(rows()).toEqual(['home']);
    search('vendas');
    expect(rows()).toEqual(['orders']);
    search('ações');
    expect(rows()).toEqual(['export']);
  });

  it('groups by category, one with none under the general one', () => {
    show();
    const group = (name: string) => within(screen.getByTestId(`command-palette-group-${name}`));
    expect(group('navegação').getByText('Pedidos')).toBeInTheDocument();
    expect(group('ações-rápidas').getByText('Exportar')).toBeInTheDocument();
    expect(group('geral').getByText('Ajuda')).toBeInTheDocument();
    expect(screen.getByTestId('command-palette-group-label-navegação')).toHaveTextContent('Navegação');
  });

  it.each(['constructor', 'toString', '__proto__'])('draws a group named %s like any other', (category) => {
    show({ commands: [...commands, command('odd', 'Outro', { category })] });
    const group = within(screen.getByTestId(`command-palette-group-${category.toLowerCase()}`));
    expect(group.getByText('Outro')).toBeInTheDocument();
    expect(rows()).toEqual([...commands.map(({ id }) => id), 'odd']);
  });

  it('names no category when there is only one', async () => {
    show();
    search('pedidos');
    await isGone(() => screen.queryByTestId('command-palette-group-label-navegação'));
    expect(screen.getByTestId('command-palette-group-navegação')).toBeInTheDocument();
  });

  it('is a list of buttons to a reader, each with its words and its shortcut', () => {
    show();
    expect(screen.getByRole('list')).toBe(screen.getByTestId('command-palette-list'));
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(row('home')).toHaveAttribute('role', 'button');
    expect(row('home')).toHaveTextContent('InícioIr para a página inicialCtrl+H');
    expect(row('orders')).toHaveTextContent(/^Pedidos$/);
  });

  it('runs, reports and closes on a tap, and remembers it', () => {
    const calls: string[] = [];
    const props: Partial<CommandPaletteProps> = {
      commands: [command('home', 'Início', { action: () => calls.push('action') }), command('help', 'Ajuda')],
      onCommandExecute: ({ id }) => calls.push(`execute ${id}`),
      onClose: () => calls.push('close'),
    };
    const { rerender } = show(props);
    expect(screen.getAllByText('Início')).toHaveLength(1);
    fireEvent.click(row('home'));
    expect(calls).toEqual(['action', 'execute home', 'close']);
    rerender(element({ ...props, open: false }));
    rerender(element(props));
    expect(screen.getByTestId('command-palette-group-recent')).toHaveTextContent(PT_BR_COMMAND_PALETTE_COPY.recent);
    expect(rows()).toEqual(['home', 'help']);
  });

  it('puts the recent commands first, under their own title and over a line', async () => {
    const { rerender } = show({ recentCommands: ['help'] });
    expect(rows()).toEqual(['help', 'home', 'orders', 'export']);
    expect(within(screen.getByTestId('command-palette-group-recent')).getByTestId('icon-History')).toBeInTheDocument();
    expect(screen.getByRole('separator')).toBe(screen.getByTestId('command-palette-divider'));
    search('ajuda');
    expect(rows()).toEqual(['help']);
    await isGone(() => screen.queryByTestId('command-palette-group-recent'));
    search('');
    rerender(element({ showRecent: false }));
    await isGone(() => screen.queryByTestId('command-palette-group-recent'));
    expect(rows()).toEqual(['home', 'orders', 'export', 'help']);
  });

  it('draws no line when every command is a recent one', async () => {
    show({ commands: [command('help', 'Ajuda')], recentCommands: ['help'] });
    expect(screen.getByTestId('command-palette-group-recent')).toBeInTheDocument();
    await isGone(() => screen.queryByRole('separator'));
  });

  it('draws no heading over no row: neither for unknown recents nor for a group the recents emptied', async () => {
    const { unmount } = show({ recentCommands: ['gone'] });
    await isGone(() => screen.queryByTestId('command-palette-group-recent'));
    unmount();
    show({ recentCommands: ['help', 'gone', 'lost', 'old'] });
    await isGone(() => screen.queryByTestId('command-palette-group-geral'));
    // Unknown ids take nothing from the line between the recents and the rest.
    expect(screen.getByTestId('command-palette-divider')).toBeInTheDocument();
  });

  it('counts what it found, in the words of the host', () => {
    show();
    expect(screen.getByText(PT_BR_COMMAND_PALETTE_COPY.commandCount?.(4) ?? '')).toBeInTheDocument();
    search('pedidos');
    expect(screen.getByText(PT_BR_COMMAND_PALETTE_COPY.commandCount?.(1) ?? '')).toBeInTheDocument();
  });

  it('says that nothing was found, and what to do next', async () => {
    show();
    search('zzz');
    const empty = screen.getByTestId('command-palette-no-results');
    expect(empty).toHaveTextContent(PT_BR_COMMAND_PALETTE_COPY.noCommandsFound?.('zzz') ?? '');
    expect(empty).toHaveTextContent(PT_BR_COMMAND_PALETTE_COPY.tryAnotherTerm);
    await isGone(() => screen.queryByTestId('command-palette-list'));
  });

  it('leaves the keyboard hints out', async () => {
    show();
    for (const hint of ['execute', 'navigate', 'close'] as const) {
      await isGone(() => screen.queryByText(PT_BR_COMMAND_PALETTE_COPY[hint]));
    }
  });

  it('takes the first tap with the keyboard up, and leaves the focus in the field', () => {
    show();
    expect(lastWith('testID', 'command-palette-list')).toMatchObject({ keyboardShouldPersistTaps: 'handled' });
    expect(fireEvent.mouseDown(row('home'))).toBe(false);
  });

  it('shows a ring on the row the keyboard is on', () => {
    show();
    expect(row('orders')).toHaveStyle({ outlineWidth: '0px' });
    // jsdom has no `:focus-visible` for a synthetic focus: the row is asked for it.
    vi.spyOn(row('orders'), 'matches').mockReturnValue(true);
    hearFocus(row('orders'));
    expect(row('orders')).toHaveStyle({ outlineWidth: '2px', outlineOffset: '-2px' });
    fireEvent.blur(row('orders'));
    expect(row('orders')).toHaveStyle({ outlineWidth: '0px' });
  });

  it('draws an icon as given, a character of text included', async () => {
    show({ commands: [command('a', 'Com ícone', { icon: '★' }), command('b', 'Sem ícone')] });
    expect(within(row('a')).getByText('★')).toBeInTheDocument();
    expect(row('b')).toHaveTextContent(/^Sem ícone$/);
  });
});

describe('CommandPalette on React Native: the look', () => {
  it.each([
    [undefined, 640],
    [300, 300],
    [2000, 640],
    ['50%' as const, 179],
  ])('is as wide as width %s asks, up to the room there is', (width, expected) => {
    show({ width });
    expect(styleOf('command-palette')).toMatchObject({ width: expected, maxWidth: '100%' });
  });

  it.each([
    [undefined, 400],
    [300, 300],
    ['50%' as const, 400],
    ['75%' as const, 600],
  ])('is no taller than maxHeight %s', (maxHeight, expected) => {
    show({ maxHeight });
    expect(styleOf('command-palette')).toMatchObject({ maxHeight: expected, flexShrink: 1 });
    expect(styleOf('command-palette-list')).toMatchObject({ flexGrow: 0, flexShrink: 1 });
  });

  it('stands a fifth down the window, a room that gives way before the paper does', () => {
    show();
    expect(styleOf('command-palette-spacer')).toMatchObject({ height: 144, pointerEvents: 'none' });
    expect(styleOf('command-palette-spacer').flexShrink).toBeGreaterThan(1000);
  });

  it('keeps clear of the keyboard', () => {
    vi.spyOn(keyboard, 'useKeyboardOverlap').mockReturnValue({ overlap: 300, onLayout: noop });
    show();
    expect(screen.getByTestId('command-palette').parentElement).toHaveStyle({ paddingBottom: '316px' });
  });

  it('is a raised, opaque paper with the caller style on top', () => {
    show({ style: { marginTop: 7 } }, dark);
    expect(styleOf('command-palette')).toMatchObject({
      backgroundColor: dark.palette.background.paper,
      borderWidth: 1,
      borderColor: alpha(dark.palette.divider, 0.18),
      borderRadius: dark.radius.lg,
      boxShadow: DIALOG_PAPER_SHADOW,
      marginTop: 7,
    });
  });

  it('sets its words in the web sizes', () => {
    show({ recentCommands: ['help'] });
    expect(typeOf('Pedidos')).toMatchObject({ fontSize: 14.4 });
    expect(typeOf('Ir para a página inicial')).toMatchObject({ fontSize: 12 });
    expect(typeOf('Ctrl+H')).toMatchObject({ fontSize: 11.2,
      fontFamily: 'monospace',
      color: light.palette.text.primary,
    });
    expect(typeOf('Navegação')).toMatchObject({ fontSize: 12, fontWeight: '600', textTransform: 'uppercase' });
    expect(typeOf(PT_BR_COMMAND_PALETTE_COPY.commandCount?.(4) ?? '')).toMatchObject({ fontSize: 12 });
    expect(contentOf('command-palette-list')).toMatchObject({ padding: 8 });
  });

  it.each([
    ['light', light],
    ['dark', dark],
  ])('writes in inks that can be read on the %s paper', (_mode, theme) => {
    show({}, theme);
    const { paper, default: ground } = theme.palette.background;
    const bar = blend(paper, ground, 0.4);
    const count = typeOf(PT_BR_COMMAND_PALETTE_COPY.commandCount?.(4) ?? '').color as string;
    const placeholder = typeOf(PT_BR_COMMAND_PALETTE_COPY.placeholder ?? '').color as string;
    const over = (ink: string, under: string): string => {
      const [r, g, b, a = 1] = (ink.match(/[\d.]+/g) ?? []).map(Number);
      return ink.startsWith('#') ? ink : blend(under, `rgb(${r}, ${g}, ${b})`, a);
    };
    for (const [ink, under] of [
      [typeOf('Pedidos').color as string, paper],
      [typeOf('Ir para a página inicial').color as string, paper],
      [typeOf('Navegação').color as string, paper],
      [count, bar],
      [placeholder, bar],
    ] as const) {
      expect(getContrastRatio(over(ink, under), under)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

/** The drawn box around a node. */
const boxOf = (node: HTMLElement): HTMLElement => node.parentElement as HTMLElement;

describe('CommandPalette on React Native: the boxes', () => {
  it('stands in a layer that keeps a margin, over a dimmed screen', () => {
    show();
    expect(boxOf(screen.getByTestId('command-palette'))).toHaveStyle({
      flexGrow: '1',
      alignItems: 'center',
      padding: '16px',
    });
    expect(screen.getByTestId('command-palette-backdrop')).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0.6)' });
  });

  it('cuts what it holds to its corners, and lets it shrink', () => {
    show();
    const content = screen.getByTestId('command-palette').firstElementChild;
    expect(content).toHaveStyle({ overflowX: 'hidden', flexShrink: '1', borderTopLeftRadius: `${light.radius.lg - 1}px` });
  });

  it('gives the field a whole row to tap, with no ring of its own', () => {
    show();
    expect(styleOf('command-palette-input')).toMatchObject({
      fontFamily: light.typography.fontFamily,
      fontSize: 18,
      fontWeight: '400',
      letterSpacing: expect.any(Number),
      color: light.palette.text.primary,
      flex: 1,
      minWidth: 0,
      minHeight: 64,
      paddingVertical: 8,
      paddingHorizontal: 8,
      borderWidth: 0,
      outlineStyle: 'solid',
      outlineWidth: 0,
      includeFontPadding: false,
      textAlignVertical: 'center',
    });
  });

  it('draws the search row and the footer as bars that never shrink', () => {
    show();
    const bar = { flexShrink: '0', backgroundColor: alpha(light.palette.background.default, 0.4) };
    const footer = boxOf(screen.getByText(PT_BR_COMMAND_PALETTE_COPY.commandCount?.(4) ?? ''));
    const line = alpha(light.palette.divider, 0.12);
    expect(boxOf(boxOf(field()))).toHaveStyle({
      ...bar,
      flexDirection: 'row',
      alignItems: 'center',
      gap: '8px',
      paddingLeft: '16px',
      paddingRight: '16px',
      borderBottomWidth: '1px',
      borderBottomStyle: 'solid',
      borderBottomColor: line,
    });
    expect(footer).toHaveStyle({
      ...bar,
      alignItems: 'flex-end',
      paddingTop: '8px',
      paddingRight: '8px',
      borderTopWidth: '1px',
      borderTopStyle: 'solid',
      borderTopColor: line,
    });
  });

  it('sets a heading apart from the rows, its icon beside it', () => {
    show({ recentCommands: ['help'] });
    expect(styleOf('command-palette-group-recent')).toEqual({
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 8,
      paddingTop: 8,
      paddingHorizontal: 16,
      paddingBottom: 4,
    });
    expect(typeOf('Navegação')).toMatchObject({ flexShrink: 1, letterSpacing: 1.2 });
    expect(styleOf('command-palette-divider')).toEqual({
      height: 1,
      marginVertical: 8,
      backgroundColor: light.palette.divider,
    });
  });

  it('gives a row the touch floor and room around its words', () => {
    show();
    expect(row('home')).toHaveStyle({
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: `${TAP_FLOOR_PX}px`,
      marginBottom: '4px',
      paddingLeft: '16px',
      paddingRight: '16px',
      paddingTop: '8px',
      paddingBottom: '8px',
      borderTopLeftRadius: `${light.radius.md}px`,
      outlineStyle: 'solid',
      outlineColor: light.palette.primary.main,
    });
  });

  it('washes the row under the finger', async () => {
    show();
    const wash = { backgroundColor: alpha(light.palette.primary.main, 0.08) };
    expect(row('home')).not.toHaveStyle(wash);
    fireEvent.mouseDown(row('home'));
    await waitFor(() => expect(row('home')).toHaveStyle(wash));
  });

  it('lets a long shortcut take a line of its own, never the room of the words', () => {
    show();
    const text = boxOf(screen.getByText('Início'));
    const chip = boxOf(screen.getByText('Ctrl+H'));
    expect(boxOf(text)).toBe(boxOf(chip));
    expect(boxOf(text)).toHaveStyle({
      flexGrow: '1',
      minWidth: '0px',
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: '8px',
    });
    expect(text).toHaveStyle({
      flexBasis: 'auto',
      flexGrow: '1',
      flexShrink: '1',
      maxWidth: '100%',
      marginTop: '4px',
      marginBottom: '4px',
    });
    expect(chip).toHaveStyle({
      flexShrink: '0',
      maxWidth: '100%',
      minHeight: '20px',
      justifyContent: 'center',
      marginLeft: 'auto',
      paddingLeft: '8px',
      paddingRight: '8px',
      borderTopLeftRadius: `${light.radius.full}px`,
      backgroundColor: light.palette.action.selected,
    });
  });

  it('keeps a column for the icon, which a long label cannot take', () => {
    show({ commands: [command('a', 'Com ícone', { icon: '★' })] });
    expect(boxOf(screen.getByText('★'))).toHaveStyle({ minWidth: '40px', flexShrink: '0', alignItems: 'flex-start' });
  });

  it('centres what it says when nothing was found, and still takes a first tap', () => {
    show();
    search('zzz');
    expect(lastWith('testID', 'command-palette-no-results')).toMatchObject({ keyboardShouldPersistTaps: 'handled' });
    expect(styleOf('command-palette-no-results')).toMatchObject({ flexGrow: 0, flexShrink: 1 });
    expect(contentOf('command-palette-no-results')).toEqual({ paddingVertical: 32, paddingHorizontal: 16 });
    const quiet = { textAlign: 'center', color: light.palette.text.secondary };
    expect(typeOf(PT_BR_COMMAND_PALETTE_COPY.noCommandsFound?.('zzz') ?? '')).toMatchObject({ ...quiet, fontSize: 14 });
    expect(typeOf(PT_BR_COMMAND_PALETTE_COPY.tryAnotherTerm ?? '')).toMatchObject({ ...quiet, fontSize: 12, marginTop: 8 });
  });
});

it('has no web-only prop in its types', () => {
  expectTypeOf<CommandPaletteProps>().not.toHaveProperty('className');
  expectTypeOf<CommandPaletteProps['width']>().toEqualTypeOf<number | `${number}%` | undefined>();
  expectTypeOf<CommandPaletteProps['maxHeight']>().toEqualTypeOf<number | `${number}%` | undefined>();
});
