import { CARTESIAN, SCATTER, TOOLTIP } from './Chart.metrics';
import type { CartesianLayout } from './chart-cartesian';
import type { ChartPoint } from './chart-paths';

/**
 * WHERE A PRESS LANDS AND WHERE ITS TOOLTIP GOES, for every chart type. The
 * places are recharts': what the web shows under a pointer, a device shows for
 * a press at the same point.
 */

type Box = CartesianLayout['plot'];

interface ActiveDot extends ChartPoint {
  r: number;
  color: string;
}

export interface ChartTarget {
  /** Where a press counts. */
  press: Box;
  /** What the tooltip turns back at, as recharts' does. */
  frame: Box;
  /** The row under a point, `null` where there is none. */
  rowAt: (point: ChartPoint) => number | null;
  /** What the tooltip of a row stands beside; `null` for a row that is not drawn. */
  anchorOf: (row: number, pressed: ChartPoint) => ChartPoint | null;
  /** What marks the row behind the drawing: a line, or a band that holds its bars. */
  cursorOf: (row: number) => { d: string; filled: boolean } | null;
  /** The row's points, drawn over the rest. */
  dotsOf: (row: number) => ActiveDot[];
}

/** The place nearest to `x`, of those that have one. */
export function nearestRow(rows: ReadonlyArray<number | null>, x: number): number | null {
  return rows.reduce<number | null>((best, at, index) => {
    if (at === null) return best;
    const held = best === null ? null : (rows[best] ?? null);
    return held === null || Math.abs(at - x) < Math.abs(held - x) ? index : best;
  }, null);
}

/** A press on lines, bars and areas: the nearest category, whatever the height. */
export function cartesianTarget(layout: CartesianLayout, banded: boolean, dotsOf: ChartTarget['dotsOf']): ChartTarget {
  const { plot, rows, band } = layout;
  return {
    press: plot,
    frame: plot,
    rowAt: ({ x }) => nearestRow(rows, x),
    anchorOf: (row, { y }) => {
      const x = rows[row] ?? null;
      return x === null ? null : { x, y };
    },
    cursorOf: (row) => {
      const x = rows[row] ?? null;
      if (x === null) return null;
      if (banded) return { d: `M${x - band / 2},${plot.y0}h${band}V${plot.y1}h${-band}Z`, filled: true };
      return { d: `M${x},${plot.y0}V${plot.y1}`, filled: false };
    },
    dotsOf,
  };
}

/** A press on dots: the nearest one, within a finger's reach. */
export function scatterTarget({ plot }: CartesianLayout, dots: ReadonlyArray<ChartPoint | null>, room: { width: number; height: number }): ChartTarget {
  const at = (row: number): ChartPoint | null => dots[row] ?? null;
  return {
    // A dot on the plot's edge is pressed from both sides of it.
    press: {
      x0: Math.max(plot.x0 - SCATTER.reach, 0),
      y0: Math.max(plot.y0 - SCATTER.reach, 0),
      x1: Math.min(plot.x1 + SCATTER.reach, room.width),
      y1: Math.min(plot.y1 + CARTESIAN.tickSize, room.height),
    },
    frame: plot,
    rowAt: ({ x, y }) =>
      dots.reduce<{ row: number | null; far: number }>(
        (best, dot, row) => {
          const far = dot ? Math.hypot(dot.x - x, dot.y - y) : Infinity;
          return far < best.far ? { row, far } : best;
        },
        // `<` keeps the reach itself out, as any distance past it.
        { row: null, far: SCATTER.reach },
      ).row,
    anchorOf: at,
    cursorOf: (row) => {
      const dot = at(row);
      return dot && { d: `M${dot.x},${plot.y0}V${plot.y1}M${plot.x0},${dot.y}H${plot.x1}`, filled: false };
    },
    dotsOf: () => [],
  };
}

interface Size {
  width: number;
  height: number;
}

/** After the anchor, or before it where it would pass `end`: recharts' rule. Then inside the chart's own box, always. */
function along(anchor: number, size: number, [start, end]: readonly [number, number], room: number): number {
  const after = anchor + TOOLTIP.offset;
  const turned = after + size > end ? anchor - size - TOOLTIP.offset : after;
  return Math.max(Math.min(Math.max(turned, start), room - size), 0);
}

/** The tooltip's corner, in the chart's box. */
export const tooltipPlace = (anchor: ChartPoint, size: Size, frame: Box, room: Size): ChartPoint => ({
  x: along(anchor.x, size.width, [frame.x0, frame.x1], room.width),
  y: along(anchor.y, size.height, [frame.y0, frame.y1], room.height),
});
