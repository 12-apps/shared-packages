import type { RefObject } from "react";
import type { LayoutChangeEvent, View } from "react-native";

import { useMeasure } from "../../layout/WidthQuery/useMeasure.native";

export { splitToFit, type FitRequest, type FitResult } from "./overflow.base";

/**
 * The native `useMeasuredWidth`: `useMeasure`'s width, `0` until the first
 * layout. React Native has no `ResizeObserver`: a view learns its width only
 * from its layout event, so the measured view MUST carry `onLayout` (or spread
 * `measureProps`). Without it `width` stays `0`, which the callers read as
 * "degrade nothing".
 *
 * `width` is the view's laid-out width (its border box), NOT the content width
 * the web hook reports: `onLayout` does not tell the padding. Give the measured
 * view no horizontal padding (pad its parent), or too many items stay inline.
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
  const { ref, width, onLayout, measureProps } = useMeasure<T>();
  return { ref, width: width ?? 0, onLayout, measureProps };
}
