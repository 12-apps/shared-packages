import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  Platform,
  TextInput,
  UIManager,
  View,
  type EmitterSubscription,
  type KeyboardEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type ScrollViewProps,
} from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ScrollArea, type ScrollAreaProps } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { getContrastRatio, blend } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/** What each `ScrollView` was last given: react-native-web drops what only a device reads. */
const scrollers = vi.hoisted(() => new Map<string, Record<string, unknown>>());

vi.mock('react-native', async (importOriginal) => {
  const native = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Spied = forwardRef<ScrollView, ScrollViewProps>(function ScrollView(props, ref) {
    if (props.testID) scrollers.set(props.testID, props as Record<string, unknown>);
    return createElement(native.ScrollView, { ...props, ref });
  });
  return { ...native, ScrollView: Spied };
});

const LABEL = 'Itens do pedido';
const TOP = 'Voltar ao início';

const area = () => screen.getByTestId('scroll-area');
const viewport = () => screen.getByRole('region', { name: LABEL });
const sideways = () => screen.getByTestId('scroll-area-sideways');
const contentOf = (node: HTMLElement): HTMLElement => node.firstElementChild as HTMLElement;
const topButton = () => screen.queryByRole('button', { name: TOP });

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

let scrollTo: ReturnType<typeof vi.fn>;

beforeEach(() => {
  scrollers.clear();
  scrollTo = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'scroll', { configurable: true, value: scrollTo });
});

afterEach(() => {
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
    const matches = vi.spyOn(HTMLElement.prototype, 'matches').mockReturnValue(true);
    fireEvent.focusIn(screen.getByTestId('campo'));
    expect(viewport()).not.toHaveStyle({ outlineStyle: 'solid' });
    fireEvent.focusIn(viewport());
    expect(viewport()).toHaveStyle({ outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px' });
    fireEvent.focusOut(viewport());
    expect(viewport()).not.toHaveStyle({ outlineStyle: 'solid' });
    matches.mockRestore();
  });
});

describe('ScrollArea (native) size', () => {
  it('fills its parent and shrinks beside other things unless told a size', () => {
    render(<Area />);
    expect(area()).toHaveStyle({ width: '100%', height: '100%', flexShrink: '1' });
  });

  it('keeps a height in dp, and reads 1 or less as a share, like the web', () => {
    render(<Area width={0.5} height={300} maxWidth="80%" maxHeight={0} />);
    expect(area()).toHaveStyle({ width: '50%', height: '300px', flexShrink: '0', maxWidth: '80%', maxHeight: '0px' });
  });

  it('puts the padding inside the scroller, and the caller style on the box', () => {
    render(<Area contentPadding={2} style={{ marginTop: 5 }} />);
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
    });
    expect(scrollers.get('scroll-area-viewport')).not.toHaveProperty('horizontal');
  });

  it('scrolls sideways, with content at least as wide as the area and text no wider', () => {
    render(<Area orientation="horizontal" contentPadding={1}>texto</Area>);
    layOut(viewport(), 200, 100);
    expect(scrollers.get('scroll-area-viewport')).toMatchObject({ horizontal: true, nestedScrollEnabled: true });
    expect(contentOf(contentOf(viewport()))).toHaveStyle({ minWidth: '184px' });
    expect(screen.getByText('texto')).toHaveStyle({ maxWidth: '184px' });
  });

  it('scrolls both ways and tells the caller both positions in each event', () => {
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

describe('ScrollArea (native) states', () => {
  it('stands still and silent when disabled', () => {
    const onScroll = vi.fn();
    render(<Area disabled onScroll={onScroll} {...withButton} />);
    expect(viewport()).toHaveAttribute('tabindex', '-1');
    expect(viewport()).toHaveStyle({ pointerEvents: 'none' });
    expect(scrollers.get('scroll-area-viewport')).toMatchObject({ scrollEnabled: false });
    act(() => (scrollers.get('scroll-area-viewport') as ScrollViewProps).onScroll?.({
      nativeEvent: { contentOffset: { x: 0, y: 500 } },
    } as NativeSyntheticEvent<NativeScrollEvent>));
    expect(onScroll).not.toHaveBeenCalled();
    expect(topButton()).toBeNull();
  });

  it('dims the content under a spinner while loading, and says so once', () => {
    const { rerender } = render(<Area {...withButton} />);
    scroll(viewport(), { top: 500 });
    expect(topButton()).not.toBeNull();
    rerender(<Area loading {...withButton} />);
    expect(topButton()).toBeNull();
    expect(viewport()).toHaveAttribute('aria-busy', 'true');
    expect(viewport()).toHaveStyle({ opacity: '0.5', pointerEvents: 'none' });
    const spinner = screen.getByRole('progressbar', { hidden: true });
    expect(spinner.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('centres what stands in for missing content, in the quieter ink', () => {
    const theme = createUiTheme({ mode: 'light' });
    render(<UiProvider theme={theme}><Area orientation="horizontal" emptyContent="Nada aqui">{null}</Area></UiProvider>);
    expect(contentOf(viewport())).toHaveStyle({ minHeight: '200px', alignItems: 'center', justifyContent: 'center', flexGrow: '1' });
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

  it('stays for the way out when motion is wanted', async () => {
    motion(false);
    render(<Area {...withButton} />);
    await settle();
    scroll(viewport(), { top: 200 });
    scroll(viewport(), { top: 0 });
    expect(topButton()).not.toBeNull();
    await waitFor(() => expect(topButton()).toBeNull());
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

  it('hands the caller the same scroller', () => {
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
    ['scrolling sideways', { orientation: 'horizontal' as const, height: 600 }, 600],
  ])('leaves an area %s alone', (_name, props, contentHeight) => {
    settled(props, contentHeight);
    keyboardAt(500);
    expect(area()).not.toHaveStyle({ paddingBottom: '200px' });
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
