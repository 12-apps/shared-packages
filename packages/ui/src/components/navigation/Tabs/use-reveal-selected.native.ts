import * as React from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

interface Span {
  start: number;
  length: number;
}

/**
 * Where to scroll so `tab` is whole inside the window, or `null` when it
 * already is. MUI's own rule: the nearest edge, never the centre. A tab longer
 * than the window shows its start.
 */
export function revealOffset(tab: Span, offset: number, viewport: number): number | null {
  if (tab.start < offset || tab.length > viewport) return tab.start === offset ? null : tab.start;
  const end = tab.start + tab.length;
  return end > offset + viewport ? end - viewport : null;
}

interface RevealArgs {
  /** Off for a strip that does not scroll. It and `vertical` each bring a new scroller. */
  enabled: boolean;
  value: string | false;
  vertical: boolean;
}

export interface RevealSelected {
  scrollRef: React.RefObject<ScrollView | null>;
  /** The strip's width once laid out. */
  viewportWidth: number | undefined;
  onViewportLayout: (event: LayoutChangeEvent) => void;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onTabLayout: (id: string, event: LayoutChangeEvent) => void;
}

/**
 * KEEPS THE SELECTED TAB IN VIEW.
 *
 * On the first layout (at once), when the selection moves (animated), and when
 * the selected tab or the strip changes size. A swipe changes none of those, so
 * the strip never pulls a shopper back while they look at the other tabs. With
 * nothing selected it stays where it is.
 *
 * A new scroller starts at 0 and lays its tabs out again, so nothing known of
 * the one before it counts. Compared with the last one seen, because React runs
 * layout effects again when a Suspense boundary shows the same scroller again.
 */
export function useRevealSelected({ enabled, value, vertical }: RevealArgs): RevealSelected {
  const scrollRef = React.useRef<ScrollView | null>(null);
  const spans = React.useRef(new Map<string, Span>());
  const offset = React.useRef(0);
  const viewport = React.useRef(0);
  const revealed = React.useRef(false);
  const seen = React.useRef({ enabled, vertical });
  const [viewportWidth, setViewportWidth] = React.useState<number>();

  // Before the new scroller says where anything is.
  React.useLayoutEffect(() => {
    if (seen.current.enabled === enabled && seen.current.vertical === vertical) return;
    seen.current = { enabled, vertical };
    spans.current.clear();
    offset.current = 0;
    viewport.current = 0;
    revealed.current = false;
  }, [enabled, vertical]);

  const reveal = React.useCallback(() => {
    const span = value === false ? undefined : spans.current.get(value);
    if (!enabled || span === undefined || viewport.current === 0) return;
    const animated = revealed.current;
    revealed.current = true;
    const target = revealOffset(span, offset.current, viewport.current);
    if (target === null) return;
    offset.current = target;
    scrollRef.current?.scrollTo(vertical ? { y: target, animated } : { x: target, animated });
  }, [enabled, value, vertical]);

  React.useEffect(reveal, [reveal]);

  const onViewportLayout = (event: LayoutChangeEvent): void => {
    const { width, height } = event.nativeEvent.layout;
    setViewportWidth(width);
    const length = vertical ? height : width;
    if (length === viewport.current) return;
    viewport.current = length;
    reveal();
  };

  const onTabLayout = (id: string, event: LayoutChangeEvent): void => {
    const { x, y, width, height } = event.nativeEvent.layout;
    const next: Span = vertical ? { start: y, length: height } : { start: x, length: width };
    const known = spans.current.get(id);
    if (known?.start === next.start && known.length === next.length) return;
    spans.current.set(id, next);
    if (id === value) reveal();
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>): void => {
    const { x, y } = event.nativeEvent.contentOffset;
    offset.current = vertical ? y : x;
  };

  return { scrollRef, viewportWidth, onViewportLayout, onScroll, onTabLayout };
}
