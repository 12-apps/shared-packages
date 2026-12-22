import * as React from 'react';
import { Platform, type ScrollView, type View } from 'react-native';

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
 * than it takes: the DOM's `scrollIntoView({ block: 'nearest' })`, which would
 * also scroll whatever holds the list.
 *
 * The list, its scroll and the row are all read when the cursor moves, and
 * nothing is kept between moves. What events reported goes stale: a filter
 * moves rows without a layout event, a search with no match replaces the list
 * by one at its top, and fewer items pull the scroll back.
 *
 * In a browser they are read inside the effect. There react-native-web answers
 * a measure in a later task, and never for a row that is gone by then: a key
 * typed in between would leave the cursor on a first row nobody sees. Its
 * measures also count in different pixels on a page zoomed by CSS; the element's
 * own offsets and scroll count in one.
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
    const reveal = (start: number, length: number, offset: number, viewport: number): void => {
      const y = revealOffset({ start, length }, offset, viewport);
      if (y !== null) listRef.current?.scrollTo({ y, animated: false });
    };
    if (Platform.OS === 'web') {
      reveal(row.offsetTop, row.offsetHeight, list.scrollTop, list.clientHeight);
      return undefined;
    }
    // An answer that comes late may find the cursor on another row.
    let current = true;
    list.measureInWindow((_x, listTop, _width, viewport) => {
      content.measureInWindow((_contentX, contentTop) => {
        row.measureLayout(content, (_rowX, start, _rowWidth, length) => {
          // How far the content's top is above the list's is how far it is scrolled.
          if (current) reveal(start, length, listTop - contentTop, viewport);
        });
      });
    });
    return () => {
      current = false;
    };
  }, [activeIndex]);

  return { listRef, contentRef, activeRowRef };
}
