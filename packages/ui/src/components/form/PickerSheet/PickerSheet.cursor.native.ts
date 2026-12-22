import * as React from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView, View } from 'react-native';

import { revealOffset } from '../../navigation/Tabs/use-reveal-selected.native';

/** What the list, its content and the row under the cursor carry for that row to stay in view. */
export interface CursorScroll {
  listProps: {
    ref: React.RefObject<ScrollView | null>;
    onLayout: (event: LayoutChangeEvent) => void;
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    scrollEventThrottle: number;
  };
  /** The view that holds the rows and scrolls with them. */
  contentRef: React.RefObject<View | null>;
  /** For the row at `activeIndex`, and no other. */
  activeRowRef: React.RefObject<View | null>;
}

/**
 * Keep the row under the keyboard cursor in view, moving the list by no more
 * than it takes: the DOM's `scrollIntoView({ block: 'nearest' })`.
 *
 * The row is measured when the cursor reaches it. What `onLayout` reported is
 * not enough: a filter moves the rows it keeps, and react-native-web reports a
 * layout only when a size changes.
 */
export function useCursorScroll(activeIndex: number): CursorScroll {
  const ref = React.useRef<ScrollView | null>(null);
  const contentRef = React.useRef<View | null>(null);
  const activeRowRef = React.useRef<View | null>(null);
  const height = React.useRef(0);
  const offset = React.useRef(0);

  React.useEffect(() => {
    if (!activeRowRef.current || !contentRef.current) return undefined;
    // The answer comes later: by then the cursor may be on another row.
    let current = true;
    activeRowRef.current.measureLayout(contentRef.current, (_x, start, _width, length) => {
      if (!current) return;
      const y = revealOffset({ start, length }, offset.current, height.current);
      if (y === null) return;
      offset.current = y;
      ref.current?.scrollTo({ y, animated: false });
    });
    return () => {
      current = false;
    };
  }, [activeIndex]);

  return {
    listProps: {
      ref,
      onLayout: (event) => {
        height.current = event.nativeEvent.layout.height;
      },
      onScroll: (event) => {
        offset.current = event.nativeEvent.contentOffset.y;
      },
      scrollEventThrottle: 16,
    },
    contentRef,
    activeRowRef,
  };
}
