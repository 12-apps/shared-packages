import * as React from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

import { revealOffset } from '../../navigation/Tabs/use-reveal-selected.native';

/** What the list and its rows carry for the cursor to stay in view. */
export interface CursorScroll {
  listProps: {
    ref: React.RefObject<ScrollView | null>;
    onLayout: (event: LayoutChangeEvent) => void;
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    scrollEventThrottle: number;
  };
  onRowLayout: (index: number) => (event: LayoutChangeEvent) => void;
}

/**
 * Keep the row under the keyboard cursor in view, moving the list by no more
 * than it takes: the DOM's `scrollIntoView({ block: 'nearest' })`, from the
 * positions the rows report.
 */
export function useCursorScroll(activeIndex: number): CursorScroll {
  const ref = React.useRef<ScrollView | null>(null);
  const rows = React.useRef(new Map<number, { y: number; height: number }>());
  const height = React.useRef(0);
  const offset = React.useRef(0);

  React.useEffect(() => {
    const row = rows.current.get(activeIndex);
    if (!row) return;
    const y = revealOffset({ start: row.y, length: row.height }, offset.current, height.current);
    if (y !== null) ref.current?.scrollTo({ y, animated: false });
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
    onRowLayout: (index) => (event) => {
      const { y, height: rowHeight } = event.nativeEvent.layout;
      rows.current.set(index, { y, height: rowHeight });
    },
  };
}
