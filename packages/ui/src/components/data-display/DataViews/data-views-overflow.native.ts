import type { LayoutChangeEvent, View } from "react-native";
import { useWindowDimensions } from "react-native";
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";

import { useUiTheme } from "../../../provider/use-ui-theme.native";
import { useMeasuredWidth } from "../../utility/Overflow/overflow.native";
import type { OverflowField, OverflowLayout } from "./data-views-overflow.base";
import { restKey, useOverflowArrangement, type DrawnControls, type DrawnRest } from "./data-views-overflow.core";
import { isSearchOpen, type SearchOpenState } from "./data-views-search-open";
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
export interface OverflowSplit<T extends Record<string, unknown>> extends OverflowLayout<T>, SearchOpenState {
  measureProps: MeasureProps;
  /**
   * For the row's LEADING STRIP (the scrolling search + filters group): what
   * the row drew beside it is the row's width minus the strip's, and the
   * ladder prices that drawn width rather than its estimate (`DrawnRest`).
   */
  stripMeasureProps: MeasureProps;
  /**
   * The leading strip's measured width, `0` until measured. The strip
   * scrolls, so the search takeover is held to it: unbounded, the field drew
   * at its own width and its left edge, borders and ✕ were scrolled out of
   * the strip at 390 and 320 (FUT-9141 review, F12).
   */
  stripWidth?: number;
  /**
   * For the keyword box: the strip scrolls, so the box never shrinks toward
   * the web's floor and draws at its own width, which the ladder prices. The
   * resting box files it under `DrawnFurniture.search`, the box opened from the
   * magnifier under `DrawnFurniture.openSearch`, never one for the other.
   */
  searchMeasureProps: MeasureProps;
  /**
   * For the "N de N" counter's text, drawn or (with rung 5 taken) measured
   * unseen: a press changes what it reads, and a counter rung drawn with the
   * old reading is priced at the new one (`useDrawnRest`).
   */
  counterMeasureProps: MeasureProps;
  /**
   * For the controls after the box (the filters kept, "Mais", "Limpar"): their
   * drawn width is filed under the split's `controlsKey`, and the open box's
   * counter rung is asked with it (`DrawnFurniture.controls`). Optional: a
   * split built by hand carries none, and the estimate stands.
   */
  controlsMeasureProps?: MeasureProps;
}

/** A layout measure to spread on one view. */
export interface MeasureProps {
  ref: RefObject<View | null>;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** The bar's two widths as its layout events last reported them, and the rung on screen at the last one. */
interface Measured {
  row: number;
  strip: number;
  key: string;
}

/** The counter's text as last measured, and what it measured when each counter rung was drawn. */
interface CounterWidths {
  now: number;
  at: Readonly<Record<string, number>>;
}

/** The views whose layout events the ladder files. */
type MeasuredView = "row" | "strip" | "counter";

/** A width a measurer has read, or absent until it has drawn. */
function drawnWidth(width: number): number | undefined {
  return width === 0 ? undefined : width;
}

/** A rung drawn with the counter reads its width at the counter's reading now. */
function atCounterNow(drawn: DrawnRest, counter: CounterWidths): DrawnRest {
  const priced = { ...drawn };
  for (const [key, at] of Object.entries(counter.at)) {
    const rest = drawn[key];
    if (rest !== undefined && at > 0 && counter.now > 0) priced[key] = rest + counter.now - at;
  }
  return priced;
}

/**
 * What the bar drew outside its strip, per rung (`restKey`), recorded as it
 * draws. A width is filed under the rung that was ON SCREEN when its layout
 * event came, and only when a width moved: the render that takes a new rung
 * still holds the old rung's widths, and filing those under the new rung
 * priced it with what the old one drew. At 390 px that told the ladder a
 * pressed quick chip had no room once the counter hid, so the chip shed into
 * "Mais", came back and shed again for as long as the two stale entries kept
 * overwriting each other (FUT-9055). A rung whose drawing moves nothing leaves
 * no event and stays at its estimate.
 *
 * The rung is read IN the event, with the widths it reports, and filed there.
 * Read later, by a passive effect, it was whatever the last event had stamped:
 * react-native-web delivers a layout in a `setTimeout` and React flushes a
 * default-lane commit's effects in a later task, so the strip's event for a
 * new rung could land in between, and the effect filed the previous event's
 * widths under that newer rung (FUT-9078).
 *
 * A rung drawn with the counter is priced at what the counter reads NOW. A
 * press changes the reading ("20 de 20" to "13 de 20", 3 px narrower) in the
 * same render that may take rung 5 and hide it, so the counter rung kept the
 * old reading's width: at 668 px that priced the chip with "Limpar" and the
 * counter 3 px over a bar they fit, and the press hid both (FUT-9078). Hidden,
 * the counter is still measured, unseen (`counterMeasureProps`).
 */
function useDrawnRest(onScreen: RefObject<string>): {
  drawn: DrawnRest;
  /** File the width one view's layout event reported, under the rung on screen as it came. */
  note: (view: MeasuredView, width: number) => void;
} {
  const [drawn, setDrawn] = useState<DrawnRest>({});
  const [counter, setCounter] = useState<CounterWidths>({ now: 0, at: {} });
  const last = useRef<Measured>({ row: 0, strip: 0, key: onScreen.current });
  const reading = useRef({ width: 0, shown: true });
  const noteCounter = useCallback(
    (width: number) => {
      const key = onScreen.current;
      const shown = !key.endsWith("|no-counter");
      const before = reading.current;
      if (before.width === width && before.shown === shown) return;
      reading.current = { width, shown };
      // A counter that changed while on screen re-drew its rung with it; one just shown is not drawn yet.
      setCounter((c) => ({ now: width, at: shown && before.shown ? { ...c.at, [key]: width } : c.at }));
    },
    [onScreen],
  );
  const note = useCallback(
    (view: MeasuredView, width: number) => {
      if (view === "counter") {
        noteCounter(width);
        return;
      }
      if (last.current[view] === width) return;
      const now = { ...last.current, [view]: width, key: onScreen.current };
      last.current = now;
      if (now.row === 0 || now.strip === 0) return;
      const rest = now.row - now.strip;
      setDrawn((map) => (map[now.key] === rest ? map : { ...map, [now.key]: rest }));
      if (now.key.endsWith("|no-counter")) return;
      setCounter((c) => ({ ...c, at: { ...c.at, [now.key]: reading.current.width } }));
    },
    [onScreen, noteCounter],
  );
  return { drawn: useMemo(() => atCounterNow(drawn, counter), [drawn, counter]), note };
}

/** `measure`'s props, with its layout event also filed by `note` for `view`. */
function noted(measure: MeasureProps, view: MeasuredView, note: (view: MeasuredView, width: number) => void): MeasureProps {
  return {
    ref: measure.ref,
    onLayout: (event) => {
      note(view, event.nativeEvent.layout.width);
      measure.onLayout(event);
    },
  };
}

/**
 * What the controls after the box drew, filed under the controls ON SCREEN as
 * the layout event came (`OverflowLayout.controlsKey`), read in the event as
 * `useDrawnRest` reads its rung, so a width is never filed under controls it
 * was not drawn with.
 */
function useDrawnControls(onScreen: RefObject<string | undefined>): {
  controls: DrawnControls;
  onLayout: (event: LayoutChangeEvent) => void;
} {
  const [controls, setControls] = useState<DrawnControls>({});
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const key = onScreen.current;
      const width = event.nativeEvent.layout.width;
      if (key === undefined || width === 0) return;
      setControls((map) => (map[key] === width ? map : { ...map, [key]: width }));
    },
    [onScreen],
  );
  return { controls, onLayout };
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
  /** A search keyword is committed, so "Limpar" is on the bar — see `splitFilters`. */
  searchApplied = false,
): OverflowSplit<T> {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const { width, measureProps } = useMeasuredWidth<View>();
  const strip = useMeasuredWidth<View>();
  const restingBox = useMeasuredWidth<View>();
  const openBox = useMeasuredWidth<View>();
  const counterText = useMeasuredWidth<View>();
  // The rung the last commit drew: a layout event files its width under it.
  const onScreen = useRef(restKey({ compactControls: false, counterHidden: false }));
  const { drawn: drawnRest, note } = useDrawnRest(onScreen);
  // The controls the last commit drew: their layout event files its width under them.
  const controlsOnScreen = useRef<string | undefined>(undefined);
  const controlsView = useRef<View | null>(null);
  const drawnControls = useDrawnControls(controlsOnScreen);
  // Owned here, not by the bar: the ladder prices an open box (`SearchOpenState`).
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const open = isSearchOpen({ searchOpen, searchFocused });
  const layout = useOverflowArrangement(all, pills, ranges, {
    measured: width,
    scale: fontScale * theme.density.factor,
    frozen,
    hasExport,
    showCounter,
    searchApplied,
    searchOpen: open,
    drawn: {
      rest: drawnRest,
      search: drawnWidth(restingBox.width),
      openSearch: drawnWidth(openBox.width),
      controls: drawnControls.controls,
    },
  });
  // The box the bar draws now: an open one (opened or focused) on the collapsed rung is the `fill` box.
  const searchBox = layout.searchCollapsed && open ? openBox : restingBox;
  // The rung the bar is drawn at, so its strip's next width is filed under it.
  const drawnKey = restKey(layout);
  const { controlsKey } = layout;
  useLayoutEffect(() => {
    onScreen.current = drawnKey;
    controlsOnScreen.current = controlsKey;
  }, [drawnKey, controlsKey]);
  const controlsProps = useMemo(
    () => ({ ref: controlsView, onLayout: drawnControls.onLayout }),
    [drawnControls.onLayout],
  );
  const rowProps = useMemo(() => noted(measureProps, "row", note), [measureProps, note]);
  const stripProps = useMemo(() => noted(strip.measureProps, "strip", note), [strip.measureProps, note]);
  const counterProps = useMemo(() => noted(counterText.measureProps, "counter", note), [counterText.measureProps, note]);
  return {
    ...layout,
    searchOpen,
    onSearchOpenChange: setSearchOpen,
    searchFocused,
    onSearchFocusChange: setSearchFocused,
    measureProps: rowProps,
    stripMeasureProps: stripProps,
    stripWidth: strip.width,
    searchMeasureProps: searchBox.measureProps,
    counterMeasureProps: counterProps,
    controlsMeasureProps: controlsProps,
  };
}
