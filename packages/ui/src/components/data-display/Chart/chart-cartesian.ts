import type { ChartDataPoint, ChartSeries } from './Chart.types';
import { CARTESIAN } from './Chart.metrics';
import { categoryValues } from './chart-axis.base';
import { areaPath, barPath, linePath, runsOf, type ChartPoint, type ChartPoints } from './chart-paths';
import { valueDomain } from './chart-scale';

/**
 * WHERE EVERYTHING OF A CARTESIAN CHART GOES, in px: the plot, both axes, the
 * grid and each series' path. The rules and the numbers are recharts' (the web
 * draws with it), held by a test to the coordinates measured in the web chart.
 * It draws nothing and knows no renderer.
 */

export type CartesianKind = 'line' | 'bar' | 'area' | 'composed';
export type SeriesKind = 'line' | 'bar' | 'area';

export interface CartesianInput {
  kind: CartesianKind;
  data: readonly ChartDataPoint[];
  series: readonly ChartSeries[];
  xAxisKey: string;
  stacked: boolean;
  curved: boolean;
  allowDecimals: boolean;
  width: number;
  height: number;
  /** What stands around the plot and its value axis: margins, the category axis' strip, the legend. */
  inset: { top: number; right: number; bottom: number; left: number };
  tickMargin: number;
  /** Height of a tick label's line, which thins the value axis of a low chart. */
  tickLine: number;
  /**
   * The size of a label in the grid's own thinning, over its size on the axis:
   * recharts measures the grid's at the page's text size, whatever the chart's.
   */
  gridText: number;
  /** The categories to label, or `undefined` for as many as fit. */
  categoryTicks: ReadonlyArray<string | number> | undefined;
  formatCategory: (value: unknown) => string;
  formatValue: (value: number) => string;
  measure: (text: string) => number;
  /** The value axis' name, which takes its own strip beside the ticks. */
  valueLabel?: string;
  /** Where the plot starts at the soonest: a value axis of a fixed width. */
  plotFrom?: number;
  /** Gives each category a band, as bars have, and its mark the band's middle. */
  banded?: boolean;
  bar: { radius: number; maxSize: number };
}

export interface AxisTick {
  /** Where its value is: the mark and the grid line. */
  at: number;
  /** Where its text is centred: moved in when it would leave the chart. */
  textAt: number;
  text: string;
}

export interface CartesianMark {
  kind: SeriesKind;
  series: ChartSeries;
  /** Position in `series`: its colour's place in the palette. */
  index: number;
  /** The line, or an area's upper edge. */
  line: string;
  /** What is filled: the area, or every bar. */
  fill: string;
  points: ChartPoint[];
  /** The same points by row, `null` where a row has none. */
  byRow: ChartPoints;
}

export interface CartesianLayout {
  /** The plot's corners: `x0`, `y0` at the top left. */
  plot: { x0: number; y0: number; x1: number; y1: number };
  /** Null when no row has a value: there is nothing to name on the axis. */
  valueAxis: AxisTick[] | null;
  categoryAxis: AxisTick[];
  /** Where a bar grows from. */
  baseline: number;
  grid: { horizontal: number[]; vertical: number[] };
  marks: CartesianMark[];
  /** Each row's place along the category axis, `null` for a row with no category. */
  rows: Array<number | null>;
  /** The room one category has. */
  band: number;
}

/** A cell as a number; `null` for one that holds none. */
export function numberOf(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export const seriesKind = (kind: CartesianKind, series: ChartSeries): SeriesKind =>
  kind === 'composed' ? (series.type ?? 'line') : kind;

/** From where to where a series goes at each row; `null` where it has no value. */
type Span = readonly [from: number, to: number] | null;

/** Each series' spans. Only a bar or an area chart stacks; a composed one never does. */
function spansOf(input: CartesianInput): { stacked: boolean; spans: Span[][] } {
  const stacked = input.stacked && (input.kind === 'bar' || input.kind === 'area');
  const tops = input.data.map(() => 0);
  const spans = input.series.map((series) =>
    input.data.map((row, index): Span => {
      const value = numberOf(row[series.dataKey]);
      if (value === null) return null;
      if (!stacked) return [0, value];
      const from = tops[index] ?? 0;
      tops[index] = from + value;
      return [from, from + value];
    }),
  );
  return { stacked, spans };
}

interface CategoryScale {
  rows: Array<number | null>;
  /** The room one category has; bars share it. */
  band: number;
}

/** Bars need a band per category; without one the first and last points touch the plot's edges. */
function categoryScale(input: CartesianInput, left: number, right: number, banded: boolean): CategoryScale {
  const values = categoryValues(input.data, input.xAxisKey);
  // A repeated category is placed by its row: two "Seg" are two places.
  const repeated = new Set(values).size !== values.length;
  const count = repeated ? input.data.length : values.length;
  const width = right - left;
  const band = width / Math.max(count, 1);
  const place = (index: number): number => {
    if (banded || count < 2) return left + band * (index + 0.5);
    return left + (width * index) / (count - 1);
  };
  let next = 0;
  const rows = input.data.map((row, index) => {
    const value = row[input.xAxisKey];
    if (value === null || value === undefined) return null;
    const position = repeated ? index : next;
    next += 1;
    return place(position);
  });
  return { rows, band };
}

interface TickCandidate {
  at: number;
  text: string;
  /** How far it runs along its axis. */
  extent: number;
}

const uniqueOf = (values: readonly number[]): number[] => [...new Set(values)];

/** Which way an axis runs: 1 along its pixels, -1 against them. */
const directionOf = ([first, second]: readonly TickCandidate[]): 1 | -1 => (first && second && second.at < first.at ? -1 : 1);

/** Drops the labels that would touch, walking from the last one, which is always kept. */
function thinTicks(candidates: readonly TickCandidate[], length: number): AxisTick[] {
  const sign = directionOf(candidates);
  const start = sign === 1 ? 0 : length;
  let end = sign === 1 ? length : 0;
  const kept: AxisTick[] = [];
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const tick = candidates[index];
    if (!tick) continue;
    const half = tick.extent / 2;
    const over = index === candidates.length - 1 ? Math.max(0, sign * (tick.at + sign * half - end)) : 0;
    const textAt = tick.at - sign * over;
    if (sign * (textAt - sign * half - start) < 0 || sign * (textAt + sign * half - end) > 0) continue;
    kept.push({ at: tick.at, textAt, text: tick.text });
    end = textAt - sign * (half + CARTESIAN.tickGap);
  }
  return kept.reverse();
}

/** Two thinnings of one axis: the labels, and the lines the grid draws from it. */
interface Thinned {
  labels: AxisTick[];
  lines: number[];
}

function thinBoth(candidates: readonly TickCandidate[], length: number, gridText: number, edges: readonly number[]): Thinned {
  const lines = thinTicks(candidates.map((tick) => ({ ...tick, extent: tick.extent * gridText })), length);
  return { labels: thinTicks(candidates, length), lines: uniqueOf([...lines.map((tick) => tick.at), ...edges]) };
}

function categoryTicks(input: CartesianInput, rows: ReadonlyArray<number | null>): TickCandidate[] {
  const wanted = input.categoryTicks ? new Set(input.categoryTicks) : null;
  return rows.flatMap((at, index) => {
    const value = input.data[index]?.[input.xAxisKey];
    if (at === null || value === null || value === undefined || (wanted && !wanted.has(value))) return [];
    const text = input.formatCategory(value);
    return [{ at, text, extent: input.measure(text) }];
  });
}

interface BarSlot {
  start: number;
  thickness: number;
}

/** Where the bars of one category stand in its band: `count` of them, side by side. */
export function barSlots(band: number, count: number, maxSize: number): BarSlot[] {
  const padding = band * CARTESIAN.bandPadding;
  const room = band - 2 * padding;
  const gap = room - (count - 1) * CARTESIAN.barGap <= 0 ? 0 : CARTESIAN.barGap;
  const share = (room - (count - 1) * gap) / count;
  const slot = share > 1 ? Math.round(share) : share;
  const thickness = Math.min(slot, maxSize);
  return Array.from({ length: count }, (_, index) => ({
    start: padding + (slot + gap) * index + (slot - thickness) / 2,
    thickness,
  }));
}

/** The value axis' width: its widest label, the mark and the space between, and its name's strip. */
function valueAxisWidth(input: CartesianInput, labels: readonly string[]): number {
  const name = input.valueLabel ? input.measure(input.valueLabel) + CARTESIAN.axisLabelGap : 0;
  if (labels.length === 0) return Math.round(name);
  const widest = labels.reduce((most, label) => Math.max(most, input.measure(label)), 0);
  return Math.round(widest + CARTESIAN.tickSize + input.tickMargin + name);
}

type PlotBox = CartesianLayout['plot'];

const plotOf = (input: CartesianInput, labels: readonly string[]): PlotBox => ({
  x0: Math.max(input.inset.left + valueAxisWidth(input, labels), input.plotFrom ?? 0),
  y0: input.inset.top,
  x1: input.width - input.inset.right,
  y1: input.height - input.inset.bottom,
});

/** Whether anything is left to draw in, once the axes took their room. */
export const plotFits = (plot: PlotBox): boolean => plot.x1 > plot.x0 && plot.y1 > plot.y0;

export function cartesianLayout(input: CartesianInput): CartesianLayout {
  const { stacked, spans } = spansOf(input);
  // A stack also counts where each part starts; a lone series only what it reaches.
  const reached = spans.flat().flatMap((span) => (span ? span.slice(stacked ? 0 : 1) : []));
  const domain = valueDomain(reached, CARTESIAN.valueTicks, input.allowDecimals);
  const labels = (domain?.ticks ?? []).map(input.formatValue);
  const plot = plotOf(input, labels);
  const kinds = input.series.map((series) => seriesKind(input.kind, series));
  const { rows, band } = categoryScale(input, plot.x0, plot.x1, input.banded ?? kinds.includes('bar'));
  if (!plotFits(plot)) {
    const grid = { horizontal: [], vertical: [] };
    return { plot, valueAxis: null, categoryAxis: [], baseline: plot.y1, grid, marks: [], rows, band };
  }
  const categories = thinBoth(categoryTicks(input, rows), input.width, input.gridText, [plot.x0, plot.x1]);
  const categoryAxis = categories.labels;
  if (!domain) {
    const grid = { horizontal: [plot.y0, plot.y1], vertical: categories.lines };
    return { plot, valueAxis: null, categoryAxis, baseline: plot.y1, grid, marks: [], rows, band };
  }

  const y = (value: number): number =>
    plot.y1 - ((value - domain.min) / (domain.max - domain.min)) * (plot.y1 - plot.y0);
  // An all-negative chart hangs from the top of its plot, where zero would be.
  const zero = Math.min(Math.max(0, domain.min), domain.max);
  const floor = (span: readonly [number, number]): number => y(stacked ? span[0] : zero);
  const barSeries = kinds.flatMap((kind, index) => (kind === 'bar' ? [index] : []));
  const slots = barSlots(band, stacked ? 1 : Math.max(barSeries.length, 1), input.bar.maxSize);

  const pointsOf = (row: Span[], value: (span: readonly [number, number]) => number): ChartPoints =>
    row.map((span, index) => {
      const x = rows[index] ?? null;
      return span && x !== null ? { x, y: value(span) } : null;
    });

  const barsOf = (index: number): string => {
    const slot = slots[stacked ? 0 : barSeries.indexOf(index)];
    if (!slot) return '';
    return (spans[index] ?? [])
      .map((span, row) => {
        const centre = rows[row] ?? null;
        if (!span || centre === null) return '';
        const top = y(span[1]);
        const height = floor(span) - top;
        return height === 0 ? '' : barPath(centre - band / 2 + slot.start, top, slot.thickness, height, input.bar.radius);
      })
      .join('');
  };

  const marks = input.series.map((series, index): CartesianMark => {
    const kind = kinds[index] ?? 'line';
    const row = spans[index] ?? [];
    const points = pointsOf(row, (span) => y(span[1]));
    const fills = {
      line: () => '',
      area: () => areaPath(points, pointsOf(row, floor), input.curved),
      bar: () => barsOf(index),
    };
    return {
      kind,
      series,
      index,
      line: kind === 'bar' ? '' : linePath(points, input.curved),
      fill: fills[kind](),
      points: runsOf(points).flat(),
      byRow: points,
    };
  });

  const values = thinBoth(
    domain.ticks.map((value, index) => ({ at: y(value), text: labels[index] ?? '', extent: input.tickLine })),
    input.height,
    input.gridText,
    [plot.y0, plot.y1],
  );
  const grid = { horizontal: values.lines, vertical: categories.lines };
  return { plot, valueAxis: values.labels, categoryAxis, baseline: y(zero), grid, marks, rows, band };
}
