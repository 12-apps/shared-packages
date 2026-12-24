import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import {
  AccessibilityInfo,
  Animated,
  Keyboard,
  Platform,
  TextInput,
  UIManager,
  View,
  type EmitterSubscription,
  type KeyboardEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type PressableProps,
  type ScrollView,
  type ScrollViewProps,
} from 'react-native';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ScrollArea, type ScrollAreaProps } from './index.native';
import { PullRefresh } from '../../utility/PullRefresh/index.native';
import { LABELS, pullTracker, THRESHOLD } from '../../utility/PullRefresh/PullRefresh.fixtures';
import { touch } from '../../../platform/__tests__/touch.fixture';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha, blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/** What each `ScrollView` and `Pressable` was last given: react-native-web drops what only a device reads. */
const { scrollers, pressables } = vi.hoisted(() => ({
  scrollers: new Map<string, Record<string, unknown>>(),
  pressables: new Map<string, Record<string, unknown>>(),
}));

vi.mock('react-native', async (importOriginal) => {
  const native = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Spied = forwardRef<ScrollView, ScrollViewProps>(function ScrollView(props, ref) {
    if (props.testID) scrollers.set(props.testID, props as Record<string, unknown>);
    return createElement(native.ScrollView, { ...props, ref });
  });
  const SpiedPressable = forwardRef<View, PressableProps>(function Pressable(props, ref) {
    if (props.testID) pressables.set(props.testID, props as Record<string, unknown>);
    return createElement(native.Pressable, { ...props, ref });
  });
  return { ...native, ScrollView: Spied, Pressable: SpiedPressable };
});

const LABEL = 'Itens do pedido';
const TOP = 'Voltar ao início';

const area = () => screen.getByTestId('scroll-area');
const viewport = () => screen.getByRole('region', { name: LABEL });
const sideways = () => screen.getByTestId('scroll-area-sideways');
const ring = () => screen.queryByTestId('scroll-area-focus');
const contentOf = (node: HTMLElement): HTMLElement => node.firstElementChild as HTMLElement;
const topButton = () => screen.queryByRole('button', { name: TOP });

/** jsdom matches no `:focus-visible`, so the focus says it came from the keyboard. */
function focusByKeyboard(node: HTMLElement): void {
  const spy = vi.spyOn(HTMLElement.prototype, 'matches').mockReturnValue(true);
  fireEvent.focusIn(node);
  spy.mockRestore();
}

type Laid = HTMLElement & { __reactLayoutHandler?: (event: object) => void };

/** What a device tells a view once it has a size. */
function layOut(node: HTMLElement, width: number, height: number): void {
  act(() => (node as Laid).__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, width, height } } }));
}

function scroll(node: HTMLElement, to: { top?: number; left?: number }): void {
  if (to.top !== undefined) node.scrollTop = to.top;
  if (to.left !== undefined) node.scrollLeft = to.left;
  fireEvent.scroll(node);
}

function Area(props: Partial<ScrollAreaProps>): React.JSX.Element {
  return <ScrollArea {...({ regionLabel: LABEL, children: <View testID="lista" />, ...props } as ScrollAreaProps)} />;
}

const withButton = { scrollToTopButton: true, scrollToTopLabel: TOP } as const;

/** `Platform.OS` for one render: the package's tests run on react-native-web. */
function onPlatform(os: 'ios' | 'android', run: () => void): void {
  const before = Platform.OS;
  Platform.OS = os;
  try {
    run();
  } finally {
    Platform.OS = before;
  }
}

/** `Platform.OS` until the test ends: a two-way area is two scrollers on a device and one in a browser. */
const setPlatform = (os: typeof Platform.OS): void => {
  Platform.OS = os;
};
const { OS } = Platform;

let scrollTo: ReturnType<typeof vi.fn>;

beforeEach(() => {
  scrollers.clear();
  pressables.clear();
  scrollTo = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'scroll', { configurable: true, value: scrollTo });
});

/**
 * react-native-web's `ScrollView` tells the end of a scroll from a timer
 * (`ScrollViewBase`, 100 ms) that an unmount does not cancel. Let the last test's
 * one run while jsdom still has a window, or it fires after the file's
 * environment is torn down and fails a run whose tests all passed ("window is not
 * defined").
 */
afterAll(async () => {
  vi.useRealTimers();
  await new Promise<void>((resolve) => setTimeout(resolve, 150));
});

afterEach(() => {
  setPlatform(OS);
  Reflect.deleteProperty(HTMLElement.prototype, 'scroll');
  vi.restoreAllMocks();
});

describe('ScrollArea (native) region', () => {
  it('is a named region a keyboard can reach', () => {
    render(<Area />);
    expect(viewport()).toHaveAttribute('aria-busy', 'false');
    expect(viewport()).toHaveAttribute('tabindex', '0');
    expect(viewport()).toContainElement(screen.getByTestId('lista'));
    expect(area()).toContainElement(viewport());
  });

  it.each(['ios', 'android'] as const)('says its name and state in the words %s reads', (os) => {
    onPlatform(os, () => {
      render(<Area loading />);
    });
    expect(scrollers.get('scroll-area-viewport')).toMatchObject({
      role: 'region',
      accessibilityLabel: LABEL,
      accessibilityState: { busy: true },
    });
  });

  it('takes the test id under each of its names', () => {
    render(
      <>
        <Area testId="a" />
        <Area testID="b" />
        <Area data-testid="c" />
      </>,
    );
    for (const id of ['a', 'b', 'c']) expect(screen.getByTestId(id)).toContainElement(screen.getByTestId(`${id}-viewport`));
  });

  it('draws a ring for its own focus and none for a field inside it', () => {
    render(<Area><TextInput testID="campo" /></Area>);
    focusByKeyboard(screen.getByTestId('campo'));
    expect(ring()).toBeNull();
    focusByKeyboard(viewport());
    expect(ring()).not.toBeNull();
    fireEvent.focusOut(viewport());
    expect(ring()).toBeNull();
  });

  // Every view is a layer of its own (`z-index: 0`), so a later one is seen over an earlier one.
  it.each(
    (['light', 'dark'] as const).flatMap((mode) => (['vertical', 'horizontal', 'both'] as const).map((orientation) => ({ mode, orientation }))),
  )('draws the ring over what scrolls and under its own marks, $mode, $orientation', ({ mode, orientation }) => {
    const theme = createUiTheme({ mode });
    const page = (loading: boolean) => (
      <UiProvider theme={theme}><Area orientation={orientation} {...withButton} loading={loading} /></UiProvider>
    );
    const { rerender } = render(page(false));
    scroll(viewport(), { top: 200 });
    focusByKeyboard(viewport());
    const drawn = ring() as HTMLElement;
    const { main } = theme.palette.primary;
    expect(drawn).toHaveStyle({ position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px', pointerEvents: 'none', borderTopWidth: '2px', borderTopColor: main, borderLeftWidth: '2px', borderLeftColor: main });
    expect(drawn).toHaveAttribute('aria-hidden', 'true');
    // The browser's own outline would be a second ring around this one.
    expect(viewport()).toHaveStyle({ outlineStyle: 'solid', outlineWidth: '0px' });
    const under = (node: HTMLElement, over: HTMLElement) => node.compareDocumentPosition(over) === Node.DOCUMENT_POSITION_FOLLOWING;
    expect(under(viewport(), drawn)).toBe(true);
    expect(drawn.parentElement).toBe(viewport().parentElement);
    expect(under(drawn, topButton() as HTMLElement)).toBe(true);
    rerender(page(true));
    expect(under(ring() as HTMLElement, screen.getByRole('progressbar', { hidden: true }))).toBe(true);
  });

  it('drops the ring when Android gives it another native view, which has no focus', () => {
    onPlatform('android', () => {
      const { rerender } = render(<Area />);
      focusByKeyboard(viewport());
      rerender(<Area loading />);
      expect(ring()).not.toBeNull();
      rerender(<Area orientation="horizontal" />);
      expect(ring()).toBeNull();
    });
  });
});

const FULL: Partial<ScrollAreaProps> = {};
const EMPTIED: Partial<ScrollAreaProps> = { children: null, emptyContent: 'Nada aqui' };
const SIDEWAYS: Partial<ScrollAreaProps> = { orientation: 'horizontal' };
const TWO_WAY: Partial<ScrollAreaProps> = { orientation: 'both' };

const focus = (node: HTMLElement): void => act(() => HTMLElement.prototype.focus.call(node));

describe('ScrollArea (native) keyboard focus', () => {
  const changes: Array<[string, Partial<ScrollAreaProps>, Partial<ScrollAreaProps>]> = [
    ['items arrive', EMPTIED, FULL],
    ['it is emptied', FULL, EMPTIED],
    ['vertical turns horizontal', FULL, SIDEWAYS],
    ['horizontal turns vertical', SIDEWAYS, FULL],
    ['vertical turns two-way', FULL, TWO_WAY],
    ['two-way turns vertical', TWO_WAY, FULL],
    ['horizontal turns two-way', SIDEWAYS, TWO_WAY],
    ['two-way turns horizontal', TWO_WAY, SIDEWAYS],
  ];

  it.each(changes)('stays on the area when %s', async (_name, before, after) => {
    const { rerender } = render(<Area {...before} />);
    focus(viewport());
    rerender(<Area {...after} />);
    await waitFor(() => expect(viewport()).toHaveFocus());
  });

  it.each(changes)('is left where it is when %s', async (_name, before, after) => {
    const page = (props: Partial<ScrollAreaProps>) => (<><TextInput testID="fora" /><Area {...props} /></>);
    const { rerender } = render(page(before));
    focus(screen.getByTestId('fora'));
    rerender(page(after));
    await waitFor(() => expect(screen.getByTestId('fora')).toHaveFocus());
  });

  it.each(changes.slice(2))('stays in a field, with what was typed, when %s', async (_name, before, after) => {
    const { rerender } = render(<Area {...before}><TextInput testID="campo" /></Area>);
    const field = screen.getByTestId<HTMLInputElement>('campo');
    focus(field);
    fireEvent.change(field, { target: { value: 'Rua das Flores' } });
    rerender(<Area {...after}><TextInput testID="campo" /></Area>);
    expect(screen.getByTestId('campo')).toBe(field);
    expect(field).toHaveValue('Rua das Flores');
    await waitFor(() => expect(field).toHaveFocus());
  });
});

describe('ScrollArea (native) size', () => {
  it('fills its parent and shrinks beside other things unless told a size', () => {
    render(<Area />);
    expect(area()).toHaveStyle({ width: '100%', height: '100%', flexShrink: '1' });
  });

  it('gives the scroller, and the ring on it, all of the area, and no more', () => {
    render(<Area />);
    expect(viewport().parentElement).toHaveStyle({ flexGrow: '1', flexShrink: '1' });
  });

  it('keeps a height in dp, and reads 1 or less as a share, like the web', () => {
    render(<Area width={0.5} height={300} maxWidth="80%" maxHeight={0} />);
    expect(area()).toHaveStyle({ width: '50%', height: '300px', flexShrink: '0', maxWidth: '80%', maxHeight: '0px' });
  });

  it('puts the padding inside the scroller, and the caller style on the box', () => {
    render(<Area contentPadding={2} style={{ marginTop: 5 }} nativeID="itens" />);
    expect(document.getElementById('itens')).toBe(area());
    expect(contentOf(viewport())).toHaveStyle({ paddingTop: '16px', paddingLeft: '16px' });
    expect(area()).toHaveStyle({ marginTop: '5px' });
  });

  it('reports the room its content has', () => {
    const onResize = vi.fn();
    const onLayout = vi.fn();
    render(<Area contentPadding={1} onResize={onResize} onLayout={onLayout} />);
    layOut(viewport(), 200, 120);
    expect(onResize).toHaveBeenCalledWith({ width: 184, height: 104 });
    layOut(area(), 200, 120);
    expect(onLayout).toHaveBeenCalledTimes(1);
  });
});

describe('ScrollArea (native) direction', () => {
  it('scrolls down, inside another scroller too, and lets a tap through with the keyboard up', () => {
    render(<Area alwaysShowScrollbar />);
    expect(scrollers.get('scroll-area-viewport')).toMatchObject({
      nestedScrollEnabled: true,
      persistentScrollbar: true,
      keyboardShouldPersistTaps: 'handled',
      automaticallyAdjustKeyboardInsets: true,
      scrollEnabled: true,
      scrollEventThrottle: 16,
    });
    expect(scrollers.get('scroll-area-viewport')).not.toHaveProperty('horizontal');
  });

  it('leaves the scrollbar to come and go unless told', () => {
    render(<Area />);
    expect(scrollers.get('scroll-area-viewport')).toMatchObject({ persistentScrollbar: false });
  });

  it('scrolls sideways, with content at least as wide as the area and text no wider', () => {
    const onScroll = vi.fn();
    const scrollRef = React.createRef<ScrollView>();
    render(<Area orientation="horizontal" contentPadding={1} onScroll={onScroll} scrollRef={scrollRef}>texto</Area>);
    expect(contentOf(viewport())).toHaveStyle({ paddingLeft: '8px', flexDirection: 'column' });
    expect(screen.getByText('texto')).not.toHaveStyle({ maxWidth: '0px' });
    scroll(viewport(), { left: 40 });
    expect(onScroll).toHaveBeenCalledTimes(1);
    expect(scrollRef.current).not.toBeNull();
    layOut(viewport(), 200, 100);
    expect(scrollers.get('scroll-area-viewport')).toMatchObject({ horizontal: true, nestedScrollEnabled: true });
    expect(contentOf(viewport())).toHaveStyle({ minWidth: '200px' });
    expect(screen.getByText('texto')).toHaveStyle({ maxWidth: '184px' });
  });

  it.each(['ios', 'android'] as const)('pads the content of a two-way area on %s, fills its height and makes way for the keyboard', (os) => {
    setPlatform(os);
    render(<Area orientation="both" contentPadding={1} />);
    expect(scrollers.get('scroll-area-viewport')).toMatchObject({ automaticallyAdjustKeyboardInsets: true });
    // The browser's one scroller is a row, open both ways; a device's outer one stays a column.
    expect(viewport()).toHaveStyle({ flexDirection: 'column', overflowX: 'hidden' });
    expect(contentOf(viewport())).toHaveStyle({ flexGrow: '1' });
    expect(contentOf(sideways())).toHaveStyle({ paddingLeft: '8px', paddingTop: '8px', alignItems: 'flex-start' });
  });

  it('scrolls both ways on a device and tells the caller both positions in each event', () => {
    setPlatform('android');
    const seen: NativeScrollEvent[] = [];
    const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => seen.push(event.nativeEvent);
    render(<Area orientation="both" onScroll={onScroll} {...withButton} />);
    layOut(viewport(), 200, 100);
    layOut(contentOf(viewport()), 200, 900);
    layOut(contentOf(sideways()), 700, 900);
    expect(scrollers.get('scroll-area-sideways')).toMatchObject({ horizontal: true, nestedScrollEnabled: true, scrollEnabled: true });
    scroll(sideways(), { left: 40 });
    expect(topButton()).toBeNull();
    scroll(viewport(), { top: 150 });
    expect(seen.map(({ contentOffset }) => contentOffset)).toEqual([{ x: 40, y: 0 }, { x: 40, y: 150 }]);
    for (const event of seen) {
      expect(event.contentSize).toEqual({ width: 700, height: 900 });
      expect(event.layoutMeasurement).toEqual({ width: 200, height: 100 });
    }
    expect(topButton()).not.toBeNull();
  });
});

/** One element scrolls both ways, so a diagonal swipe, the arrows and a press are the browser's own. */
describe('ScrollArea (native) two-way in a browser', () => {
  it('is one scroller, open both ways', () => {
    render(<Area orientation="both" />);
    expect(screen.queryAllByTestId('scroll-area-sideways')).toHaveLength(0);
    expect(viewport()).toHaveStyle({ overflowX: 'auto', overflowY: 'auto', flexDirection: 'row' });
    expect(scrollers.get('scroll-area-viewport')).not.toHaveProperty('horizontal');
  });

  it.each(['vertical', 'horizontal'] as const)('leaves a %s area open one way', (orientation) => {
    render(<Area orientation={orientation} />);
    expect(viewport()).toHaveStyle({ [orientation === 'vertical' ? 'overflowX' : 'overflowY']: 'hidden' });
  });

  it('is shut both ways when disabled', () => {
    render(<Area orientation="both" disabled />);
    expect(viewport()).toHaveStyle({ overflowX: 'hidden', overflowY: 'hidden' });
  });

  it('gives its content the padding on every side, all of its width and more when the content is wider', () => {
    render(<Area orientation="both" contentPadding={1}>texto</Area>);
    layOut(viewport(), 200, 100);
    expect(contentOf(viewport())).toHaveStyle({ paddingLeft: '8px', paddingRight: '8px', paddingBottom: '8px', minWidth: '100%', flexShrink: '0', alignSelf: 'flex-start' });
    expect(screen.getByText('texto')).toHaveStyle({ maxWidth: '184px' });
  });

  it('tells the caller both positions, and brings the way back for the vertical one', () => {
    const seen: unknown[] = [];
    render(<Area orientation="both" onScroll={({ nativeEvent }) => seen.push({ ...nativeEvent.contentOffset })} {...withButton} />);
    scroll(viewport(), { left: 40, top: 150 });
    expect(seen).toEqual([{ x: 40, y: 150 }]);
    expect(topButton()).not.toBeNull();
  });

  // The browser focuses the nearest element with a `tabindex` when a press is over, whatever a child stops.
  it('has the region as its one tab stop, nearest to a press on content that stops it', () => {
    render(<Area orientation="both"><View testID="linha" {...{ onMouseDown: (event: Event) => event.stopPropagation() }} /></Area>);
    fireEvent.mouseDown(screen.getByTestId('linha'));
    expect(screen.getByTestId('linha').closest('[tabindex]')).toBe(viewport());
    expect(viewport()).toHaveAttribute('tabindex', '0');
  });
});

describe('ScrollArea (native) states', () => {
  it.each(['vertical', 'both'] as const)('stands still and silent when disabled, %s', (orientation) => {
    const onScroll = vi.fn();
    const { rerender } = render(<Area disabled orientation={orientation} onScroll={onScroll} {...withButton} />);
    expect(viewport()).toHaveAttribute('tabindex', '-1');
    expect(viewport()).toHaveStyle({ pointerEvents: 'none' });
    expect(scrollers.get('scroll-area-viewport')).toMatchObject({ scrollEnabled: false });
    act(() => (scrollers.get('scroll-area-viewport') as ScrollViewProps).onScroll?.({
      nativeEvent: { contentOffset: { x: 0, y: 500 } },
    } as NativeSyntheticEvent<NativeScrollEvent>));
    expect(onScroll).not.toHaveBeenCalled();
    expect(topButton()).toBeNull();
    // Moved by its caller meanwhile: the way back is there once it can be touched.
    rerender(<Area orientation={orientation} {...withButton} />);
    expect(topButton()).not.toBeNull();
  });

  it('dims the content under a spinner while loading, and says so once', () => {
    const theme = createUiTheme({ mode: 'light' });
    const { rerender } = render(<Area {...withButton} />, {
      wrapper: ({ children }) => <UiProvider theme={theme}>{children}</UiProvider>,
    });
    scroll(viewport(), { top: 500 });
    expect(topButton()).not.toBeNull();
    rerender(<Area loading {...withButton} />);
    expect(topButton()).toBeNull();
    expect(viewport()).toHaveAttribute('aria-busy', 'true');
    expect(viewport()).toHaveStyle({ pointerEvents: 'none' });
    expect(contentOf(viewport())).toHaveStyle({ opacity: '0.9' });
    const spinner = screen.getByRole('progressbar', { hidden: true });
    expect(spinner.closest('[aria-hidden="true"]')).toHaveStyle({ pointerEvents: 'none' });
    expect(spinner.innerHTML).toContain(theme.palette.primary.main);
  });

  /** How strongly `node` is drawn: every faded element around it fades it once more. */
  const strength = (node: HTMLElement | null): number =>
    node ? Number(getComputedStyle(node).opacity || 1) * strength(node.parentElement) : 1;

  /** The contrast of `node`'s text at `opacity`, on the page it lies on. */
  const contrastAt = (node: HTMLElement, opacity: number, page: string): number => {
    const { color } = getComputedStyle(node);
    return getContrastRatio(blend(page, color, (decomposeColor(color).values[3] ?? 1) * opacity), page);
  };

  // A browser's refresh control wraps the scroller and takes a copy of its style.
  const pulls: Array<[string, (areas: React.JSX.Element) => React.JSX.Element]> = [
    ['alone', (areas) => areas],
    ['inside PullRefresh', (areas) => (
      <PullRefresh refreshing={false} onRefresh={vi.fn()} labels={LABELS} tracker={pullTracker()} thresholdPx={THRESHOLD} canStart={() => true}>
        {areas}
      </PullRefresh>
    )],
  ];

  describe.each(pulls)('%s', (_name, wrap) => {
    it.each(['light', 'dark'] as const)('keeps its own text readable while loading, %s', (mode) => {
      const theme = createUiTheme({ mode });
      const { default: page, paper } = theme.palette.background;
      render(
        <UiProvider theme={theme}>
          {wrap(<Area loading>Texto solto</Area>)}
          {wrap(<Area loading orientation="both">Texto largo</Area>)}
          {wrap(<Area loading emptyContent="Nada aqui">{null}</Area>)}
        </UiProvider>,
      );
      for (const text of ['Texto solto', 'Texto largo', 'Nada aqui']) {
        const node = screen.getByText(text);
        expect(contrastAt(node, strength(node), page)).toBeGreaterThanOrEqual(4.5);
        expect(contrastAt(node, strength(node), paper)).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('dims by as much as the faintest of that text allows', () => {
      const theme = createUiTheme({ mode: 'light' });
      render(<UiProvider theme={theme}>{wrap(<Area loading emptyContent="Nada aqui">{null}</Area>)}</UiProvider>);
      const node = screen.getByText('Nada aqui');
      expect(contrastAt(node, strength(node) - 0.01, theme.palette.background.default)).toBeLessThan(4.5);
    });
  });

  it('centres what stands in for missing content, in the quieter ink', () => {
    const theme = createUiTheme({ mode: 'light' });
    render(<UiProvider theme={theme}><Area orientation="horizontal" contentPadding={1} emptyContent="Nada aqui">{null}</Area></UiProvider>);
    expect(contentOf(viewport())).toHaveStyle({ minHeight: '216px', alignItems: 'center', justifyContent: 'center', flexGrow: '1' });
    expect(screen.getByText('Nada aqui')).toHaveStyle({ color: theme.palette.text.secondary });
    expect(scrollers.get('scroll-area-viewport')).not.toHaveProperty('horizontal');
  });

  it('shows the content, not the stand-in, when there is content', async () => {
    const { rerender } = render(<Area emptyContent="Nada aqui">{null}</Area>);
    expect(screen.getByText('Nada aqui')).toBeInTheDocument();
    rerender(<Area emptyContent="Nada aqui" />);
    await waitFor(() => expect(screen.queryByText('Nada aqui')).toBeNull());
  });
});

describe('ScrollArea (native) back to the top', () => {
  const motion = (reduced: boolean) =>
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
  const settle = async (): Promise<void> => {
    await act(async () => undefined);
  };

  it.each([
    ['the default', undefined, 100, 101],
    ['the caller’s', 30, 30, 31],
  ])('appears past %s threshold and leaves when back', async (_name, scrollToTopThreshold, at, past) => {
    motion(true);
    render(<Area {...withButton} scrollToTopThreshold={scrollToTopThreshold} />);
    await settle();
    scroll(viewport(), { top: at });
    expect(topButton()).toBeNull();
    // Two scrolls in one frame are told as one, at the end of it.
    scroll(viewport(), { top: past });
    await waitFor(() => expect(topButton()).not.toBeNull());
    scroll(viewport(), { top: 0 });
    await waitFor(() => expect(topButton()).toBeNull());
  });

  it('grows in and shrinks away, or is simply there for a person who asked for less motion', async () => {
    // Under test the timing jumps to its end, so what is asked of it is read instead.
    const timing = vi.spyOn(Animated, 'timing');
    const zoom = () => (screen.getByTestId('scroll-area-to-top').parentElement as HTMLElement).style.transform;
    motion(false);
    const { unmount } = render(<Area {...withButton} />);
    await settle();
    scroll(viewport(), { top: 200 });
    expect(timing.mock.lastCall?.[1]).toMatchObject({ toValue: 1, duration: 225 });
    expect(zoom()).toBe('scale(1)');
    scroll(viewport(), { top: 0 });
    await waitFor(() => expect(timing.mock.lastCall?.[1]).toMatchObject({ toValue: 0, duration: 195 }));
    unmount();
    motion(true);
    render(<Area {...withButton} />);
    await settle();
    timing.mockClear();
    scroll(viewport(), { top: 200 });
    expect(timing).not.toHaveBeenCalled();
    expect(zoom()).toBe('scale(1)');
  });

  it('stays while a two-way area is moved sideways, and needs asking for', async () => {
    motion(true);
    const { rerender } = render(<Area orientation="both" {...withButton} />);
    await settle();
    scroll(viewport(), { top: 200 });
    scroll(viewport(), { left: 40 });
    expect(topButton()).not.toBeNull();
    rerender(<Area {...({ orientation: 'both', scrollToTopLabel: TOP } as Partial<ScrollAreaProps>)} />);
    expect(topButton()).toBeNull();
  });

  /** What a case changes; the button's own props come from `withButton`. */
  type Changes = Partial<Omit<ScrollAreaProps, 'scrollToTopButton' | 'scrollToTopLabel'>>;

  const scrolledDown = async (props: Changes) => {
    motion(true);
    const view = render(<Area {...withButton} {...props} />);
    await settle();
    scroll(viewport(), { top: 500 });
    expect(topButton()).not.toBeNull();
    return view;
  };

  // Nothing here waits for a scroll event: the button goes with the change itself.
  it.each<[string, Changes, Changes]>([
    ['a two-way area is emptied', { orientation: 'both' }, { orientation: 'both', children: null, emptyContent: 'Nada aqui' }],
    ['a two-way area turns vertical', { orientation: 'both' }, { orientation: 'vertical' }],
    ['a two-way area turns horizontal', { orientation: 'both' }, { orientation: 'horizontal' }],
    ['a vertical area turns horizontal', {}, { orientation: 'horizontal' }],
    ['a vertical area is emptied', {}, { children: null, emptyContent: 'Nada aqui' }],
    ['a vertical area is emptied with nothing to stand in', {}, { children: null }],
  ])('goes, and the area is back at its start, when %s', async (_name, before, after) => {
    const { rerender } = await scrolledDown(before);
    const kept = viewport();
    expect(scrollTo).not.toHaveBeenCalled();
    for (const [times, props] of [after, before].entries()) {
      rerender(<Area {...withButton} {...props} />);
      expect(topButton()).toBeNull();
      expect(viewport()).toBe(kept);
      expect(scrollTo).toHaveBeenCalledTimes(times + 1);
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'auto' });
      expect(scrollTo.mock.contexts[times]).toBe(kept);
    }
  });

  it.each(['vertical', 'both'] as const)('stays when new content keeps the scroller, %s', async (orientation) => {
    const { rerender } = await scrolledDown({ orientation });
    const old = viewport();
    rerender(<Area {...withButton} orientation={orientation} contentPadding={1} variant="glass"><View testID="outra" /></Area>);
    expect(viewport()).toBe(old);
    expect(topButton()).not.toBeNull();
  });

  it('stays, with the scroller and its place, while the area is busy and after', async () => {
    const { rerender } = await scrolledDown({});
    const old = viewport();
    for (const loading of [true, false]) {
      rerender(<Area {...withButton} loading={loading} />);
      expect(viewport()).toBe(old);
    }
    expect(scrollTo).not.toHaveBeenCalled();
    expect(topButton()).not.toBeNull();
  });

  it('forgets where the replaced scrollers of a two-way area were', async () => {
    setPlatform('android');
    const seen: Array<{ x: number; y: number }> = [];
    const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => seen.push(event.nativeEvent.contentOffset);
    const { rerender } = await scrolledDown({ orientation: 'both', onScroll });
    rerender(<Area {...withButton} orientation="both" onScroll={onScroll} emptyContent="Nada aqui">{null}</Area>);
    rerender(<Area {...withButton} orientation="both" onScroll={onScroll} />);
    scroll(sideways(), { left: 40 });
    expect(seen).toEqual([{ x: 0, y: 500 }, { x: 40, y: 0 }]);
  });

  it.each(['default', 'glass'] as const)('is a raised round button that answers a finger and a keyboard, %s', async (variant) => {
    const theme = createUiTheme({ mode: 'light' });
    const { main, dark } = theme.palette.primary;
    const [rest, held] = variant === 'glass' ? [alpha(main, 0.2), alpha(main, 0.3)] : [main, dark];
    render(<UiProvider theme={theme}><Area {...withButton} variant={variant} /></UiProvider>);
    scroll(viewport(), { top: 200 });
    const button = topButton() as HTMLElement;
    expect(button).toHaveStyle({ width: '40px', height: '40px', borderTopLeftRadius: '20px', backgroundColor: rest });
    expect(button.style.boxShadow).not.toBe('');
    // 40 dp drawn and 2 more on each side: a 44 dp touch area.
    expect(pressables.get('scroll-area-to-top')).toMatchObject({ hitSlop: 2 });
    touch(button, 'touchstart', [10, 10], 1000);
    await waitFor(() => expect(button).toHaveStyle({ backgroundColor: held }));
    touch(button, 'touchend', [10, 10], 1100);
    await waitFor(() => expect(button).toHaveStyle({ backgroundColor: rest }));
    vi.spyOn(HTMLElement.prototype, 'matches').mockReturnValue(true);
    fireEvent.focusIn(button);
    expect(button).toHaveStyle({ outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '2px', outlineColor: main });
  });

  it.each([
    ['before', true],
    ['just after', false],
  ])('stays for the way out when the way in ended %s it began', async (_name, before) => {
    // Under test the timing jumps to its end, so each motion's end is held here until it is told.
    const ends = new Map<unknown, (result: { finished: boolean }) => void>();
    const { timing } = Animated;
    vi.spyOn(Animated, 'timing').mockImplementation((value, config) => ({
      ...timing(value, config),
      start: (done) => void ends.set(config.toValue, done as (result: { finished: boolean }) => void),
    }));
    const end = (toValue: 0 | 1) => act(() => ends.get(toValue)?.({ finished: true }));
    motion(false);
    render(<Area {...withButton} />);
    await settle();
    ends.clear();
    scroll(viewport(), { top: 200 });
    if (before) end(1);
    scroll(viewport(), { top: 0 });
    // The scroll back may be told only at the end of its frame: until the way out is asked for, the button proves nothing.
    await waitFor(() => expect(ends.has(0)).toBe(true));
    if (!before) end(1);
    expect(topButton()).not.toBeNull();
    end(0);
    expect(topButton()).toBeNull();
  });

  it.each([
    ['smoothly', {}, false, 'smooth'],
    ['at once when told to', { smoothScroll: false }, false, 'auto'],
    ['at once for a person who asked for less motion', {}, true, 'auto'],
  ])('goes back %s', async (_name, props, reduced, behavior) => {
    motion(reduced);
    render(<Area {...withButton} {...props} />);
    await settle();
    scroll(viewport(), { top: 200 });
    fireEvent.click(topButton() as HTMLElement);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior });
    expect(scrollTo.mock.contexts[0]).toBe(viewport());
  });

  it('keeps the sideways place of a two-way area', async () => {
    await scrolledDown({ orientation: 'both' });
    scroll(viewport(), { left: 300 });
    fireEvent.click(topButton() as HTMLElement);
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, left: 300, behavior: 'auto' });
    expect(scrollTo.mock.contexts[0]).toBe(viewport());
  });

  it.each(['ios', 'android'] as const)('sends only the vertical scroller of a two-way area back on %s', async (os) => {
    setPlatform(os);
    await scrolledDown({ orientation: 'both' });
    scroll(sideways(), { left: 300 });
    fireEvent.click(topButton() as HTMLElement);
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, left: 0, behavior: 'auto' });
    expect(scrollTo.mock.contexts[0]).toBe(viewport());
  });

  describe('used from a keyboard', () => {
    /** The browser's verdict on a focus: jsdom matches no `:focus-visible`. */
    const goBack = async (how: 'key' | 'mouse', props: Changes = {}): Promise<ReturnType<typeof vi.spyOn>> => {
      motion(true);
      render(<Area {...withButton} {...props} />);
      await settle();
      scroll(viewport(), { top: 200 });
      vi.spyOn(HTMLElement.prototype, 'matches').mockImplementation((selector) => how === 'key' && selector === ':focus-visible');
      // Through the prototype, as in Tabs' tests: the flakiness lint crashes on `act(() => x.focus())`.
      act(() => HTMLElement.prototype.focus.call(topButton()));
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      fireEvent.click(topButton() as HTMLElement);
      return focus;
    };

    it.each(['vertical', 'both'] as const)('leaves the focus on the region, ring and all, once the button is gone, %s', async (orientation) => {
      const focus = await goBack('key', { orientation });
      await waitFor(() => expect(viewport()).toHaveFocus());
      expect(ring()).not.toBeNull();
      // Without this the browser would move the page to the area, in the middle of the way back.
      expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
      scroll(viewport(), { top: 0 });
      await waitFor(() => expect(topButton()).toBeNull());
      await waitFor(() => expect(viewport()).toHaveFocus());
    });

    it('takes no focus for a mouse', async () => {
      const focus = await goBack('mouse');
      expect(scrollTo).toHaveBeenCalled();
      expect(focus).not.toHaveBeenCalled();
    });

    it.each(['ios', 'android'] as const)('asks %s for no focus, whose scroller takes no such command', (os) => {
      onPlatform(os, () => {
        render(<Area {...withButton} />);
        scroll(viewport(), { top: 200 });
        focusByKeyboard(topButton() as HTMLElement);
        const focus = vi.spyOn(HTMLElement.prototype, 'focus');
        fireEvent.click(topButton() as HTMLElement);
        expect(scrollTo).toHaveBeenCalled();
        expect(focus).not.toHaveBeenCalled();
      });
    });
  });

  it.each(['web', 'ios', 'android'] as const)('hands the caller the scroller that carries the region, %s', (os) => {
    Platform.OS = os;
    const scrollRef = React.createRef<ScrollView>();
    render(<Area orientation="both" scrollRef={scrollRef} />);
    act(() => scrollRef.current?.scrollTo({ y: 70, animated: false }));
    expect(scrollTo.mock.contexts[0]).toBe(viewport());
  });

  it.each([
    ['light', 'default'],
    ['dark', 'default'],
    ['light', 'glass'],
    ['dark', 'glass'],
  ] as const)('has an arrow that can be seen in %s, %s', (mode, variant) => {
    const theme = createUiTheme({ mode });
    render(<UiProvider theme={theme}><Area {...withButton} variant={variant} /></UiProvider>);
    scroll(viewport(), { top: 200 });
    const { background, primary } = theme.palette;
    const fill = variant === 'glass' ? blend(background.default, primary.main, 0.2) : primary.main;
    const arrow = (topButton() as HTMLElement).querySelector('path')?.getAttribute('fill') ?? '';
    const ink = arrow.startsWith('rgba') ? blend(fill, arrow.replace(/,[^,]*\)$/, ')').replace('rgba', 'rgb'), 0.87) : arrow;
    expect(getContrastRatio(ink, fill)).toBeGreaterThanOrEqual(3);
  });
});

describe('ScrollArea (native) under the soft keyboard', () => {
  const listeners = new Map<string, (event: KeyboardEvent) => void>();
  const keyboardAt = (screenY: number) =>
    act(() => listeners.get('keyboardDidShow')?.({ endCoordinates: { screenX: 0, screenY, width: 390, height: 800 - screenY } } as KeyboardEvent));
  const keyboardDown = () => act(() => listeners.get('keyboardDidHide')?.({} as KeyboardEvent));

  beforeEach(() => {
    listeners.clear();
    vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      listeners.set(name, listener as (event: KeyboardEvent) => void);
      return { remove: () => undefined } as EmitterSubscription;
    });
    // The area runs from 100 to 700 on an 800 dp window.
    vi.spyOn(UIManager, 'measureInWindow').mockImplementation((_node, done) => done(0, 100, 390, 600));
  });

  const settled = (props: Partial<ScrollAreaProps>, contentHeight: number) => {
    if (props.orientation === 'both') setPlatform('android');
    render(<Area {...props}><TextInput testID="campo" /></Area>);
    layOut(viewport(), 390, 600);
    if (props.orientation === 'both') layOut(contentOf(contentOf(sideways())), 390, contentHeight);
    else layOut(contentOf(viewport()), 390, contentHeight);
  };

  it.each([
    ['longer content', {}, 1500],
    ['shorter content', {}, 200],
    ['a height in dp its content happens to fill', { height: 600 }, 600],
    ['both directions', { orientation: 'both' as const }, 1500],
  ])('gives up the covered room with %s, and takes it back', (_name, props, contentHeight) => {
    settled(props, contentHeight);
    keyboardAt(500);
    expect(area()).toHaveStyle({ paddingBottom: '200px' });
    // The shorter scroller is laid out again: that changes nothing while the keyboard is up.
    layOut(viewport(), 390, contentHeight);
    expect(area()).toHaveStyle({ paddingBottom: '200px' });
    keyboardDown();
    expect(area()).not.toHaveStyle({ paddingBottom: '200px' });
  });

  it.each([
    ['as tall as its content, in a page that scrolls', {}, 600],
    ['as tall as its content but for a rounding', {}, 600.4],
    ['as tall as its two-way content and the padding', { orientation: 'both' as const, contentPadding: 1 }, 584],
    ['scrolling sideways', { orientation: 'horizontal' as const, height: 600 }, 600],
  ])('leaves an area %s alone', (_name, props, contentHeight) => {
    settled(props, contentHeight);
    keyboardAt(500);
    expect(area()).not.toHaveStyle({ paddingBottom: '200px' });
  });

  it('measures again when the area itself is laid out anew', () => {
    settled({}, 1500);
    keyboardAt(500);
    vi.mocked(UIManager.measureInWindow).mockImplementation((_node, done) => done(0, 100, 390, 500));
    layOut(area(), 390, 500);
    expect(area()).toHaveStyle({ paddingBottom: '100px' });
  });

  it('leaves the room to iOS, which insets the scroller itself', () => {
    onPlatform('ios', () => {
      render(<Area height={600} />);
      keyboardAt(500);
      expect(area()).not.toHaveStyle({ paddingBottom: '200px' });
    });
  });

  it('keeps the way back to the top above the keyboard', () => {
    settled(withButton, 1500);
    scroll(viewport(), { top: 200 });
    keyboardAt(500);
    expect((topButton() as HTMLElement).parentElement).toHaveStyle({ bottom: '216px', right: '16px' });
  });
});
