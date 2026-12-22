/**
 * The native `PickerSheet`: which surface it draws, what each part says, and
 * what a tap, a key and the soft keyboard do. The react-native elements are
 * recorded because react-native-web drops the props only a device reads.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Keyboard, Platform, StyleSheet, type EmitterSubscription, type KeyboardEvent, type StyleProp, type ViewStyle } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PickerSheet, type PickerSheetProps } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

type Props = Record<string, unknown>;
const recorded: Props[] = [];
const scrollTo = vi.fn();
const keyboardListeners = new Map<string, (event: KeyboardEvent) => void>();

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const record = (component: unknown, kind: string) =>
    React.forwardRef<unknown, Props>(function Recorded(props, ref) {
      recorded.push({ ...props, kind });
      return React.createElement(component as React.ElementType, { ...props, ref });
    });
  return {
    ...actual,
    Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } },
    Modal: record(actual.Modal, 'Modal'),
    Pressable: record(actual.Pressable, 'Pressable'),
    TextInput: record(actual.TextInput, 'TextInput'),
    View: record(actual.View, 'View'),
    ScrollView: React.forwardRef<unknown, Props>(function RecordedScroll(props, ref) {
      recorded.push({ ...props, kind: 'ScrollView' });
      React.useImperativeHandle(ref, () => ({ scrollTo }));
      return React.createElement(actual.ScrollView, props);
    }),
  };
});

const last = (key: string, value: unknown): Props => {
  const found = recorded.filter((props) => props[key] === value).at(-1);
  if (!found) throw new Error(`nothing drawn with ${key}=${String(value)}`);
  return found;
};
/** The view that fills the window and gives way to the keyboard: the one that measures itself. */
const overlay = (): Props => recorded.filter((props) => props.kind === 'View' && props.onLayout).at(-1) as Props;
/** A recorded style, flattened; a pressable's is asked for the given press. */
const styleOf = (testID: string, pressed = false): ViewStyle => {
  const { style } = last('testID', testID);
  const resolved = typeof style === 'function' ? (style as (s: { pressed: boolean }) => unknown)({ pressed }) : style;
  return StyleSheet.flatten(resolved as StyleProp<ViewStyle>);
};

const items: PickerSheetProps['items'] = [
  { id: 'drinks', label: 'Bebidas' },
  { id: 'juices', label: 'Sucos', meta: 'Bebidas › Sucos', indent: 1, selected: true },
  { id: 'none', label: 'Nenhuma', hideWhileSearching: true },
  { id: 'acai', label: 'Açaí', indent: 2 },
];

const light = createUiTheme({ mode: 'light' });
const dark = createUiTheme({ mode: 'dark' });

const element = (props: Partial<PickerSheetProps> = {}, theme = light) => (
  <UiProvider theme={theme}>
    <PickerSheet
      open
      animated={false}
      onClose={vi.fn()}
      onPick={vi.fn()}
      title="Categoria"
      searchPlaceholder="Buscar categoria"
      searchLabel="Buscar"
      closeLabel="Fechar"
      items={items}
      dataTestId="p"
      {...props}
    />
  </UiProvider>
);
const show = (props?: Partial<PickerSheetProps>, theme = light) => render(element(props, theme));

const field = (): HTMLInputElement => screen.getByRole('combobox');
const search = (value: string): boolean => fireEvent.change(field(), { target: { value } });
const rows = (): (string | null)[] => screen.queryAllByRole('option').map((row) => row.getAttribute('data-testid'));

/** react-native-web reads the window from the root element, on a resize. */
const setWidth = (width: number): void => {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  act(() => void window.dispatchEvent(new Event('resize')));
};

beforeEach(() => {
  recorded.length = 0;
  scrollTo.mockClear();
  keyboardListeners.clear();
  vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
    keyboardListeners.set(name, listener);
    return { remove: () => keyboardListeners.delete(name) } as unknown as EmitterSubscription;
  });
  setWidth(390);
});

afterEach(() => {
  setWidth(0);
  vi.restoreAllMocks();
});

describe('PickerSheet on React Native: the surface', () => {
  it('is a sheet at the bottom of a phone, square below and rounded above', () => {
    show();
    expect(styleOf('p')).toMatchObject({
      width: '100%',
      maxHeight: '88%',
      borderTopLeftRadius: 16,
      borderBottomLeftRadius: 0,
    });
    expect(screen.getByTestId('p').parentElement).toHaveStyle({ justifyContent: 'flex-end' });
  });

  it('is a centred dialog from 480px, and follows the window while open', () => {
    setWidth(480);
    show();
    expect(styleOf('p')).toMatchObject({ maxWidth: 520, maxHeight: 780, borderRadius: 14 });
    expect(screen.getByTestId('p').parentElement).toHaveStyle({ justifyContent: 'center' });
    setWidth(479);
    expect(styleOf('p')).toMatchObject({ maxHeight: '88%' });
  });

  it('is a dialog named by its title, which is a level 2 heading under the kicker', () => {
    show({ kicker: 'Produto' });
    expect(screen.getByRole('dialog', { name: 'Categoria' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Categoria', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Produto')).toBeInTheDocument();
  });

  it('draws nothing while closed', () => {
    show({ open: false });
    expect(screen.queryAllByRole('dialog')).toHaveLength(0);
  });

  it('fades unless told not to', () => {
    show({ animated: undefined });
    expect(last('kind', 'Modal')).toMatchObject({ animationType: 'fade', transparent: true });
    show({ animated: false });
    expect(last('kind', 'Modal')).toMatchObject({ animationType: 'none' });
  });

  it.each([
    ['the close button', () => fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))],
    ['the backdrop', () => fireEvent.click(screen.getByTestId('p-backdrop'))],
    ['the back button', () => (last('kind', 'Modal').onRequestClose as () => void)()],
  ])('closes from %s, handing the caller no event', (_name, press) => {
    const onClose = vi.fn();
    show({ onClose });
    act(() => void press());
    expect(onClose).toHaveBeenCalledExactlyOnceWith();
  });

  it('gives the 36px close button a 40px press area', () => {
    show();
    expect(styleOf('p-close')).toMatchObject({ width: 36, height: 36 });
    expect(last('testID', 'p-close')).toMatchObject({ hitSlop: 2 });
  });

  it('ends where the soft keyboard starts, and comes back down when it goes', () => {
    show();
    const padding = () => StyleSheet.flatten(overlay().style as StyleProp<ViewStyle>).paddingBottom ?? 0;
    act(() => (overlay().onLayout as (e: unknown) => void)({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 800 } } }));
    expect(padding()).toBe(0);
    act(() => keyboardListeners.get('keyboardDidShow')?.({ endCoordinates: { screenY: 500 } } as KeyboardEvent));
    expect(padding()).toBe(300);
    act(() => keyboardListeners.get('keyboardDidHide')?.({} as KeyboardEvent));
    expect(padding()).toBe(0);
  });
});

describe('PickerSheet on React Native: the search', () => {
  it('is a combobox over the list, not focused on open', () => {
    show();
    expect(field()).toHaveAccessibleName('Buscar');
    expect(field()).toHaveAttribute('placeholder', 'Buscar categoria');
    expect(field()).toHaveAttribute('aria-expanded', 'true');
    expect(field()).toHaveAttribute('aria-controls', screen.getByRole('listbox').id);
    expect(field()).not.toHaveAttribute('aria-activedescendant');
    // eslint-disable-next-line test-flakiness/no-focus-check -- the subject is the focus the open leaves alone
    expect(field()).not.toHaveFocus();
    expect(last('kind', 'TextInput').autoFocus).toBeUndefined();
  });

  it('finds with no accent, flattens the tree and hides what is not a thing to find', () => {
    show();
    expect(rows()).toEqual(['p-item-drinks', 'p-item-juices', 'p-item-none', 'p-item-acai']);
    expect(styleOf('p-item-acai')).toMatchObject({ paddingLeft: 56 });
    search('acai');
    expect(rows()).toEqual(['p-item-acai']);
    expect(styleOf('p-item-acai')).toMatchObject({ paddingLeft: 10 });
    search('n');
    expect(rows()).toEqual([]);
  });

  it('forgets the query when it opens again', () => {
    const { rerender } = show();
    search('suc');
    rerender(element({ open: false }));
    rerender(element());
    expect(field()).toHaveValue('');
    expect(rows()).toHaveLength(items.length);
  });

  it('picks the first match from the submit key, once, and keeps the keyboard up', () => {
    const onPick = vi.fn();
    show({ onPick });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onPick).not.toHaveBeenCalled();
    search('suc');
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onPick).toHaveBeenCalledExactlyOnceWith('juices');
    expect(last('kind', 'TextInput')).toMatchObject({ blurOnSubmit: false, returnKeyType: 'search', autoCorrect: false });
  });

  it('walks the rows with the arrows, keeping the caret still, and draws the cursor only then', () => {
    const onPick = vi.fn();
    show({ onPick });
    search('a');
    expect(styleOf('p-item-drinks').boxShadow).toBeUndefined();
    search('');
    expect(fireEvent.keyDown(field(), { key: 'ArrowUp' })).toBe(false);
    expect(field()).toHaveAttribute('aria-activedescendant', screen.getByTestId('p-item-acai').id);
    expect(styleOf('p-item-acai').boxShadow).toEqual([expect.objectContaining({ inset: true })]);
    fireEvent.keyDown(field(), { key: 'ArrowDown' });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onPick).toHaveBeenCalledExactlyOnceWith('drinks');
  });

  it('scrolls the list no more than the cursor needs', () => {
    show();
    const lay = (testID: string, y: number, height: number) =>
      (last('testID', testID).onLayout as (e: unknown) => void)({ nativeEvent: { layout: { x: 0, y, width: 300, height } } });
    lay('p-list', 0, 100);
    rows().forEach((row, index) => lay(String(row), index * 50, 48));
    fireEvent.keyDown(field(), { key: 'ArrowDown' });
    expect(scrollTo).not.toHaveBeenCalled();
    fireEvent.keyDown(field(), { key: 'ArrowUp' });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 98, animated: false });
    (last('testID', 'p-list').onScroll as (e: unknown) => void)({ nativeEvent: { contentOffset: { y: 98 } } });
    fireEvent.keyDown(field(), { key: 'ArrowDown' });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
  });

  it('shows its focus with the accent, and no ring of the browser', () => {
    show();
    act(() => (last('kind', 'TextInput').onFocus as (e: unknown) => void)({ nativeEvent: {} }));
    expect(StyleSheet.flatten(last('kind', 'TextInput').style as StyleProp<ViewStyle>)).toMatchObject({
      borderColor: light.palette.primary.main,
      outlineStyle: 'solid',
      outlineWidth: 0,
    });
  });
});

describe('PickerSheet on React Native: the list', () => {
  it('takes the first tap with the keyboard up, picks and closes nothing', () => {
    const onPick = vi.fn();
    const onClose = vi.fn();
    show({ onPick, onClose });
    expect(last('testID', 'p-list')).toMatchObject({ keyboardShouldPersistTaps: 'handled' });
    fireEvent.click(screen.getByTestId('p-item-juices'));
    expect(onPick).toHaveBeenCalledExactlyOnceWith('juices');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('marks the selected row in words, wash and check', () => {
    show();
    expect(screen.getByRole('option', { selected: true })).toBe(screen.getByTestId('p-item-juices'));
    expect(screen.getByTestId('p-check-juices')).toBeInTheDocument();
    expect(screen.queryAllByTestId('p-check-drinks')).toHaveLength(0);
    expect(styleOf('p-item-juices', true).backgroundColor).toBe(styleOf('p-item-juices').backgroundColor);
  });

  it.each([
    ['light', light, 'rgba(0, 0, 0, 0.06)'],
    ['dark', dark, 'rgba(255, 255, 255, 0.06)'],
  ])('presses with half of the divider\'s own strength in %s', (_mode, theme, wash) => {
    show({}, theme);
    expect(styleOf('p-item-drinks').backgroundColor).toBe('transparent');
    expect(styleOf('p-item-drinks', true).backgroundColor).toBe(wash);
  });

  it('offers to create what no label names, last, and hands the trimmed query over', () => {
    const onCreate = vi.fn();
    show({ onCreate, createLabel: (query) => `Criar "${query}"`, createMeta: () => 'Abre o cadastro' });
    expect(screen.queryAllByTestId('p-create')).toHaveLength(0);
    search('sucos');
    expect(rows()).toEqual(['p-item-juices']);
    search(' suco ');
    expect(rows()).toEqual(['p-item-juices', 'p-create']);
    expect(screen.getByTestId('p-create')).toHaveTextContent('Criar "suco"');
    expect(screen.getByTestId('p-create-meta')).toHaveTextContent('Abre o cadastro');
    fireEvent.click(screen.getByTestId('p-create'));
    expect(onCreate).toHaveBeenCalledExactlyOnceWith('suco');
  });

  it('says so when nothing matches, and draws nothing when the caller has no words for it', () => {
    const { rerender } = show({ emptyText: (query) => `Nada para "${query}"` });
    search('zzz');
    expect(screen.getByRole('status')).toHaveTextContent('Nada para "zzz"');
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    expect(field()).not.toHaveAttribute('aria-controls');
    rerender(element());
    expect(screen.queryAllByRole('status')).toHaveLength(0);
  });

  it('speaks the empty text on iOS, which has no live region', () => {
    const announce = vi.fn();
    // react-native-web has no such method: only iOS calls it.
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: announce });
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    show({ emptyText: (query) => `Nada para "${query}"` });
    expect(announce).not.toHaveBeenCalled();
    search('zzz');
    expect(announce).toHaveBeenCalledExactlyOnceWith('Nada para "zzz"', { queue: true });
  });

  it('opens empty with no list, and draws the foot under it', () => {
    show({ items: [], emptyText: () => 'Nenhuma categoria', foot: 'Uma nota.' });
    expect(screen.getByRole('status')).toHaveTextContent('Nenhuma categoria');
    expect(screen.getByTestId('p-foot')).toHaveTextContent('Uma nota.');
  });

  it('scales with the density of the theme', () => {
    const compact = createUiTheme({ mode: 'light', density: 0.75 });
    show({}, compact);
    expect(styleOf('p-item-drinks')).toMatchObject({ minHeight: 33 });
  });
});
