import * as React from 'react';
import type { LayoutChangeEvent, View } from 'react-native';

import { laidOutSize } from '../../../platform/laid-out-size.native';

/** The two halves of a line that scrolls: its name beside the scroller, its days inside. */
export type RowHalf = 'name' | 'days';

export interface RowHeights {
  read: (key: string) => number | undefined;
  write: (key: string, height: number) => void;
  subscribe: (listener: () => void) => () => void;
}

/** What a half puts on the view that is measured. */
export interface RowHalfProps {
  ref: React.RefObject<View | null>;
  onLayout: (event: LayoutChangeEvent) => void;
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
      if (kept !== undefined && Math.abs(kept - height) <= SAME) return;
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
 * `measureProps` go on the view whose height is this one's.
 *
 * The name reports what its words need and never the box stretched round them;
 * the days are at least that tall and report what they came to. So each height
 * is written from one side only, and the two settle, taller or shorter.
 *
 * A half is read in the very commit that draws it, so its line is level before
 * anyone sees it: opening, when the rows arrive, or when one grows. `onLayout`
 * answers for what changes with no redraw of the grid (a host's own node), one
 * frame later, and where nothing can be read at once.
 */
export function useRowHalf(heights: RowHeights, line: string, half: RowHalf): { reach: number | undefined; measureProps: RowHalfProps } {
  const other = `${line}/${half === 'name' ? 'days' : 'name'}`;
  const own = `${line}/${half}`;
  const ref = React.useRef<View | null>(null);
  const read = (): number | undefined => heights.read(other);
  const reach = React.useSyncExternalStore(heights.subscribe, read, read);
  React.useLayoutEffect(() => {
    const size = laidOutSize(ref.current);
    if (size) heights.write(own, size.height);
  });
  const onLayout = React.useCallback((event: LayoutChangeEvent) => heights.write(own, event.nativeEvent.layout.height), [heights, own]);
  return { reach, measureProps: { ref, onLayout } };
}
