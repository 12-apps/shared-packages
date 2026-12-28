/**
 * The native `CategorySelect`: which surface it opens, what each part says, and
 * what a tap, a key, Back and the soft keyboard do. The react-native elements
 * are recorded because react-native-web drops the props only a device reads.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Dimensions, Keyboard, Platform, StyleSheet, type EmitterSubscription, type KeyboardEvent, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CategorySelect, type CategorySelectOption, type CategorySelectProps } from './index.native';
import { PT_BR_CATEGORY_SELECT_COPY as copy } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { pressWithMouse } from '../../../__tests__/press.native';
import { textOutsideText } from '../../../test-utils/bare-text';
import { blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { Tooltip } from '../../data-display/Tooltip/Tooltip.native';
import { Dialog } from '../../feedback/Dialog/Dialog.native';
import { Form } from '../Form/Form.native';

type Props = Record<string, unknown>;
const recorded: Props[] = [];
const keyboardListeners = new Map<string, (event: KeyboardEvent) => void>();

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const record = (component: unknown, kind: string) =>
    Object.assign(
      React.forwardRef<unknown, Props>(function Recorded(props, ref) {
        recorded.push({ ...props, kind });
        return React.createElement(component as React.ElementType, { ...props, ref });
      }),
      // The platform reads which field holds the focus from it.
      { State: (component as { State?: unknown }).State },
    );
  return {
    ...actual,
    FlatList: record(actual.FlatList, 'FlatList'),
    Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } },
    Modal: record(actual.Modal, 'Modal'),
    Pressable: record(actual.Pressable, 'Pressable'),
    ScrollView: record(actual.ScrollView, 'ScrollView'),
    TextInput: record(actual.TextInput, 'TextInput'),
    View: record(actual.View, 'View'),
  };
});

const last = (testID: string): Props => {
  const found = recorded.filter((props) => props.testID === testID).at(-1);
  if (!found) throw new Error(`nothing drawn as ${testID}`);
  return found;
};
/** A recorded style, flattened; a pressable's is asked for the given press. */
const styleOf = (testID: string, pressed = false): ViewStyle => {
  const { style } = last(testID);
  const resolved = typeof style === 'function' ? (style as (s: { pressed: boolean }) => unknown)({ pressed }) : style;
  return StyleSheet.flatten(resolved as StyleProp<ViewStyle>);
};

const options: CategorySelectOption[] = [
  { id: 'drinks', name: 'Bebidas', count: 9 },
  { id: 'water', name: 'Águas', parentId: 'drinks', count: 4 },
  { id: 'juice', name: 'Sucos', parentId: 'drinks', count: 5 },
  { id: 'food', name: 'Pratos', count: 3 },
  { id: 'pasta', name: 'Massas', parentId: 'food', count: 3 },
  { id: 'gift', name: 'Vale-presente' },
];
const deep: CategorySelectOption[] = [...options, { id: 'orange', name: 'Suco de laranja', parentId: 'juice' }];

const light = createUiTheme({ mode: 'light' });
const dark = createUiTheme({ mode: 'dark' });
/** `HIGHLIGHT_MARK`, as the browser reads it. */
const MARK = 'rgb(255, 242, 168)';
/** WCAG AA for text of this size. */
const READS = 4.5;

type Given = Partial<Omit<CategorySelectProps, 'mode' | 'value' | 'onChange' | 'copy'>>;
type Changed<T> = (next: T) => void;

/** Holds the applied value, as a caller does. */
function Multi({ start = [], onChange, ...given }: Given & { start?: string[]; onChange?: Changed<string[]> }): React.JSX.Element {
  const [value, setValue] = React.useState(start);
  const change = (next: string[]): void => {
    setValue(next);
    onChange?.(next);
  };
  return <CategorySelect dataTestId="c" options={options} {...given} copy={copy} value={value} onChange={change} />;
}

function Single({ start = null, onChange, ...given }: Given & { start?: string | null; onChange?: Changed<string | null> }): React.JSX.Element {
  const [value, setValue] = React.useState(start);
  const change = (next: string | null): void => {
    setValue(next);
    onChange?.(next);
  };
  return <CategorySelect dataTestId="c" options={options} {...given} mode="single" copy={copy} value={value} onChange={change} />;
}

const themed = (child: React.ReactNode): React.JSX.Element => <UiProvider theme={light}>{child}</UiProvider>;
const show = (child: React.ReactNode) => render(themed(child));
const at = (suffix: string): HTMLElement => screen.getByTestId(`c-${suffix}`);
const none = (suffix: string): void => expect(screen.queryAllByTestId(`c-${suffix}`)).toHaveLength(0);
/** Through the prototype: the flakiness lint crashes on `act(() => x.focus())` (as `Tabs`' tests say). */
const focusOn = (suffix: string): void => act(() => HTMLElement.prototype.focus.call(at(suffix)));
/** jsdom gives a nested text the word `inherit`, not the ink. */
const inkOf = (node: HTMLElement): string => {
  const { color } = getComputedStyle(node);
  return color === 'inherit' && node.parentElement ? inkOf(node.parentElement) : color;
};
/** The ink as the eye sees it on the mark. */
const onMark = (node: HTMLElement): string => {
  const ink = inkOf(node);
  return blend(MARK, ink, decomposeColor(ink).values[3] ?? 1);
};
/** Every hit marked in the list. */
const marked = (): HTMLElement[] =>
  [...at('list').querySelectorAll<HTMLElement>('*')].filter((node) => getComputedStyle(node).backgroundColor === MARK);
const press = (suffix: string): void => void fireEvent.click(at(suffix));
const open = (child: React.ReactNode): void => {
  show(child);
  press('trigger');
};
const search = (value: string): void => void fireEvent.change(at('search'), { target: { value } });
/** The rows on show, top down, by the id each stands for. */
const rows = (): (string | undefined)[] =>
  [...at('list').querySelectorAll('[data-testid^="c-category-"], [data-testid^="c-option-"]')].map((row) =>
    row.getAttribute('data-testid')?.replace(/^c-(category|option)-/, ''),
  );

const BROWSER = { width: 1280, height: 768 };
/** react-native-web reads the window from the root element, on a resize. */
const setWindow = ({ width, height }: { width: number; height: number }): void => {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height });
  act(() => void window.dispatchEvent(new Event('resize')));
};
const layout = (props: Props, height: number, width = 390): void =>
  act(() => (props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { x: 0, y: 0, width, height } } }));
const modal = (): Props => recorded.filter((props) => props.kind === 'Modal').at(-1) as Props;
/** The view that fills the window and measures itself against the keyboard; the paper has a name. */
const layer = (): Props => recorded.filter((props) => props.kind === 'View' && props.onLayout && !props.testID).at(-1) as Props;
const raiseKeyboard = (screenY: number): void =>
  act(() => keyboardListeners.get('keyboardDidShow')?.({ endCoordinates: { screenY } } as KeyboardEvent));
const pressBack = (): void =>
  act(() => (recorded.filter((props) => props.kind === 'Modal' && props.visible !== false).at(-1)?.onRequestClose as () => void)());

beforeEach(() => {
  recorded.length = 0;
  keyboardListeners.clear();
  vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
    keyboardListeners.set(name, listener);
    return { remove: () => keyboardListeners.delete(name) } as unknown as EmitterSubscription;
  });
  setWindow({ width: 390, height: 844 });
});

afterEach(() => {
  vi.restoreAllMocks();
  setWindow({ width: 0, height: 0 });
});

describe('CategorySelect on React Native: the closed field', () => {
  it('is a button that opens a dialog, named by its label and by what it shows', () => {
    show(<Multi label="Categoria do produto" start={['water', 'juice']} />);
    const trigger = screen.getByRole('button', { name: 'Categoria do produto, Categoria, 2 selecionadas' });
    expect(trigger).toBe(at('trigger'));
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(at('count')).toHaveTextContent(/^2$/);
  });

  it('is named by what it shows alone when it has no label', () => {
    show(<Single start="juice" />);
    expect(at('trigger')).toHaveAccessibleName('Bebidas › Sucos');
    none('count');
  });

  it('says the value and the error apart from the name on a device', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    show(<Multi label="Categoria do produto" start={['water']} error="Escolha outra" />);
    expect(last('c-trigger')).toMatchObject({
      accessibilityLabel: 'Categoria do produto',
      accessibilityValue: { text: 'Categoria, 1 selecionada' },
      accessibilityHint: 'Escolha outra',
    });
  });

  it('is described by its error, and by nothing when the error is empty', () => {
    const { rerender } = show(<Multi error="Escolha uma" />);
    expect(at('trigger')).toHaveAccessibleDescription('Escolha uma');
    expect(at('message')).toHaveTextContent('Escolha uma');
    rerender(themed(<Multi error="" />));
    expect(at('trigger')).not.toHaveAttribute('aria-describedby');
    none('message');
  });

  it('has the danger edge with an error, over what the edge says of the focus, the selection and the open panel', () => {
    const edge = (): unknown => styleOf('c-trigger').borderColor;
    const danger = light.palette.danger.main;
    const { rerender } = show(<Multi error="Escolha uma" />);
    expect(edge()).toBe(danger);
    focusOn('trigger');
    expect(edge()).toBe(danger);
    // The focus still shows, by its ring.
    expect(styleOf('c-trigger').boxShadow).toBeTruthy();
    press('trigger');
    expect(edge()).toBe(danger);
    rerender(themed(<Multi key="picked" start={['water']} error="Escolha outra" />));
    expect(edge()).toBe(danger);
    rerender(themed(<Multi key="valid" error="" />));
    expect(edge()).not.toBe(danger);
  });

  it('keeps a long name on one line inside the field', () => {
    show(<Single start="long" options={[{ id: 'long', name: 'Bebidas alcoólicas importadas da região do Douro' }]} />);
    expect(at('trigger').firstElementChild).toHaveStyle({ textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '190px' });
  });

  it('is as tall as an Input of its size, and as wide as its container when asked', () => {
    const { rerender } = show(<Multi />);
    expect(styleOf('c-trigger')).toMatchObject({ minHeight: 40 });
    expect(at('trigger').parentElement).toHaveStyle({ alignSelf: 'flex-start' });
    rerender(themed(<Multi size="lg" fullWidth />));
    expect(styleOf('c-trigger')).toMatchObject({ minHeight: 48 });
    expect(at('trigger').parentElement).toHaveStyle({ alignSelf: 'stretch' });
  });

  it('does not open while disabled, and its × does nothing', () => {
    const onChange = vi.fn();
    open(<Multi disabled start={['water']} onChange={onChange} />);
    press('clear-trigger');
    none('panel');
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('CategorySelect on React Native: the × of the closed field', () => {
  it.each([
    ['multi', <Multi key="m" start={['water']} onChange={(next) => told(next)} />, []],
    ['single', <Single key="s" start="water" onChange={(next) => told(next)} />, null],
  ])('empties the applied value beside the trigger, never inside it: %s', (_mode, field, empty) => {
    show(field);
    const clear = screen.getByRole('button', { name: copy.clearSelection });
    expect(at('trigger')).not.toContainElement(clear);
    fireEvent.click(clear);
    expect(told).toHaveBeenCalledExactlyOnceWith(empty);
    none('panel');
    none('clear-trigger');
    // eslint-disable-next-line test-flakiness/no-focus-check -- the subject is where the focus of a button that is gone goes
    expect(at('trigger')).toHaveFocus();
  });

  it('takes a finger on 44px and stops short of the caret', () => {
    show(<Multi start={['water']} />);
    const { width, top, bottom, right } = styleOf('c-clear-trigger');
    expect(width).toBeGreaterThanOrEqual(44);
    expect(40 - Number(top) - Number(bottom)).toBeGreaterThanOrEqual(44);
    // The border, the trigger's end padding and the 14px caret.
    expect(right).toBe(1 + Number(styleOf('c-trigger').paddingRight) + 14);
  });

  it('is not offered with nothing picked, nor when the value must stay', () => {
    const { rerender } = show(<Multi />);
    none('clear-trigger');
    rerender(themed(<Multi key="again" start={['water']} clearable={false} />));
    none('clear-trigger');
  });
});

const told = vi.fn();
beforeEach(() => told.mockClear());

describe('CategorySelect on React Native: the surface', () => {
  it('is a sheet at the foot of a window under 480px, and a panel beside the trigger from it', () => {
    open(<Multi label="Categoria" />);
    expect(screen.getByRole('dialog', { name: 'Categoria' })).toContainElement(at('panel'));
    expect(styleOf('c-panel')).toMatchObject({ width: '100%', maxHeight: '88%', borderTopLeftRadius: 18 });
    search('suc');
    setWindow({ width: 480, height: 844 });
    expect(styleOf('c-panel')).toMatchObject({ width: 340, borderRadius: 14 });
    // A window that is turned keeps the search.
    expect(at('search')).toHaveValue('suc');
  });

  it('never makes the panel wider or taller than the window', () => {
    setWindow({ width: 500, height: 300 });
    open(<Multi />);
    expect(styleOf('c-panel')).toMatchObject({ width: 340, maxHeight: 284 });
  });

  it('hangs the panel 6px under the trigger, on its left edge', () => {
    setWindow(BROWSER);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(200, 100, 120, 40));
    open(<Multi />);
    layout(last('c-panel'), 300, 340);
    expect(styleOf('c-panel')).toMatchObject({ transform: [{ translateX: 200 }, { translateY: 146 }] });
  });

  it.each([
    ['Back', pressBack],
    ['the backdrop', () => pressWithMouse(at('backdrop'))],
    ['Escape', () => void fireEvent.keyUp(at('search'), { key: 'Escape' })],
    ['the screen reader’s way out', () => act(() => (last('c-panel').onAccessibilityEscape as () => void)())],
  ])('closes from %s, drops the draft and gives the focus back', (_name, leave) => {
    const onChange = vi.fn();
    show(<Multi start={['water']} onChange={onChange} />);
    // A press focuses the button first in a browser, and jsdom's click does not.
    focusOn('trigger');
    press('trigger');
    press('option-juice');
    expect(at('apply')).toHaveTextContent(copy.footer.apply);
    leave();
    none('panel');
    expect(onChange).not.toHaveBeenCalled();
    // eslint-disable-next-line test-flakiness/no-focus-check -- the subject is the focus the panel gives back
    expect(at('trigger')).toHaveFocus();
    press('trigger');
    expect(at('option-juice')).toHaveAttribute('aria-selected', 'false');
    expect(at('option-water')).toHaveAttribute('aria-selected', 'true');
  });

  it('sends a device’s screen reader back to the trigger', () => {
    // react-native-web has no such call; React Native does.
    const info = AccessibilityInfo as { sendAccessibilityEvent?: unknown };
    const send = vi.fn();
    info.sendAccessibilityEvent = send;
    try {
      open(<Multi />);
      send.mockClear();
      press('apply');
      expect(send).toHaveBeenCalledExactlyOnceWith(at('trigger'), 'focus');
    } finally {
      delete info.sendAccessibilityEvent;
    }
  });

  it('puts the focus in the search when it opens', () => {
    open(<Multi />);
    focusOn('select-all');
    act(() => (modal().onShow as () => void)());
    // eslint-disable-next-line test-flakiness/no-focus-check -- the subject is the focus the open moves
    expect(at('search')).toHaveFocus();
  });

  it('lifts the sheet over the soft keyboard with its footer, and pads the system strip only without it', () => {
    show(
      <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 34, left: 0 }}>
        <Multi />
      </SafeAreaInsetsContext.Provider>,
    );
    press('trigger');
    layout(layer(), 844);
    const lift = (): number => Number(StyleSheet.flatten(layer().style as StyleProp<ViewStyle>).paddingBottom ?? 0);
    const footerFoot = (): number => Number(styleOf('c-footer').paddingBottom);
    const resting = footerFoot();
    expect(lift()).toBe(0);
    raiseKeyboard(544);
    expect(lift()).toBe(300);
    expect(resting - footerFoot()).toBe(34);
  });

  it.each([
    ['sheet', 390, 42],
    ['panel', 844, 36],
  ])('gives up the list down to a row, then the tray, never the search or the foot: %s', (_shape, width, row) => {
    setWindow({ width, height: 260 });
    open(<Multi start={['water', 'pasta', 'gift']} />);
    const shrink = (node: Element | null): number => Number(getComputedStyle(node as Element).flexShrink);
    const [body, list, tray] = [at('body'), at('list'), at('pinned')];
    const head = [...at('panel').children].find((part) => part.contains(at('search')));
    expect(shrink(head ?? null)).toBe(0);
    expect(shrink(at('footer'))).toBe(0);
    // The two between them stand in one box that takes the whole loss, and cuts what is over.
    expect([body.contains(list), body.contains(tray), body.contains(at('footer'))]).toEqual([true, true, false]);
    expect(shrink(body)).toBe(1);
    expect(styleOf('c-body')).toMatchObject({ minHeight: 0, overflow: 'hidden' });
    expect(shrink(list)).toBeGreaterThanOrEqual(1000 * shrink(tray));
    expect(list).toHaveStyle({ minHeight: `${row}px` });
    expect(shrink(tray)).toBe(1);
    // The chips scroll in what is left of the tray, and nothing holds it open.
    expect(shrink(tray.lastElementChild)).toBe(1);
    const { minHeight, paddingVertical, paddingTop, paddingBottom } = styleOf('c-pinned');
    expect([minHeight, paddingVertical, paddingTop, paddingBottom]).toEqual([0, undefined, undefined, undefined]);
  });

  it.each([
    ['sheet', 390, 42],
    ['panel', 844, 36],
  ])('draws no tray where a row leaves less than its label and one line of a chip: %s', (_shape, width, row) => {
    setWindow({ width, height: 260 });
    open(<Multi start={['water', 'gift']} />);
    const trayFloor = 60;
    layout(last('c-body'), row + trayFloor);
    expect(at('pinned')).toHaveTextContent('Águas');
    layout(last('c-body'), row + trayFloor - 1);
    none('pinned');
    expect(rows()).toContain('gift');
    // What stands in for it is as tall as the room the tray waits for, and the first to give way.
    const gap = at('body').lastElementChild as Element;
    expect(getComputedStyle(gap).height).toBe(`${row + trayFloor}px`);
    expect(Number(getComputedStyle(gap).flexShrink)).toBeGreaterThanOrEqual(1000 * Number(getComputedStyle(at('list')).flexShrink));
    layout(last('c-body'), row + trayFloor);
    expect(at('pinned')).toHaveTextContent('Águas');
    expect(at('body').lastElementChild).toBe(at('list'));
  });

  it('waits for no tray in a short room with nothing picked', () => {
    setWindow({ width: 844, height: 260 });
    open(<Multi />);
    layout(last('c-body'), 40);
    expect([...at('body').children]).toEqual([at('list')]);
  });

  it('asks more room for the tray of a reader with large text', () => {
    setWindow({ width: 844, height: 260 });
    const scaled = vi.spyOn(Dimensions, 'get').mockReturnValue({ width: 844, height: 260, scale: 1, fontScale: 2 });
    try {
      open(<Multi start={['water']} />);
      // 14px more of label, and a 28.8px line of a chip where 16px stood.
      layout(last('c-body'), 36 + 60 + 26);
      none('pinned');
      layout(last('c-body'), 36 + 60 + 27);
      expect(at('pinned')).toHaveTextContent('Águas');
    } finally {
      scaled.mockRestore();
    }
  });

  it('moves the panel up by what the soft keyboard covers of it', () => {
    setWindow(BROWSER);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(200, 100, 120, 40));
    open(<Multi />);
    layout(layer(), 768, 1280);
    layout(last('c-panel'), 300, 340);
    expect(styleOf('c-panel').top).toBeCloseTo(0);
    raiseKeyboard(400);
    // 146 + 300 ends at 446, and the keyboard with its 8px leaves 392.
    expect(styleOf('c-panel')).toMatchObject({ top: -54, maxHeight: 384 });
  });
});

describe('CategorySelect on React Native: picking several', () => {
  it('publishes the draft on Apply alone', () => {
    const onChange = vi.fn();
    open(<Multi onChange={onChange} />);
    expect(at('list')).toHaveAttribute('aria-multiselectable', 'true');
    expect(at('apply')).toHaveTextContent(copy.footer.close);
    press('option-water');
    press('category-gift');
    expect(at('footer')).toHaveTextContent('2 selecionadas');
    expect(onChange).not.toHaveBeenCalled();
    press('apply');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(['water', 'gift']);
    none('panel');
    expect(at('count')).toHaveTextContent(/^2$/);
  });

  it('marks a whole category from its row when a parent can be picked, and shows a part of it as mixed', () => {
    open(<Multi allowParentSelection />);
    press('category-drinks');
    expect(at('category-drinks')).toHaveAttribute('aria-selected', 'true');
    expect(at('option-water')).toHaveAttribute('aria-selected', 'true');
    expect(at('category-drinks')).toHaveTextContent('Bebidas2');
    press('option-water');
    expect(at('category-drinks')).toHaveAttribute('aria-selected', 'false');
    expect(at('category-drinks')).toHaveTextContent('Bebidas1');
  });

  it('speaks a device’s own controls, a part of a category as mixed', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    open(<Multi allowParentSelection start={['water']} />);
    expect(last('c-category-drinks')).toMatchObject({ role: 'checkbox', 'aria-checked': 'mixed', 'aria-expanded': true });
    expect(last('c-option-water')).toMatchObject({ role: 'checkbox', 'aria-checked': true, 'aria-expanded': undefined });
    expect(last('c-option-juice')).toMatchObject({ role: 'checkbox', 'aria-checked': false });
  });

  it('folds a category that is only a frame, from its row and from its chevron', () => {
    open(<Multi />);
    expect(at('category-drinks')).toHaveAttribute('role', 'button');
    expect(rows()).toEqual(['drinks', 'water', 'juice', 'food', 'pasta', 'gift']);
    press('category-drinks');
    expect(at('category-drinks')).toHaveAttribute('aria-expanded', 'false');
    expect(rows()).toEqual(['drinks', 'food', 'pasta', 'gift']);
    fireEvent.click(screen.getByRole('button', { name: 'Expandir Bebidas' }));
    expect(rows()).toContain('water');
    none('expand-gift');
  });

  it('gives the 22px chevron a 44px press beside the row, ending where the row’s control starts', () => {
    open(<Multi allowParentSelection />);
    expect(at('category-drinks')).not.toContainElement(at('expand-drinks'));
    const { width, left, top, bottom } = styleOf('c-expand-drinks');
    expect(width).toBe(44);
    const reach = last('c-expand-drinks').hitSlop as { top: number; bottom: number };
    // The 42px row of the sheet, from edge to edge, and the rest by hit slop.
    expect(42 - Number(top) - Number(bottom) + reach.top + reach.bottom).toBeGreaterThanOrEqual(44);
    const row = styleOf('c-category-drinks');
    expect(Number(left) + 44).toBe(6 + Number(row.paddingLeft) + 22 + Number(row.gap));
    press('expand-drinks');
    expect(at('category-drinks')).toHaveAttribute('aria-selected', 'false');
  });

  it('takes one mark for one Space, and none for a held key', () => {
    open(<Multi />);
    fireEvent.keyDown(at('option-water'), { key: ' ' });
    fireEvent.keyDown(at('option-water'), { key: ' ', repeat: true });
    expect(at('option-water')).toHaveAttribute('aria-selected', 'true');
  });

  it('marks all, unmarks all, folds all and unfolds all', () => {
    open(<Multi />);
    press('select-all');
    expect(at('footer')).toHaveTextContent('4 selecionadas');
    expect(at('select-all')).toHaveTextContent(copy.deselectAll);
    press('select-all');
    expect(at('footer')).toHaveTextContent('0 selecionadas');
    expect(at('expand-all')).toHaveTextContent(copy.collapseAll);
    press('expand-all');
    expect(rows()).toEqual(['drinks', 'food', 'gift']);
    press('expand-all');
    expect(rows()).toHaveLength(6);
  });

  it('keeps what is picked in a tray over the list, each with a × of its own', () => {
    open(<Multi start={['water', 'juice', 'pasta']} />);
    expect(at('pinned')).toHaveTextContent('Selecionadas · 2');
    fireEvent.click(screen.getByRole('button', { name: 'Remover Bebidas' }));
    expect(at('footer')).toHaveTextContent('1 selecionada');
    expect(styleOf('c-unpin-food')).toMatchObject({ width: 44 });
    press('clear');
    none('pinned');
    expect(at('clear')).toHaveAttribute('aria-disabled', 'true');
  });

  it('lets the chips share a line, and scrolls them past the height they may take', () => {
    open(<Multi start={['water', 'pasta', 'gift']} />);
    const scroller = at('pinned').lastElementChild as Element;
    expect(scroller).toHaveStyle({ maxHeight: '74px', overflowY: 'auto' });
    const chips = scroller.firstElementChild as Element;
    expect(chips.children).toHaveLength(3);
    expect(chips).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap', gap: '5px' });
  });

  it('writes a long name whole in its chip, with a × still 44px wide', () => {
    const name = 'Molhos especiais da casa para massas longas e curtas';
    open(<Multi options={[{ id: 'sauce', name }]} start={['sauce']} />);
    const words = within(at('pinned')).getByText(name);
    expect(getComputedStyle(words).whiteSpace).not.toBe('nowrap');
    expect(words).toHaveStyle({ flexShrink: '1', minWidth: '0px' });
    expect(styleOf('c-unpin-sauce')).toMatchObject({ width: 44 });
  });

  it('takes a finger on 44px for each quick action, all of it under the search', () => {
    open(<Multi />);
    ['select-all', 'expand-all'].forEach((action) => {
      expect(Number(styleOf(`c-${action}`).minHeight)).toBeGreaterThanOrEqual(44);
      // Sideways alone, and short of the other action over the 10px gaps.
      expect(last(`c-${action}`).hitSlop).toEqual({ left: 4, right: 4 });
    });
  });

  it.each([
    ['sheet', 390, 38],
    ['panel', 1280, 32],
  ])('takes a finger on 44px for the foot’s buttons: %s', (_shape, width, height) => {
    setWindow({ width, height: 844 });
    open(<Multi />);
    ['clear', 'apply'].forEach((button) => {
      expect(styleOf(`c-${button}`)).toMatchObject({ minHeight: height });
      const { top, bottom } = last(`c-${button}`).hitSlop as { top: number; bottom: number };
      expect(height + top + bottom).toBeGreaterThanOrEqual(44);
    });
  });

  it('shows the item counts only when asked', () => {
    open(<Multi />);
    expect(at('option-water')).toHaveTextContent(/^Águas$/);
    cleanup();
    open(<Multi showCounts />);
    expect(at('option-water')).toHaveTextContent(/^Águas4$/);
  });
});

describe('CategorySelect on React Native: picking one', () => {
  it('commits the row that is pressed, and closes', () => {
    const onChange = vi.fn();
    open(<Single onChange={onChange} />);
    none('select-all');
    none('pinned');
    press('option-juice');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('juice');
    none('panel');
    expect(at('trigger')).toHaveAccessibleName('Bebidas › Sucos');
  });

  it('draws a parent nobody can pick as a heading, always open', () => {
    open(<Single />);
    expect(rows()).toEqual(['water', 'juice', 'pasta', 'gift']);
    expect(at('list')).toHaveTextContent('BebidasÁguasSucosPratosMassasVale-presente');
  });

  it('takes a parent when it can be picked, and folds it from the chevron', () => {
    const onChange = vi.fn();
    open(<Single allowParentSelection onChange={onChange} />);
    press('expand-drinks');
    expect(rows()).toEqual(['drinks', 'food', 'pasta', 'gift']);
    press('category-drinks');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('drinks');
  });

  it('folds a tree of three levels, whose items open one press later and stand further in', () => {
    open(<Single options={deep} />);
    expect(rows()).toEqual(['drinks', 'water', 'juice', 'food', 'pasta', 'gift']);
    press('option-juice');
    expect(rows()).toContain('orange');
    expect(Number(styleOf('c-option-orange').paddingLeft)).toBeGreaterThan(Number(styleOf('c-option-juice').paddingLeft));
    press('option-orange');
    expect(at('trigger')).toHaveAccessibleName(/Suco de laranja$/);
  });

  it('is a group of radios on a device', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    open(<Single start="juice" />);
    expect(last('c-option-juice')).toMatchObject({ role: 'radio', 'aria-checked': true });
    expect(last('c-option-water')).toMatchObject({ role: 'radio', 'aria-checked': false });
  });

  it('leaves the value alone on Cancel', () => {
    const onChange = vi.fn();
    open(<Single start="juice" onChange={onChange} />);
    press('cancel');
    none('panel');
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('CategorySelect on React Native: the search', () => {
  it('finds with no accent, marks the hit, and gives the folds back when it is emptied', () => {
    open(<Multi />);
    press('expand-drinks');
    search('aguas');
    expect(rows()).toEqual(['drinks', 'water']);
    expect(within(at('option-water')).getByText('Águas')).toHaveStyle({ backgroundColor: MARK });
    focusOn('search-clear');
    press('search-clear');
    expect(at('search')).toHaveValue('');
    // eslint-disable-next-line test-flakiness/no-focus-check -- the subject is where the focus of a button that is gone goes
    expect(at('search')).toHaveFocus();
    none('search-clear');
    expect(rows()).toEqual(['drinks', 'food', 'pasta', 'gift']);
  });

  it.each([
    ['light, rows', light, <Multi key="m" />],
    ['light, headings', light, <Single key="s" />],
    ['dark, rows', dark, <Multi key="m" />],
    ['dark, headings', dark, <Single key="s" />],
  ])('writes the marked letters in an ink that reads on the mark: %s', (_case, theme, field) => {
    render(
      <UiProvider theme={theme}>
        {field}
      </UiProvider>,
    );
    press('trigger');
    search('a');
    const marks = marked();
    expect(marks.map((mark) => mark.parentElement?.textContent)).toEqual(['Bebidas', 'Águas', 'Pratos', 'Massas', 'Vale-presente']);
    const ratios = marks.map((mark) => getContrastRatio(onMark(mark), MARK));
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(READS);
  });

  it.each([
    ['rows', <Multi key="m" />],
    ['headings', <Single key="s" />],
  ])('leaves the marked letters the ink of their row where that one reads on the mark: %s', (_case, field) => {
    open(field);
    search('a');
    const inks = marked().map((mark) => [mark, mark.parentElement ?? mark].map(onMark));
    expect(new Set(inks.map(([ink]) => ink)).size).toBe(2);
    for (const [ink, row] of inks) expect(ink).toBe(row);
  });

  it('offers to create what it did not find, with the words as typed, or to start over', () => {
    const onCreateCategory = vi.fn();
    open(<Multi onCreateCategory={onCreateCategory} />);
    search(' Vinhos ');
    expect(at('no-results')).toHaveTextContent(copy.noResults.hint);
    fireEvent.click(screen.getByRole('button', { name: 'Criar “Vinhos”' }));
    expect(onCreateCategory).toHaveBeenCalledExactlyOnceWith('Vinhos');
    fireEvent.click(within(at('no-results')).getByRole('button', { name: copy.noResults.clearSearch }));
    expect(rows()).toHaveLength(6);
  });

  it.each([
    ['multi', <Multi key="m" />, copy.search.placeholderMulti],
    ['single', <Single key="s" />, copy.search.placeholderSingle],
  ])('is named by its own words: %s', (_mode, field, words) => {
    open(field);
    // The placeholder names it in a browser; a device reads the label alone.
    expect(at('search')).toHaveAttribute('aria-label', words);
  });

  it.each([
    ['its rows', 'FlatList', 'c-list', undefined],
    ['its messages', 'ScrollView', 'c-list', 'vinhos'],
    // The one scroller with no name of its own.
    ['its chips', 'ScrollView', undefined, undefined],
  ])('takes the first tap on %s while the keyboard is up', (_what, kind, testID, query) => {
    open(<Multi start={['water']} />);
    if (query) search(query);
    const scroller = recorded.filter((props) => props.kind === kind && props.testID === testID).at(-1);
    expect(scroller).toMatchObject({ keyboardShouldPersistTaps: 'handled' });
  });

  it('keeps the caret in the field on Enter in a browser, and puts a device’s keyboard away', () => {
    vi.useFakeTimers();
    try {
      open(<Multi />);
      focusOn('search');
      fireEvent.keyDown(at('search'), { key: 'Enter' });
      // react-native-web lets go of the field a task later.
      act(() => vi.runAllTimers());
      // eslint-disable-next-line test-flakiness/no-focus-check -- the subject is the focus Enter leaves in the field
      expect(at('search')).toHaveFocus();
    } finally {
      vi.useRealTimers();
    }
    cleanup();
    const platform = vi.spyOn(Platform, 'OS', 'get');
    (['ios', 'android'] as const).forEach((os) => {
      platform.mockReturnValue(os);
      open(<Multi />);
      expect(last('c-search'), os).toMatchObject({ blurOnSubmit: true });
      cleanup();
    });
  });

  it.each([
    ['the create button', /^Criar/],
    ['the way back', copy.noResults.clearSearch],
  ])('breaks a long label into lines inside the message: %s', (_what, name) => {
    open(<Multi onCreateCategory={vi.fn()} />);
    search('Molho de tomate assado com manjericão da horta do sítio');
    const button = within(at('no-results')).getByRole('button', { name });
    expect(button).toHaveStyle({ maxWidth: '100%' });
    expect(button.parentElement).toHaveStyle({ alignSelf: 'stretch' });
    const label = within(button).getByText(name);
    expect(getComputedStyle(label).whiteSpace).not.toBe('nowrap');
    expect(label).toHaveStyle({ flexShrink: '1', minWidth: '0px' });
    expect(screen.getByText(/^Nada encontrado/)).toHaveStyle({ maxWidth: '100%' });
  });

  it('offers no creation to a caller that has none', () => {
    open(<Multi />);
    search('vinhos');
    none('create');
  });
});

describe('CategorySelect on React Native: with no rows yet, and with very many', () => {
  it('stands skeletons in while it loads, with no tray', () => {
    open(<Multi loading start={['water']} />);
    expect(rows()).toEqual([]);
    none('pinned');
    none('empty-catalogue');
    expect(at('list').querySelectorAll('[aria-hidden="true"]')).toHaveLength(6);
  });

  it('invites to create the first category of an empty catalogue', () => {
    const onCreateCategory = vi.fn();
    open(<Multi options={[]} onCreateCategory={onCreateCategory} />);
    expect(at('empty-catalogue')).toHaveTextContent(copy.emptyTitle);
    fireEvent.click(screen.getByRole('button', { name: copy.createCategory }));
    expect(onCreateCategory).toHaveBeenCalledExactlyOnceWith();
    expect(at('select-all')).toHaveAttribute('aria-disabled', 'true');
    // A long label wraps in the message's width.
    const create = screen.getByRole('button', { name: copy.createCategory });
    expect(create).toHaveStyle({ maxWidth: '100%' });
    expect(getComputedStyle(within(create).getByText(copy.createCategory)).whiteSpace).not.toBe('nowrap');
  });

  it('draws the first rows of a long catalogue, not all of them', () => {
    const many = Array.from({ length: 600 }, (_unused, index) => ({ id: `n${index}`, name: `Categoria ${index}` }));
    open(<Multi options={many} />);
    expect(rows()).toHaveLength(12);
    press('select-all');
    expect(at('footer')).toHaveTextContent('600 selecionadas');
  });
});

describe('CategorySelect on React Native: where it stands', () => {
  it('closes alone inside a dialog, from a press outside it and from Back', () => {
    const onClose = vi.fn();
    show(
      <Dialog open onClose={onClose} title="Produto">
        <Multi />
      </Dialog>,
    );
    press('trigger');
    pressWithMouse(at('backdrop'));
    none('panel');
    press('trigger');
    pressBack();
    none('panel');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('Produto')).toBeInTheDocument();
  });

  it('applies its draft inside a form, whose other fields keep theirs', () => {
    open(
      <Form>
        <Multi />
        <Single dataTestId="other" start="gift" />
      </Form>,
    );
    press('option-water');
    press('apply');
    none('panel');
    expect(at('count')).toHaveTextContent(/^1$/);
    expect(screen.getByTestId('other-trigger')).toHaveAccessibleName('Vale-presente');
  });

  it('is read whole by a tooltip while it is off, and keeps its own press while it is on', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const tip = (disabled: boolean): React.JSX.Element =>
      themed(
        <Tooltip title="Dica" dataTestId="tip">
          <CategorySelect dataTestId="c" copy={copy} options={options} label="Categoria" value={['water']} onChange={told} disabled={disabled} error="Escolha outra" />
        </Tooltip>,
      );
    const { rerender } = render(tip(true));
    expect(last('tip-trigger')).toMatchObject({
      accessibilityValue: { text: 'Categoria, 1 selecionada' },
      accessibilityHint: 'Dica',
    });
    rerender(tip(false));
    press('trigger');
    expect(at('panel')).toBeInTheDocument();
  });

  it('draws every word inside a Text, open and closed', () => {
    show(<Multi label="Categoria" error="Escolha uma" start={['water']} showCounts allowParentSelection />);
    press('trigger');
    expect(textOutsideText(document.body)).toEqual([]);
  });
});
