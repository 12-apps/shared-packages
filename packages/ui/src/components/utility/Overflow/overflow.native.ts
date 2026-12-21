import { useCallback, useMemo, useRef, useState, type RefObject } from "react";
import type { LayoutChangeEvent, View } from "react-native";

export { splitToFit, type FitRequest, type FitResult } from "./overflow.base";

/**
 * The native `useMeasuredWidth`. React Native has no `ResizeObserver`: a view
 * learns its width only from its layout event, so the measured view MUST carry
 * `onLayout` (or spread `measureProps`). Without it `width` stays `0`, which the
 * callers read as "degrade nothing".
 */
export function useMeasuredWidth<T = View>(): {
  ref: RefObject<T | null>;
  width: number;
  onLayout: (event: LayoutChangeEvent) => void;
  measureProps: {
    ref: RefObject<T | null>;
    onLayout: (event: LayoutChangeEvent) => void;
  };
} {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
  }, []);
  const measureProps = useMemo(() => ({ ref, onLayout }), [onLayout]);
  return { ref, width, onLayout, measureProps };
}
