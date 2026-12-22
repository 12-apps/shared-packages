import * as React from 'react';
import type { LayoutChangeEvent, View } from 'react-native';

import { laidOutSize, watchSize } from '../../../platform/laid-out-size.native';

/** Under a pixel apart is the device rounding one width twice. */
const SAME = 0.5;

/**
 * The grid's own width: read in the commit that draws it, so its columns are
 * right in the first frame anyone sees, and then from `onLayout`, which is also
 * all there is where nothing can be read at once. `null` until one of them says.
 *
 * In a browser a box that takes another width, or is shown after being hidden,
 * draws the whole grid again before that frame is seen, so its lines are read
 * again too (`useRowHalf`). A hidden box has no width and changes nothing.
 *
 * `measureProps` go on a view as wide as the grid that never changes height:
 * an observed box that grew with the lines would report itself in a loop.
 */
export function useGridWidth() {
  const ref = React.useRef<View | null>(null);
  const kept = React.useRef<number | null>(null);
  /** The width the last commit had, 0 while hidden, and how many times the box asked for another. */
  const box = React.useRef({ width: 0, asked: 0 });
  const [width, setWidth] = React.useState<number | null>(null);
  const take = React.useCallback((next: number): void => {
    if (!next || (kept.current !== null && Math.abs(kept.current - next) <= SAME)) return;
    kept.current = next;
    setWidth(next);
  }, []);

  const watch = React.useCallback(
    (redraw: () => void) =>
      watchSize(ref.current, () => {
        const next = laidOutSize(ref.current)?.width ?? 0;
        if (Math.abs(box.current.width - next) <= SAME) return;
        box.current.width = next;
        if (!next) return;
        box.current.asked += 1;
        redraw();
      }),
    [],
  );
  const asked = (): number => box.current.asked;
  // Not a state: React draws a store's change at once, and a state set from an observer only after the frame.
  React.useSyncExternalStore(watch, asked, asked);

  React.useLayoutEffect(() => {
    box.current.width = laidOutSize(ref.current)?.width ?? 0;
    take(box.current.width);
  });
  const onLayout = React.useCallback((event: LayoutChangeEvent) => take(event.nativeEvent.layout.width), [take]);
  return { measureProps: { ref, onLayout }, width };
}
