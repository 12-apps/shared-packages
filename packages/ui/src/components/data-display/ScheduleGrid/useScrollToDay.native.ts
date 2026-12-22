import * as React from 'react';
import type { LayoutChangeEvent, ScrollView } from 'react-native';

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
}

/**
 * The native `scrollToDay`: once per value and day count, at once, as the web's.
 * A device drops a scroll to a place it has not laid out yet, so it waits for
 * the rows, the grid's width, the scroller's box AND its content; whichever
 * comes last anchors. A later resize does not re-anchor. LTR, as the web's.
 */
export function useScrollToDay(anchoring: Anchoring) {
  const { day, dayCount, drawn, measured, scrolls, step, contentWidth } = anchoring;
  const ref = React.useRef<ScrollView | null>(null);
  const done = React.useRef<DayAnchor | null>(null);
  const laidOut = React.useRef({ viewport: 0, content: 0 });

  const settle = React.useCallback((): void => {
    if (!drawn || !measured || !isColumn(day, dayCount) || sameAnchor(done.current, day, dayCount)) return;
    if (scrolls) {
      const { viewport, content } = laidOut.current;
      // Under a pixel short is the device rounding, not an older layout.
      if (!ref.current || viewport === 0 || content < contentWidth - 1) return;
      ref.current.scrollTo({ x: Math.min(day * step, Math.max(0, contentWidth - viewport)), animated: false });
    }
    done.current = { day, dayCount };
  }, [day, dayCount, drawn, measured, scrolls, step, contentWidth]);
  React.useLayoutEffect(settle, [settle]);

  return {
    ref,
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
