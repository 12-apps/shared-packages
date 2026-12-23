import * as React from 'react';
import type { LayoutChangeEvent, ScrollView } from 'react-native';

interface Laid {
  row?: { y: number; height: number };
  view?: number;
  content?: number;
}

/** How far a list scrolls to have a row in its middle, or as near it as the list's two ends let it. */
export function middleOffset(row: { y: number; height: number }, view: number, content: number): number {
  return Math.max(0, Math.min(row.y - (view - row.height) / 2, content - view));
}

/**
 * Opens a list on its selected row. A device moves no scroll with the focus, so
 * the row is brought to the middle once, as soon as the row, the list and its
 * content are all laid out; after that the scroll is the person's.
 */
export function useOpensOnSelected(open: boolean): {
  scroll: React.RefObject<ScrollView | null>;
  onRow: (event: LayoutChangeEvent) => void;
  onView: (event: LayoutChangeEvent) => void;
  onContent: (width: number, height: number) => void;
} {
  const scroll = React.useRef<ScrollView>(null);
  const laid = React.useRef<Laid>({});
  const placed = React.useRef(false);
  React.useEffect(() => {
    if (open) return;
    laid.current = {};
    placed.current = false;
  }, [open]);

  const learn = (part: Laid): void => {
    if (placed.current) return;
    laid.current = { ...laid.current, ...part };
    const { row, view, content } = laid.current;
    if (row === undefined || view === undefined || content === undefined) return;
    placed.current = true;
    scroll.current?.scrollTo({ y: middleOffset(row, view, content), animated: false });
  };
  return {
    scroll,
    onRow: ({ nativeEvent: { layout } }) => learn({ row: { y: layout.y, height: layout.height } }),
    onView: ({ nativeEvent: { layout } }) => learn({ view: layout.height }),
    onContent: (_width, height) => learn({ content: height }),
  };
}
