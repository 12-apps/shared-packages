import * as React from 'react';
import {
  Platform,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type ScrollViewProps,
} from 'react-native';

import { ARROW_KEY_STEP, SCROLL_AREA } from './ScrollArea.metrics';
import type { ScrollAreaProps } from './ScrollArea.types.native';
import { useKeyboardOverlapInWindow } from '../../../platform/keyboard-overlap.native';
import { webKeyDown, type WebKeyEvent } from '../../../platform/web-keys';

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

interface Extent {
  width: number;
  height: number;
}

/** Layout answers in fractions of a dp: a difference under this one is rounding. */
const SAME_DP = 1;

/** The ref the area scrolls with, kept in step with the caller's. */
export function useScroller(external: ScrollAreaProps['scrollRef']) {
  const scroller = React.useRef<ScrollView | null>(null);
  const setScroller = React.useCallback(
    (node: ScrollView | null) => {
      scroller.current = node;
      if (external) external.current = node;
    },
    [external],
  );
  return { scroller, setScroller };
}

/**
 * The keyboard over the area. iOS insets a vertical scroller by itself. Android
 * draws the keyboard over the window, so the area gives up the covered room at
 * its end and its scroller brings the field into view.
 *
 * Only an area with a height of its own can give room up: one that is as tall
 * as its content would grow by it instead, and a scroller around it already
 * moves it. Which of the two it is shows while the keyboard is down.
 */
export function useKeyboardRoom({ fixed, sideways }: { fixed: boolean; sideways: boolean }) {
  const { overlap, onLayout, ref } = useKeyboardOverlapInWindow();
  const [bounded, setBounded] = React.useState(false);
  const sizes = React.useRef<{ viewport?: number; content?: number }>({});

  const noteHeight = (part: 'viewport' | 'content', height: number): void => {
    sizes.current[part] = height;
    const { viewport, content } = sizes.current;
    if (overlap > 0 || viewport === undefined || content === undefined) return;
    setBounded(Math.abs(viewport - content) > SAME_DP);
  };

  const gives = Platform.OS !== 'ios' && !sideways && (fixed || bounded);
  return { overlap, room: gives ? overlap : 0, onLayout, ref, noteHeight };
}

interface ScrollInput {
  threshold: number | undefined;
  disabled: boolean;
  onScroll: ScrollAreaProps['onScroll'];
  /** What the scroller shows. Another view starts at the top. */
  view: string;
  scroller: React.RefObject<ScrollView | null>;
}

/**
 * Sends the scroller to its start when it is given another view. The scroller
 * itself is kept, so a keyboard that is on it stays on it.
 */
function useStartOfView(view: string, scroller: ScrollInput['scroller'], forget: () => void): void {
  const shown = React.useRef(view);
  React.useLayoutEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    forget();
    scroller.current?.scrollTo({ x: 0, y: 0, animated: false });
  });
}

/**
 * The position of a two-way area lives in two scrollers, one inside the other.
 * The caller gets one event for both, like the web's, whichever of them moved.
 */
export function useScrollPosition({ threshold = SCROLL_AREA.threshold, disabled, onScroll, view, scroller }: ScrollInput) {
  const [past, setPast] = React.useState(false);
  const [pastIn, setPastIn] = React.useState(view);
  const offset = React.useRef({ x: 0, y: 0 });
  const content = React.useRef<Extent>({ width: 0, height: 0 });
  const viewport = React.useRef<Extent>({ width: 0, height: 0 });
  // At once, and not when the scroller tells it moved: one already at its start says nothing.
  if (pastIn !== view) {
    setPastIn(view);
    setPast(false);
  }
  useStartOfView(view, scroller, () => {
    offset.current = { x: 0, y: 0 };
  });

  const follow = (event: ScrollEvent): void => {
    setPast(event.nativeEvent.contentOffset.y > threshold);
  };

  return {
    past,
    content,
    viewport,
    scroller,
    onScroll: (event: ScrollEvent): void => {
      follow(event);
      if (!disabled) onScroll?.(event);
    },
    onAxisScroll: (axis: 'x' | 'y') => (event: ScrollEvent): void => {
      offset.current = { ...offset.current, [axis]: event.nativeEvent.contentOffset[axis] };
      if (axis === 'y') follow(event);
      if (disabled || !onScroll) return;
      const nativeEvent: NativeScrollEvent = {
        ...event.nativeEvent,
        contentOffset: offset.current,
        contentSize: content.current,
        layoutMeasurement: viewport.current,
      };
      onScroll(Object.create(event, { nativeEvent: { value: nativeEvent } }) as ScrollEvent);
    },
  };
}

/** What a `ScrollView` is in a browser, as far as the keys need it. */
interface WebScroller {
  scrollLeft: number;
  tabIndex: number;
  removeAttribute: (name: 'tabindex') => void;
  focus: (options: { preventScroll: boolean }) => void;
}
const webScroller = (ref: React.RefObject<ScrollView | null>): WebScroller | undefined =>
  ref.current?.getScrollableNode() as WebScroller | undefined;

/** The way an unmodified arrow points, when the region itself holds the focus. */
function sidewaysStep(event: WebKeyEvent): number {
  if (event.target !== event.currentTarget) return 0;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return 0;
  return { ArrowLeft: -ARROW_KEY_STEP, ArrowRight: ARROW_KEY_STEP }[event.key] ?? 0;
}

/**
 * A two-way area is one tab stop in a browser, as on the web, though it is two
 * scrollers. The inner one has no name and no ring, so it leaves the tab order
 * and moves by the region's arrows. It gives up its `tabindex` while the browser
 * acts on a mouse press, so the press focuses the region itself: moving the
 * focus by hand there drops the text selection and the region's ring. Any other
 * focus it gets, it hands to the region.
 */
export function useSidewaysKeys(disabled: boolean, region: React.RefObject<ScrollView | null>) {
  const inner = React.useRef<ScrollView | null>(null);
  if (Platform.OS !== 'web') return { inner, regionKeys: {}, innerFocus: {} };

  const onKeyDown = (event: WebKeyEvent): void => {
    const scroller = webScroller(inner);
    const step = sidewaysStep(event);
    if (disabled || !scroller || step === 0) return;
    const before = scroller.scrollLeft;
    scroller.scrollLeft += step;
    // At its end the key stays the browser's, which may move a scroller around the area.
    if (scroller.scrollLeft !== before) event.preventDefault();
  };
  const onMouseDown = (): void => {
    const scroller = webScroller(inner);
    if (!scroller) return;
    scroller.removeAttribute('tabindex');
    setTimeout(() => {
      scroller.tabIndex = -1;
    });
  };
  const onFocus: ScrollViewProps['onFocus'] = (event) => {
    if (event.target === event.currentTarget) webScroller(region)?.focus({ preventScroll: true });
  };
  const innerFocus = { tabIndex: -1 as const, onFocus, onMouseDown };
  return { inner, regionKeys: webKeyDown(onKeyDown), innerFocus };
}

/** Two layout handlers on one view. */
export const bothLayouts =
  (...handlers: Array<((event: LayoutChangeEvent) => void) | undefined>) =>
  (event: LayoutChangeEvent): void =>
    handlers.forEach((handler) => handler?.(event));
