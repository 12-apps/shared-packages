import * as React from 'react';
import type { LayoutChangeEvent, View } from 'react-native';

/**
 * The height a box really has, however it was given: a share of a parent, a
 * host's `style`, the window. `expected` stands until it is read, which is
 * before the first paint. A box with no height is hidden, and says nothing new.
 */
export function useDrawnHeight(expected: number | undefined) {
  const ref = React.useRef<View>(null);
  const [drawn, setDrawn] = React.useState<number>();
  React.useLayoutEffect(() => {
    // A whole number, where a layout says 229.6: it does not take the place of that one.
    const read = ref.current?.offsetHeight ?? 0;
    if (read > 0) setDrawn((was) => (was !== undefined && Math.round(was) === read ? was : read));
  });
  const onLayout = React.useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    if (nativeEvent.layout.height > 0) setDrawn(nativeEvent.layout.height);
  }, []);
  return { height: drawn ?? expected, box: { ref, onLayout } };
}
