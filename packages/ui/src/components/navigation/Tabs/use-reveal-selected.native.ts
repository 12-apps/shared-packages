import * as React from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView, View } from 'react-native';

import type { ScrollerNode } from '../../../platform/focused-field.native';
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
  /** Off for a strip that does not scroll. On again, it brings a new scroller. */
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

interface TurnArgs {
  turned: React.RefObject<boolean>;
  scrollRef: React.RefObject<ScrollView | null>;
  viewport: React.RefObject<number>;
  vertical: boolean;
  reveal: () => void;
}

/** Asks a strip that turned for its size on the new axis: one that kept its size reports none. */
function useSizeAfterTurn({ turned, scrollRef, viewport, vertical, reveal }: TurnArgs): void {
  React.useEffect(() => {
    if (!turned.current) return;
    let asked = true;
    (scrollRef.current as unknown as ScrollerNode | null)?.measureInWindow((_x, _y, width, height) => {
      if (!asked) return;
      turned.current = false;
      viewport.current = vertical ? height : width;
      reveal();
    });
    return () => {
      asked = false;
    };
  }, [turned, scrollRef, viewport, vertical, reveal]);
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
 * the one before it counts. Nothing counts after a turn either, and there the
 * strip and the tab are both ASKED: a browser and iOS keep the scroller, and what
 * kept its size reports nothing. Its offset is put back to 0 too, because iOS can
 * hold the old one across the new axis. (Android brings another scroller.)
 * Compared with the last one seen, because React runs layout effects again when a
 * Suspense boundary shows the same scroller again.
 */
export function useRevealSelected({ enabled, value, vertical, tabs }: RevealArgs): RevealSelected {
  const scrollRef = React.useRef<ScrollView | null>(null);
  const spans = React.useRef(new Map<string, Span>());
  const offset = React.useRef(0);
  const viewport = React.useRef(0);
  const revealed = React.useRef(false);
  const seen = React.useRef({ enabled, vertical });
  // Until the strip, asked for its size on the new axis, has answered.
  const turned = React.useRef(false);
  const [viewportWidth, setViewportWidth] = React.useState<number>();
  const [length, setLength] = React.useState(0);

  // Before the scroller says where anything is now.
  React.useLayoutEffect(() => {
    if (seen.current.enabled === enabled && seen.current.vertical === vertical) return;
    turned.current = seen.current.enabled && enabled;
    seen.current = { enabled, vertical };
    if (turned.current) scrollRef.current?.scrollTo({ x: 0, y: 0, animated: false });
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

  useSizeAfterTurn({ turned, scrollRef, viewport, vertical, reveal });

  // After the render that gives the tabs the strip's new width, hence `length`.
  React.useEffect(() => {
    if (!enabled || value === false) return;
    const tab = tabs?.current.get(value);
    if (tab === undefined) return reveal();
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
