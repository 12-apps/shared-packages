import * as React from 'react';
import type { LayoutChangeEvent, View } from 'react-native';

import { laidOutSize } from '../../../platform/laid-out-size.native';

/** Under a pixel apart is the device rounding one width twice. */
const SAME = 0.5;

/**
 * The grid's own width: read in the commit that draws it, so its columns are
 * right in the first frame anyone sees, and then from `onLayout`, which is also
 * all there is where nothing can be read at once. `null` until one of them says.
 */
export function useGridWidth() {
  const ref = React.useRef<View | null>(null);
  const kept = React.useRef<number | null>(null);
  const [width, setWidth] = React.useState<number | null>(null);
  const take = React.useCallback((next: number): void => {
    if (kept.current !== null && Math.abs(kept.current - next) <= SAME) return;
    kept.current = next;
    setWidth(next);
  }, []);
  React.useLayoutEffect(() => {
    const size = laidOutSize(ref.current);
    if (size) take(size.width);
  });
  const onLayout = React.useCallback((event: LayoutChangeEvent) => take(event.nativeEvent.layout.width), [take]);
  return { measureProps: { ref, onLayout }, width };
}
