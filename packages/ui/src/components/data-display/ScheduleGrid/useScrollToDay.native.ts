import * as React from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

import { isColumn, sameAnchor, type DayAnchor } from './schedule-grid-model';

interface Anchoring {
  day: number | undefined;
  dayCount: number;
  /** The days are drawn: not loading, no error, at least one row. */
  drawn: boolean;
  /** The grid knows its own width, so its columns are the settled ones. */
  measured: boolean;
  /** The days scroll; while they fit there is nowhere to go. */
  scrolls: boolean;
  /** From one day's left edge to the next, and the whole of what scrolls. */
  step: number;
  contentWidth: number;
  /** How much of it shows at once. */
  viewport: number;
  /** The space between two days. */
  gap: number;
}

/** Under a pixel short is the device rounding, not an older layout. */
const holds = (laidOut: { viewport: number; content: number }, contentWidth: number): boolean =>
  laidOut.viewport > 0 && laidOut.content >= contentWidth - 1;

/**
 * The native `scrollToDay`: once per value and day count, at once, as the web's.
 * It opens on the day in the commit that knows the grid's width, before anyone
 * sees another. A device may drop a scroll to a place it has not laid out yet,
 * so the same scroll is asked again when the scroller's box AND its content are
 * known, whichever comes last. A later resize does not re-anchor. LTR, as the web's.
 */
export function useScrollToDay(anchoring: Anchoring) {
  const { day, dayCount, scrolls, step, contentWidth, viewport, gap } = anchoring;
  const ready = anchoring.drawn && anchoring.measured;
  const ref = React.useRef<ScrollView | null>(null);
  const offset = React.useRef(0);
  const opened = React.useRef<DayAnchor | null>(null);
  const done = React.useRef<DayAnchor | null>(null);
  const laidOut = React.useRef({ viewport: 0, content: 0 });

  const settle = React.useCallback((): void => {
    if (!ready || !isColumn(day, dayCount) || sameAnchor(done.current, day, dayCount)) return;
    const known = !scrolls || holds(laidOut.current, contentWidth);
    if (!known && sameAnchor(opened.current, day, dayCount)) return;
    if (scrolls) ref.current?.scrollTo({ x: Math.min(day * step, Math.max(0, contentWidth - viewport)), animated: false });
    (known ? done : opened).current = { day, dayCount };
  }, [day, dayCount, ready, scrolls, step, contentWidth, viewport]);
  React.useLayoutEffect(settle, [settle]);

  return {
    ref,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>): void => {
      offset.current = event.nativeEvent.contentOffset.x;
    },
    /** A day the keyboard reached is brought whole into view, its ring too: a browser is content with a part of it. */
    bringOut: (reached: number): void => {
      if (!scrolls) return;
      const left = Math.max(0, reached * step - gap);
      const right = Math.min(contentWidth, (reached + 1) * step);
      const x = Math.min(left, Math.max(offset.current, right - viewport));
      if (x !== offset.current) ref.current?.scrollTo({ x, animated: false });
    },
    onLayout: (event: LayoutChangeEvent): void => {
      laidOut.current.viewport = event.nativeEvent.layout.width;
      settle();
    },
    onContentSizeChange: (width: number): void => {
      laidOut.current.content = width;
      settle();
    },
  };
}
