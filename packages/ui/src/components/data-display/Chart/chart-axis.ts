import type { Theme } from '@mui/material/styles/index.js';

import type { ChartProps } from './Chart.types';
import { barDesignPx } from './Chart.metrics';
import { resolveCategoryLabels, type CategoryLabels } from './chart-axis.base';
import { remPx } from '../../../tokens/relative';

/**
 * Cartesian axis + bar geometry: the rules that keep a chart readable rather
 * than merely correct (FUT-391 visual pass).
 *
 * Three of them are pass/fail by looking at the rendered chart:
 *
 * - **No overlapping text.** The bottom value tick sits ON the x-axis line and
 *   the first category tick sits ON the y-axis line, so the two labels meet at
 *   the corner. Recharts' default `tickMargin` of 2 leaves the category label's
 *   cap height inside the value label's descender — a few px of overlap at
 *   every viewport. The margin has to clear the value label's box, which grows
 *   with the font, hence a per-size value ({@link SIZE_PRESETS}).
 * - **Skip every nth tick, always keep the last, truncate at ~12 chars.** With
 *   more categories than fit, Recharts thins them only when it can measure text
 *   (never server-side, where `getStringSize` returns 0 and every label renders
 *   on top of its neighbour). Thinning here is deterministic and viewport-free.
 * - **Bars rounded, capped, never touching the frame.** A two-category bar
 *   chart in a wide card draws 150px slabs flush against the axis; the cap is
 *   what turns them back into bars.
 */

export { categoryValues, selectCategoryTicks, truncateTickLabel } from './chart-axis.base';

/** Resolved geometry for the shared cartesian axes. */
export interface CartesianAxisConfig extends CategoryLabels {
  /** Gap between an axis line and its tick labels, px. */
  tickMargin: number;
}

export function resolveAxisConfig(props: ChartProps, tickMargin: number): CartesianAxisConfig {
  return { tickMargin, ...resolveCategoryLabels(props) };
}

/** Resolved geometry for bar series. */
export interface BarGeometry {
  /** Per-corner radius in rendered px, top corners only; `0` for stacked segments. */
  radius: number | [number, number, number, number];
  /** Cap on a bar's thickness in rendered px — also what keeps bars off the frame. */
  maxBarSize: number;
}

/**
 * The bar geometry Recharts takes as px numbers, from design px through the
 * type scale: a 3px corner and a 38px thickness cap unless the caller says
 * otherwise.
 */
export function resolveBarGeometry(props: ChartProps, theme: Theme): BarGeometry {
  const design = barDesignPx(props);
  const radius = remPx(theme, design.radius);
  return {
    radius: props.stacked ? 0 : [radius, radius, 0, 0],
    maxBarSize: remPx(theme, design.maxSize),
  };
}
