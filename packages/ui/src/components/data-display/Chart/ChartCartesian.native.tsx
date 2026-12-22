import * as React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { barDesignPx, CARTESIAN, chartAnimationMs, chartMargin, presetOf, resolveSeries } from './Chart.metrics';
import type { ChartDataPoint, ChartProps, ChartSeries } from './Chart.types.native';
import { AXIS_STRIP, AxisLines, AxisTexts, ChartGrid } from './ChartAxes.native';
import { ChartLegendRow, legendRowPx } from './ChartLegendRow.native';
import { resolveCategoryLabels } from './chart-axis.base';
import { cartesianLayout, plotFits, seriesKind, type CartesianLayout, type CartesianMark, type SeriesKind } from './chart-cartesian';
import { chartPalette, RECHARTS_INK, TICK_LINE, tickStyle } from './chart-look.native';
import { Grow, Still, Uncover, useDrawIn } from './chart-motion.native';
import type { ChartPoint } from './chart-paths';
import { chartReading, seriesName } from './chart-reading.base';
import { useLastSettled, useTextWidths } from './chart-text.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** What `Chart` hands the drawing of any type: its own props and the box it has. */
export interface ChartPlotProps {
  chart: ChartProps;
  width: number;
  height: number;
  testID: string;
}

const DOT_RADIUS = 3;
/** recharts measures the grid's own labels at the page's type size. */
const PAGE_FONT_PX = 16;
const AREA_OPACITY = 0.6;
/** Areas behind bars behind lines, whatever order the series come in, as recharts stacks them. */
const LAYERS: readonly SeriesKind[] = ['area', 'bar', 'line'];

/** Every dot of a series as one path: a year of days is one view, not hundreds. */
const dotsPath = (points: readonly ChartPoint[]): string =>
  points.map(({ x, y }) => `M${x - DOT_RADIUS},${y}a3,3 0 1,0 6,0a3,3 0 1,0 -6,0`).join('');

interface MarkInk {
  stroke: string;
  fill: string;
}

/** A series' colours: a composed chart reads only `color`, as on the web. */
function markInk(composed: boolean, series: ChartSeries, kind: SeriesKind, turn: string): MarkInk {
  const stroke = series.color ?? turn;
  const fill = composed ? stroke : (series.fill ?? stroke);
  return kind === 'bar' ? { stroke: fill, fill } : { stroke, fill };
}

interface MarkProps {
  mark: CartesianMark;
  ink: MarkInk;
  composed: boolean;
}

/** An unset width is 1, as recharts has it, but for a line chart's own lines. */
const strokeWidthOf = ({ series, kind }: CartesianMark, composed: boolean): number =>
  series.strokeWidth ?? (kind === 'line' && !composed ? 2 : 1);

function LineMark({ mark, ink, composed }: MarkProps): React.JSX.Element {
  const width = strokeWidthOf(mark, composed);
  return <Path d={mark.line} fill="none" stroke={ink.stroke} strokeWidth={width} strokeDasharray={mark.series.strokeDasharray} />;
}

function AreaMark(props: MarkProps): React.JSX.Element {
  const { mark, ink } = props;
  return (
    <G>
      <Path d={mark.fill} fill={ink.fill} fillOpacity={mark.series.fillOpacity ?? AREA_OPACITY} />
      <LineMark {...props} />
    </G>
  );
}

function BarMark({ mark, ink, composed }: MarkProps): React.JSX.Element {
  return <Path d={mark.fill} fill={ink.fill} fillOpacity={composed ? mark.series.fillOpacity : undefined} />;
}

const MARKS: Record<SeriesKind, (props: MarkProps) => React.JSX.Element> = { line: LineMark, area: AreaMark, bar: BarMark };

/** A line's points, and an area's only when it has one row, so nothing to fill. */
const hasDots = ({ kind, series }: CartesianMark, composed: boolean, rows: number): boolean =>
  kind === 'line' ? composed || series.dot !== false : kind === 'area' && rows === 1;

/** The points over the axis lines and there from the first frame, as recharts has them. */
function DotsLayer({ layout, chart, inkOf, width, height }: SeriesLayersProps): React.JSX.Element | null {
  const composed = chart.type === 'composed';
  const marks = layout.marks.filter((mark) => hasDots(mark, composed, chart.data.length));
  if (marks.length === 0) return null;
  return (
    <Still>
      <Svg width={width} height={height}>
        {marks.map((mark) => {
          const { stroke, fill } = inkOf(mark);
          const area = mark.kind === 'area';
          return (
            <Path
              key={mark.index}
              d={dotsPath(mark.points)}
              fill={area ? fill : RECHARTS_INK.dot}
              fillOpacity={area ? (mark.series.fillOpacity ?? AREA_OPACITY) : undefined}
              stroke={stroke}
              strokeWidth={strokeWidthOf(mark, composed)}
            />
          );
        })}
      </Svg>
    </Still>
  );
}

interface SeriesLayersProps {
  layout: CartesianLayout;
  chart: ChartProps;
  inkOf: (mark: Pick<CartesianMark, 'series' | 'index' | 'kind'>) => MarkInk;
  width: number;
  height: number;
}

function SeriesLayers({ layout, chart, inkOf, width, height }: SeriesLayersProps): React.JSX.Element {
  const durationMs = chartAnimationMs(chart);
  const progress = useDrawIn(durationMs);
  const drawn = LAYERS.map((kind) => ({ kind, marks: layout.marks.filter((mark) => mark.kind === kind) }));
  const wrap = (kind: SeriesKind, svg: React.ReactNode): React.JSX.Element => {
    if (durationMs <= 0) return <Still>{svg}</Still>;
    if (kind === 'bar') return <Grow progress={progress} height={height} baseline={layout.baseline}>{svg}</Grow>;
    return <Uncover progress={progress} width={width}>{svg}</Uncover>;
  };
  return (
    <>
      {drawn
        .filter(({ marks }) => marks.length > 0)
        .map(({ kind, marks }) => (
          <React.Fragment key={kind}>
            {wrap(
              kind,
              <Svg width={width} height={height}>
                {marks.map((mark) => {
                  const Mark = MARKS[kind];
                  return <Mark key={mark.index} mark={mark} ink={inkOf(mark)} composed={chart.type === 'composed'} />;
                })}
              </Svg>,
            )}
          </React.Fragment>
        ))}
    </>
  );
}

/** The row whose category stands nearest to `x`. */
export function nearestRow(rows: CartesianLayout['rows'], x: number): number | null {
  return rows.reduce<number | null>((best, at, index) => {
    if (at === null) return best;
    const held = best === null ? null : (rows[best] ?? null);
    return held === null || Math.abs(at - x) < Math.abs(held - x) ? index : best;
  }, null);
}

/** The plot as one target. It takes no focus and has no name: a row cannot be told apart in it without sight. */
function PlotPress({ layout, data, onPick, testID }: { layout: CartesianLayout; data: ChartDataPoint[]; onPick: (row: ChartDataPoint) => void; testID: string }): React.JSX.Element {
  const { plot, rows } = layout;
  // Kept from the press' start: a browser's own click carries no `locationX`.
  const x = React.useRef(0);
  const pick = (): void => {
    const row = data[nearestRow(rows, x.current) ?? -1];
    if (row) onPick(row);
  };
  return (
    <Pressable
      testID={testID}
      accessible={false}
      focusable={false}
      tabIndex={-1}
      onPressIn={(event: GestureResponderEvent) => {
        x.current = plot.x0 + event.nativeEvent.locationX;
      }}
      onPress={pick}
      style={[styles.press, { left: plot.x0, top: plot.y0, width: plot.x1 - plot.x0, height: plot.y1 - plot.y0 }]}
    />
  );
}

/** Everything in px as drawn: design px at the reader's font scale. */
function useGeometry({ chart, width, height }: ChartPlotProps, series: ChartSeries[], legendPx: number) {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const { fontPx, tickMarginPx } = presetOf(chart.size);
  const em = fontPx * fontScale;
  const line = em * TICK_LINE;
  const tickMargin = tickMarginPx * fontScale;
  const style = tickStyle(theme, chart.variant, fontPx);
  const { measure, settled, ruler } = useTextWidths(style, em);
  const margin = chartMargin(chart);
  const side = (px: number | undefined): number => (px || 0) * fontScale;
  const inset = {
    top: side(margin.top),
    right: side(margin.right),
    left: side(margin.left),
    // The category axis' name has a line of its own under the labels.
    bottom: side(margin.bottom) + legendPx + AXIS_STRIP * fontScale + (chart.xAxisLabel ? line : 0),
  };
  const axis = resolveCategoryLabels(chart);
  const bar = barDesignPx(chart);
  const format = chart.axisValueFormatter ?? chart.valueFormatter ?? String;
  const layout = cartesianLayout({
    kind: chart.type ?? 'line',
    data: chart.data,
    series,
    xAxisKey: chart.xAxisKey ?? 'name',
    stacked: chart.stacked ?? false,
    curved: chart.curved ?? true,
    allowDecimals: chart.allowDecimalTicks !== false,
    width,
    height,
    inset,
    tickMargin,
    tickLine: line,
    gridText: PAGE_FONT_PX / fontPx,
    categoryTicks: axis.categoryTicks,
    formatCategory: axis.tickFormatter,
    formatValue: format,
    measure,
    valueLabel: chart.yAxisLabel,
    bar: { radius: bar.radius * fontScale, maxSize: bar.maxSize * fontScale },
  });
  const nameWidth = chart.yAxisLabel ? Math.ceil(measure(chart.yAxisLabel)) + CARTESIAN.axisLabelGap : 0;
  const texts = { width, line, em, tickMargin, style, nameStrip: { left: inset.left, width: nameWidth } };
  return { layout, texts, settled: settled(), ruler, margin: { left: inset.left, right: inset.right, bottom: side(margin.bottom) } };
}

/** The chart's values as one image with a name; without a value to say, nothing at all. */
const imageProps = (label: string): object =>
  label ? { role: 'img', accessible: true, 'aria-label': label } : { 'aria-hidden': true, importantForAccessibility: 'no-hide-descendants' };

const readingOf = (chart: ChartPlotProps['chart'], series: ChartSeries[], xAxisKey: string): string =>
  chartReading({
    data: chart.data,
    series,
    xAxisKey,
    xAxisLabel: chart.xAxisLabel,
    yAxisLabel: chart.yAxisLabel,
    formatValue: chart.valueFormatter ?? String,
  });

/** The height the legend takes under the plot: an estimate until it is drawn. */
function useLegendRoom(legend: boolean): { px: number; known: boolean; onLayout: (event: LayoutChangeEvent) => void } {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const [drawn, setDrawn] = React.useState<number | null>(null);
  return {
    px: legend ? drawn || legendRowPx(theme.spacing, fontScale) : 0,
    known: !legend || drawn !== null,
    onLayout: (event) => setDrawn(event.nativeEvent.layout.height),
  };
}

/** Everything inside the plot's box, back to front. */
function PlotLayers({ texts, ...layers }: SeriesLayersProps & { texts: ReturnType<typeof useGeometry>['texts'] }): React.JSX.Element {
  const { layout, chart, width, height } = layers;
  return (
    <>
      {chart.showCartesianGrid === false ? null : <ChartGrid layout={layout} variant={chart.variant} width={width} height={height} />}
      <SeriesLayers {...layers} />
      <AxisLines layout={layout} width={width} height={height} />
      <DotsLayer {...layers} />
      <AxisTexts layout={layout} xAxisLabel={chart.xAxisLabel} yAxisLabel={chart.yAxisLabel} {...texts} />
    </>
  );
}

/** Lines, bars and areas over a category axis and a value axis. */
export function ChartCartesian(props: ChartPlotProps): React.JSX.Element {
  const { chart, width, height, testID } = props;
  const theme = useUiTheme();
  const xAxisKey = chart.xAxisKey ?? 'name';
  const palette = chartPalette(theme, chart.variant, chart.colors);
  const series = resolveSeries(chart.data, chart.series, xAxisKey, palette);
  const kind = chart.type ?? 'line';
  const legend = chart.showLegend !== false && series.length > 0;
  const room = useLegendRoom(legend);
  const { layout, texts, settled, ruler, margin } = useGeometry(props, series, room.px);

  // A box too small for its own axes has no plot: the web draws it inside out.
  const fits = plotFits(layout.plot);

  const inkOf: SeriesLayersProps['inkOf'] = (mark) =>
    markInk(kind === 'composed', mark.series, mark.kind, palette[mark.index % palette.length] ?? theme.palette.primary.main);
  const entries = series.map((one, index) => {
    const mark = { series: one, index, kind: seriesKind(kind, one) };
    return { name: seriesName(one), color: inkOf(mark).stroke, dashed: mark.kind !== 'bar' && Boolean(one.strokeDasharray) };
  });

  const plot = fits ? <PlotLayers layout={layout} chart={chart} inkOf={inkOf} width={width} height={height} texts={texts} /> : null;
  const press = chart.onClick && fits ? <PlotPress layout={layout} data={chart.data} onPick={chart.onClick} testID={`${testID}-press`} /> : null;
  const { drawing, shown } = useLastSettled({ plot, press }, settled && room.known);

  return (
    <>
      <View testID={`${testID}-plot`} style={[styles.fill, shown ? null : styles.unseen]} {...imageProps(readingOf(chart, series, xAxisKey))}>
        {drawing.plot}
      </View>
      {ruler()}
      {legend ? (
        <View style={[styles.legend, margin]} onLayout={room.onLayout}>
          <ChartLegendRow entries={entries} testID={`${testID}-legend`} />
        </View>
      ) : null}
      {drawing.press}
    </>
  );
}

const styles = StyleSheet.create({
  fill: StyleSheet.absoluteFill,
  unseen: { opacity: 0 },
  legend: { position: 'absolute' },
  press: { position: 'absolute' },
});
