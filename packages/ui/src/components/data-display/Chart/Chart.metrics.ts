import type { ChartProps, ChartSeries } from './Chart.types';
import type { PartPaint } from '../../../tokens/page-around';

/**
 * THE CHART'S NUMBERS, IN DESIGN PX, for both renderers: the web draws them
 * through its type scale, a device through the reader's font scale.
 */

/** One size step: the plot's height, its type size and its tick margin. */
interface SizePreset {
  heightPx: number;
  fontPx: number;
  tickMarginPx: number;
}

const SIZE_PRESETS: Record<NonNullable<ChartProps['size']>, SizePreset> = {
  xs: { heightPx: 200, fontPx: 12, tickMarginPx: 10 },
  sm: { heightPx: 300, fontPx: 14, tickMarginPx: 12 },
  md: { heightPx: 400, fontPx: 16, tickMarginPx: 14 },
  lg: { heightPx: 500, fontPx: 18, tickMarginPx: 16 },
  xl: { heightPx: 600, fontPx: 20, tickMarginPx: 18 },
};

export const presetOf = (size: ChartProps['size']): SizePreset => SIZE_PRESETS[size ?? 'md'] ?? SIZE_PRESETS.md;

/** The plot's height in design px: the explicit `height`, else the size's preset. */
export const plotHeightPx = (size: ChartProps['size'], height?: number): number =>
  height ?? presetOf(size).heightPx;

/**
 * The chart types whose value axis sizes itself to its widest tick
 * (`width="auto"`, `cartesianAxes`). Their left margin is only room for a
 * rotated axis TITLE; without one it was 20px of nothing beside the ticks,
 * taken out of the plot on a phone. Pie, radar and scatter keep it: a pie is
 * centred between both margins, and scatter's axis is still fixed-width.
 */
const AUTO_WIDTH_VALUE_AXIS: ReadonlySet<NonNullable<ChartProps['type']>> = new Set([
  'line',
  'bar',
  'area',
  'composed',
]);

/** The space around the plot, by side: the caller's own where it gives one. */
export function chartMargin(props: Pick<ChartProps, 'type' | 'yAxisLabel' | 'margin'>): Required<NonNullable<ChartProps['margin']>> {
  const autoWidthAxis = AUTO_WIDTH_VALUE_AXIS.has(props.type ?? 'line');
  return {
    top: 20,
    right: 30,
    bottom: 20,
    left: autoWidthAxis && !props.yAxisLabel ? 0 : 20,
    ...props.margin,
  };
}

/** How long the drawing-in takes, in ms: none when the caller turns it off. */
export const chartAnimationMs = (props: Pick<ChartProps, 'animate' | 'animationDuration'>): number =>
  (props.animate ?? true) ? (props.animationDuration ?? 1500) : 0;

/** Explicit series, or one series per non-axis key found in the first row. */
export function resolveSeries(
  data: ChartProps['data'],
  series: ChartSeries[] | undefined,
  xAxisKey: string,
  palette: string[],
): ChartSeries[] {
  if (series) return series;
  if (data.length === 0) return [];
  return Object.keys(data[0] ?? {})
    .filter((key) => key !== xAxisKey)
    .map((key, index) => ({
      dataKey: key,
      name: key,
      color: palette[index % palette.length],
    }));
}

/** Bars in design px: the corner radius and the thickness cap, unless the caller says otherwise. */
export const barDesignPx = (props: Pick<ChartProps, 'barRadius' | 'maxBarWidth' | 'stacked'>): { radius: number; maxSize: number } => ({
  // A stacked segment rounded on its top corners tears a notch out of the
  // segment above it, so stacks stay square.
  radius: props.stacked ? 0 : (props.barRadius ?? 3),
  maxSize: props.maxBarWidth ?? 38,
});

/** Recharts' own numbers, which the web chart leaves as they are. */
export const CARTESIAN = {
  /** Length of a tick mark. */
  tickSize: 6,
  /** Ticks asked of the value axis. */
  valueTicks: 5,
  /** Space kept between two tick labels. */
  tickGap: 5,
  /** Space between the value axis' name and its ticks. */
  axisLabelGap: 5,
  /** Share of a category's band left empty at each side of its bars. */
  bandPadding: 0.1,
  /** Space between two bars of one category. */
  barGap: 4,
} as const;

/** A pie's numbers: recharts' own, but for the share of the height. */
export const PIE = {
  /** The pie's radius is the plot's height over this. */
  heightOverRadius: 3,
  /** Space recharts keeps around a chart that names no margin. */
  margin: 5,
  /** Length of the line from a slice to its value. */
  labelLine: 20,
  /** The centre's label and value, over the chart's type size. */
  centreLabelEm: 0.875,
  centreValueEm: 1.5,
  /** The width the centre has over the hole's radius: across it a little over the middle, where two lines stand. */
  holeWidth: 1.7,
  /** The centre is written smaller to fit, down to this share of its size; below it, it is cut short instead. */
  centreLeastShare: 0.5,
} as const;

/** A radar's numbers, recharts' own. */
export const RADAR = {
  /** The circle's share of the plot's shorter side. */
  share: 0.8,
  valueTicks: 5,
  /** From the circle to a name. */
  nameGap: 8,
  /** From a name's point to the middle of its text, in em, over and under the circle. */
  aboveEm: 0.3415,
  belowEm: 0.3685,
} as const;

/** A scatter's numbers: recharts' own, and a finger's reach. */
export const SCATTER = {
  /** The value axis' fixed width. */
  axisWidth: 60,
  /** A dot of 64 square px, d3's symbol size. */
  dotRadius: Math.sqrt(64 / Math.PI),
  /** How far from a dot a press still means it: half of a 44 px target. */
  reach: 22,
} as const;

/** The tooltip's numbers: recharts' offset, and the web content's look (`theme.spacing` units and px). */
export const TOOLTIP = {
  offset: 10,
  acrossUnits: 1.5,
  downUnits: 1,
  gapUnits: 1,
  labelGapUnits: 0.5,
  swatch: 10,
  swatchRadius: 2,
  /** A pressed row's points: the ring's width, and the radius with a line chart's own larger one. */
  dotRing: 2,
  dotRadius: 4,
  lineDotRadius: 8,
} as const;

/** What the chart paints under its words where that is no paper: a see-through look leaves them on what lies around. */
export const chartPaint = ({ variant, glass, gradient }: Pick<ChartProps, 'variant' | 'glass' | 'gradient'>): PartPaint => ({
  off: variant === 'minimal' || Boolean(variant === 'glass' && glass) || Boolean(variant === 'gradient' && gradient),
});
