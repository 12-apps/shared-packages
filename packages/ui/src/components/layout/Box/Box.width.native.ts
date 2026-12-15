import * as React from 'react';
import type { LayoutChangeEvent } from 'react-native';

/**
 * The native side of `Box`'s `onWidthChange`: the `View`'s `onLayout`, which
 * still reaches a caller's own `onLayout` first. An unchanged width is not
 * reported again. With no callback the caller's `onLayout` is returned as is.
 */
export function useLayoutWidth(
  onWidthChange: ((width: number) => void) | undefined,
  onLayout: ((event: LayoutChangeEvent) => void) | undefined,
): ((event: LayoutChangeEvent) => void) | undefined {
  const last = React.useRef<number | undefined>(undefined);
  if (onWidthChange === undefined) return onLayout;
  return (event) => {
    onLayout?.(event);
    const { width } = event.nativeEvent.layout;
    if (width === last.current) return;
    last.current = width;
    onWidthChange(width);
  };
}
