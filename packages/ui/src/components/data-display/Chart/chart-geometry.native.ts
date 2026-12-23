import { barDesignPx, CARTESIAN, chartMargin } from './Chart.metrics';
import type { ChartProps, ChartSeries } from './Chart.types.native';
import { AXIS_STRIP } from './ChartAxes.native';
import type { ChartPlotProps } from './ChartFrame.native';
import { resolveCategoryLabels } from './chart-axis.base';
import { cartesianLayout, type CartesianInput, type CartesianKind } from './chart-cartesian';
import type { ChartText } from './chart-text.native';

/** recharts measures the grid's own labels at the page's type size. */
const PAGE_FONT_PX = 16;

/** The chart's margins in px as drawn. */
export function drawnMargin(chart: ChartProps, fontScale: number): ReturnType<typeof chartMargin> {
  const margin = chartMargin(chart);
  const side = (px: number | undefined): number => (px || 0) * fontScale;
  return { top: side(margin.top), right: side(margin.right), bottom: side(margin.bottom), left: side(margin.left) };
}

/** What a type on a category and a value axis says of itself, on top of the chart's own props. */
interface CartesianShape extends Pick<CartesianInput, 'plotFrom' | 'banded'> {
  kind: CartesianKind;
  series: ChartSeries[];
  legendPx: number;
}

/** Where a chart with two axes puts everything, in px as drawn. */
export function useCartesian({ chart, width, height }: ChartPlotProps, text: ChartText, { legendPx, plotFrom, ...shape }: CartesianShape) {
  const { fontScale, line, tickMargin, measure } = text;
  const margin = drawnMargin(chart, fontScale);
  const inset = {
    ...margin,
    // An axis of a fixed width has the margin inside it.
    left: plotFrom === undefined ? margin.left : 0,
    // The category axis' name has a line of its own under the labels.
    bottom: margin.bottom + legendPx + AXIS_STRIP * fontScale + (chart.xAxisLabel ? line : 0),
  };
  const axis = resolveCategoryLabels(chart);
  const bar = barDesignPx(chart);
  const layout = cartesianLayout({
    ...shape,
    plotFrom,
    data: chart.data,
    xAxisKey: chart.xAxisKey ?? 'name',
    stacked: chart.stacked ?? false,
    curved: chart.curved ?? true,
    allowDecimals: chart.allowDecimalTicks !== false,
    width,
    height,
    inset,
    tickMargin,
    tickLine: line,
    gridText: PAGE_FONT_PX / text.fontPx,
    categoryTicks: axis.categoryTicks,
    formatCategory: axis.tickFormatter,
    formatValue: axisFormat(chart),
    measure,
    valueLabel: chart.yAxisLabel,
    bar: { radius: bar.radius * fontScale, maxSize: bar.maxSize * fontScale },
  });
  const nameWidth = chart.yAxisLabel ? Math.ceil(measure(chart.yAxisLabel)) + CARTESIAN.axisLabelGap : 0;
  const texts = { width, line, em: text.em, tickMargin, style: text.style, nameStrip: { left: inset.left, width: nameWidth } };
  return { layout, texts, margin: { left: inset.left, right: margin.right, bottom: margin.bottom } };
}

/** How a value axis writes its ticks. */
export const axisFormat = ({ axisValueFormatter, valueFormatter }: Pick<ChartProps, 'axisValueFormatter' | 'valueFormatter'>): ((value: number) => string) =>
  axisValueFormatter ?? valueFormatter ?? String;
