import type { LayoutChangeEvent, View } from "react-native";
import { useWindowDimensions } from "react-native";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";

import { useUiTheme } from "../../../provider/use-ui-theme.native";
import { useMeasuredWidth } from "../../utility/Overflow/overflow.native";
import type { OverflowField, OverflowLayout } from "./data-views-overflow.base";
import { restKey, useOverflowArrangement, type DrawnRest } from "./data-views-overflow.core";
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
  measureProps: MeasureProps;
  /**
   * For the row's LEADING STRIP (the scrolling search + filters group): what
   * the row drew beside it is the row's width minus the strip's, and the
   * ladder prices that drawn width rather than its estimate (`DrawnRest`).
   */
  stripMeasureProps: MeasureProps;
  /**
   * For the resting keyword box: the strip scrolls, so the box never shrinks
   * toward the web's floor and draws at its own width, which the ladder prices
   * (`DrawnFurniture.search`).
   */
  searchMeasureProps: MeasureProps;
}

/** A layout measure to spread on one view. */
export interface MeasureProps {
  ref: RefObject<View | null>;
  onLayout: (event: LayoutChangeEvent) => void;
}

/**
 * What the bar drew outside its strip, per rung (`restKey`), recorded as it
 * draws. A width is filed under the rung that was ON SCREEN when its layout
 * event came (`measuredAt`, stamped by the event), and only when a width
 * moved: the render that takes a new rung still holds the old rung's widths,
 * and filing those under the new rung priced it with what the old one drew.
 * At 390 px that told the ladder a pressed quick chip had no room once the
 * counter hid, so the chip shed into "Mais", came back and shed again for as
 * long as the two stale entries kept overwriting each other (FUT-9055). A
 * rung whose drawing moves nothing leaves no event and stays at its estimate.
 */
function useDrawnRest(row: number, strip: number, measuredAt: RefObject<string>): DrawnRest {
  const [drawn, setDrawn] = useState<DrawnRest>({});
  useEffect(() => {
    if (row === 0 || strip === 0) return;
    const rest = row - strip;
    const key = measuredAt.current;
    setDrawn((now) => (now[key] === rest ? now : { ...now, [key]: rest }));
  }, [row, strip, measuredAt]);
  return drawn;
}

/** `measure`'s props, with its layout event stamping `measuredAt` with the rung on screen first. */
function stamped(measure: MeasureProps, onScreen: RefObject<string>, measuredAt: RefObject<string>): MeasureProps {
  return {
    ref: measure.ref,
    onLayout: (event) => {
      measuredAt.current = onScreen.current;
      measure.onLayout(event);
    },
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
  const strip = useMeasuredWidth<View>();
  const searchBox = useMeasuredWidth<View>();
  // The rung the last commit drew, and the one on screen at the last layout event.
  const onScreen = useRef(restKey({ compactControls: false, counterHidden: false }));
  const measuredAt = useRef(onScreen.current);
  const drawnRest = useDrawnRest(width, strip.width, measuredAt);
  const layout = useOverflowArrangement(all, pills, ranges, {
    measured: width,
    scale: fontScale * theme.density.factor,
    frozen,
    hasExport,
    showCounter,
    drawn: { rest: drawnRest, search: searchBox.width === 0 ? undefined : searchBox.width },
  });
  // The rung the bar is drawn at, so its strip's next width is filed under it.
  const drawnKey = restKey(layout);
  useLayoutEffect(() => {
    onScreen.current = drawnKey;
  }, [drawnKey]);
  const rowProps = useMemo(() => stamped(measureProps, onScreen, measuredAt), [measureProps]);
  const stripProps = useMemo(() => stamped(strip.measureProps, onScreen, measuredAt), [strip.measureProps]);
  return {
    ...layout,
    measureProps: rowProps,
    stripMeasureProps: stripProps,
    searchMeasureProps: searchBox.measureProps,
  };
}
