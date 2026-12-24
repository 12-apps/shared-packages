import type { LayoutChangeEvent, View } from "react-native";
import { useWindowDimensions } from "react-native";
import type { RefObject } from "react";

import { useUiTheme } from "../../../provider/use-ui-theme.native";
import { useMeasuredWidth } from "../../utility/Overflow/overflow.native";
import type { OverflowField, OverflowLayout } from "./data-views-overflow.base";
import { useOverflowArrangement } from "./data-views-overflow.core";
import type { RangeValue } from "./data-views-types";

export type { OverflowField, OverflowLayout } from "./data-views-overflow.base";
export { isQuickActive, toOverflowFields } from "./data-views-overflow-fields";

/**
 * What the native bar renders inline, and what goes behind "Mais".
 *
 * The web split carries a `barRef` for its ResizeObserver; React Native learns
 * a view's width only from its layout event, so the native split carries
 * `measureProps` (`ref` + `onLayout`) for the bar row to spread instead. The
 * measured row must have no horizontal padding: `onLayout` reports the border
 * box (see `useMeasuredWidth`, `utility/Overflow`).
 */
export interface OverflowSplit<T extends Record<string, unknown>> extends OverflowLayout<T> {
  measureProps: {
    ref: RefObject<View | null>;
    onLayout: (event: LayoutChangeEvent) => void;
  };
}

/**
 * The native `useFilterOverflow`: the same ladder as the web hook
 * (`useOverflowArrangement`, `data-views-overflow.core`), measured against the
 * bar's laid-out width and priced at the native type scale.
 *
 * The web prices controls in `remPx(theme, 1)` because its text follows the
 * root font size. Native text follows the system font scale times the theme's
 * density, the same factor every native DataViews control draws its type with
 * (ScheduleGrid's `fontScale * theme.density.factor`), so that product is the
 * scale here: with the system text enlarged, every control costs more and
 * sheds into "Mais" sooner, as it does on the web at a larger root font.
 */
export function useFilterOverflow<T extends Record<string, unknown>>(
  all: OverflowField<T>[],
  pills: Record<string, string[]>,
  ranges: Record<string, RangeValue>,
  /** A filter control is open: hold the current answer until it closes (see the web hook). */
  frozen = false,
  /** Whether "Exportar" is on the bar — see `rightClusterCost`. */
  hasExport = true,
  /** Whether the "N de N" counter is on the bar — see `computeSplit`. */
  showCounter = true,
): OverflowSplit<T> {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const { width, measureProps } = useMeasuredWidth<View>();
  const layout = useOverflowArrangement(all, pills, ranges, {
    measured: width,
    scale: fontScale * theme.density.factor,
    frozen,
    hasExport,
    showCounter,
  });
  return { ...layout, measureProps };
}
