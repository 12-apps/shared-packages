import * as React from 'react';
import type { LayoutChangeEvent } from 'react-native';

/** The two halves of a line that scrolls: its name beside the scroller, its days inside. */
export type RowHalf = 'name' | 'days';

export interface RowHeights {
  read: (key: string) => number | undefined;
  write: (key: string, height: number) => void;
  subscribe: (listener: () => void) => () => void;
}

/** Device pixels round: a smaller difference is the same height. */
const SAME = 0.5;

function createRowHeights(): RowHeights {
  const heights = new Map<string, number>();
  const listeners = new Set<() => void>();
  return {
    read: (key) => heights.get(key),
    write: (key, height) => {
      const kept = heights.get(key);
      if (kept !== undefined && Math.abs(kept - height) < SAME) return;
      heights.set(key, height);
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The measured heights of a grid's lines, outside React state: a line that settles renders itself, never the grid. */
export function useRowHeights(): RowHeights {
  const [heights] = React.useState(createRowHeights);
  return heights;
}

/**
 * One half of the line `line`: `reach` is the height the other half asks for,
 * `onLayout` reports this one's.
 *
 * The name reports what its words need and never the box stretched round them;
 * the days are at least that tall and report what they came to. So each height
 * is written from one side only, and the two settle in one pass, taller or shorter.
 */
export function useRowHalf(heights: RowHeights, line: string, half: RowHalf) {
  const other = `${line}/${half === 'name' ? 'days' : 'name'}`;
  const own = `${line}/${half}`;
  const read = (): number | undefined => heights.read(other);
  const reach = React.useSyncExternalStore(heights.subscribe, read, read);
  const onLayout = React.useCallback((event: LayoutChangeEvent) => heights.write(own, event.nativeEvent.layout.height), [heights, own]);
  return { reach, onLayout };
}
