import * as React from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView, View } from 'react-native';

import { askPlace, type PlaceInContent } from '../../../platform/place-in-content.native';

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
  /** The drawn tabs by id: the selected one is asked where it is. */
  tabs?: React.RefObject<Map<string, View>>;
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
 * the selected tab reports a new place or size, or the strip a new size. A swipe
 * changes none of those, so the strip never pulls a shopper back while they look
 * at the other tabs. With nothing selected it stays where it is.
 *
 * A selection or a new strip size ASKS the tab where it is. Its last layout can
 * be the place it left: a browser reports none for a tab that moved and kept its
 * size. So there a tab that only moved is not followed; on a device it is. One that
 * cannot say is where its last layout put it.
 *
 * A new scroller starts at 0 and lays its tabs out again, so nothing known of
 * the one before it counts. Compared with the last one seen, because React runs
 * layout effects again when a Suspense boundary shows the same scroller again.
 */
export function useRevealSelected({ enabled, value, vertical, tabs }: RevealArgs): RevealSelected {
  const scrollRef = React.useRef<ScrollView | null>(null);
  const spans = React.useRef(new Map<string, Span>());
  const offset = React.useRef(0);
  const viewport = React.useRef(0);
  const revealed = React.useRef(false);
  const seen = React.useRef({ enabled, vertical });
  const [viewportWidth, setViewportWidth] = React.useState<number>();
  const [length, setLength] = React.useState(0);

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

  // After the render that gives the tabs the strip's new width, hence `length`.
  React.useEffect(() => {
    if (!enabled || value === false || viewport.current === 0) return;
    const tab = tabs?.current.get(value);
    if (tab === undefined) {
      reveal();
      return;
    }
    const keep = ({ x, y, width, height }: PlaceInContent): void => {
      const span: Span = vertical ? { start: y, length: height } : { start: x, length: width };
      // No length is a tab that is not drawn, so it has no place to show.
      if (span.length === 0) return;
      spans.current.set(value, span);
      reveal();
    };
    return askPlace(tab, scrollRef.current, keep, reveal);
  }, [enabled, value, vertical, tabs, length, reveal]);

  const onViewportLayout = (event: LayoutChangeEvent): void => {
    const { width, height } = event.nativeEvent.layout;
    setViewportWidth(width);
    const next = vertical ? height : width;
    const first = viewport.current === 0;
    viewport.current = next;
    setLength(next);
    // At once: a new scroller's tabs have just said where they are.
    if (first) reveal();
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
