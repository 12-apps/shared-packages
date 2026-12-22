import * as React from 'react';
import type { ScrollView, View } from 'react-native';

import { revealOffset } from '../../navigation/Tabs/use-reveal-selected.native';

/** What the list, its content and the row under the cursor carry for that row to stay in view. */
export interface CursorScroll {
  listRef: React.RefObject<ScrollView | null>;
  /** The view that holds the rows and scrolls with them. */
  contentRef: React.RefObject<View | null>;
  /** For the row at `activeIndex`, and no other. */
  activeRowRef: React.RefObject<View | null>;
}

/**
 * Keep the row under the keyboard cursor in view, moving the list by no more
 * than it takes: the DOM's `scrollIntoView({ block: 'nearest' })`.
 *
 * The list, its scroll and the row are all measured when the cursor moves, and
 * nothing is kept between moves. What events reported goes stale: a filter
 * moves rows without a layout event, a search with no match replaces the list
 * by one at its top, and fewer items pull the scroll back.
 */
export function useCursorScroll(activeIndex: number): CursorScroll {
  const listRef = React.useRef<ScrollView | null>(null);
  const contentRef = React.useRef<View | null>(null);
  const activeRowRef = React.useRef<View | null>(null);

  React.useEffect(() => {
    const list = listRef.current?.getNativeScrollRef();
    const content = contentRef.current;
    const row = activeRowRef.current;
    if (!list || !content || !row) return undefined;
    // The answers come later: by then the cursor may be on another row.
    let current = true;
    list.measureInWindow((_x, listTop, _width, viewport) => {
      content.measureInWindow((_contentX, contentTop) => {
        row.measureLayout(content, (_rowX, start, _rowWidth, length) => {
          if (!current) return;
          // How far the content's top is above the list's is how far it is scrolled.
          const y = revealOffset({ start, length }, listTop - contentTop, viewport);
          if (y !== null) listRef.current?.scrollTo({ y, animated: false });
        });
      });
    });
    return () => {
      current = false;
    };
  }, [activeIndex]);

  return { listRef, contentRef, activeRowRef };
}
