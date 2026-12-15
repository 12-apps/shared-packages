import * as React from 'react';
import type { LayoutChangeEvent, View } from 'react-native';

import { nextSize, UNMEASURED, type MeasuredSize, type UseMeasureBase } from './useMeasure.base';

export type { MeasuredSize, UseMeasureBase } from './useMeasure.base';

/**
 * The native `useMeasure` result: the ref, the size, and the `onLayout` to put
 * on the same `View` (both inside `measureProps`). React Native has no `ResizeObserver`: the layout event
 * is how a view learns its size, so the view must carry it.
 */
export interface UseMeasure<T = View>
  extends UseMeasureBase<React.RefObject<T | null>, { ref: React.RefObject<T | null>; onLayout: (event: LayoutChangeEvent) => void }> {
  onLayout: (event: LayoutChangeEvent) => void;
}

/**
 * The native `useMeasure`: `width` and `height` come from the view's
 * `onLayout`, after its first layout (`null` until then), and follow every
 * later layout (a rotation, a parent resized). Nothing is observed beyond the
 * view's own prop, so an unmounted view stops reporting with it.
 */
export function useMeasure<T = View>(): UseMeasure<T> {
  const ref = React.useRef<T | null>(null);
  const [size, setSize] = React.useState<MeasuredSize>(UNMEASURED);
  // As on the web: a layout that changes no size sets nothing, so renders nothing.
  const kept = React.useRef<MeasuredSize>(UNMEASURED);
  const onLayout = React.useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    const next = nextSize(kept.current, width, height);
    if (next === kept.current) return;
    kept.current = next;
    setSize(next);
  }, []);
  const measureProps = React.useMemo(() => ({ ref, onLayout }), [onLayout]);
  return { ref, measureProps, width: size.width, height: size.height, onLayout };
}
