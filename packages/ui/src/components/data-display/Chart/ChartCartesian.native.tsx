import * as React from 'react';
import Svg, { G, Path } from 'react-native-svg';

import { chartAnimationMs, resolveSeries, TOOLTIP } from './Chart.metrics';
import type { ChartProps, ChartSeries } from './Chart.types.native';
import { AxisLines, AxisTexts, ChartGrid } from './ChartAxes.native';
import { ChartFrame, useLegendRoom, type ChartPlotProps } from './ChartFrame.native';
import { plotFits, seriesKind, type CartesianKind, type CartesianLayout, type CartesianMark, type SeriesKind } from './chart-cartesian';
import { useCartesian } from './chart-geometry.native';
import { chartPalette, RECHARTS_INK } from './chart-look.native';
import { Grow, Still, Uncover, useChartEntrance } from './chart-motion.native';
import { circlePath, type ChartPoint } from './chart-paths';
import { rowWords, seriesName } from './chart-reading.base';
import { cartesianTarget, type ChartTarget } from './chart-target.base';
import { useChartText } from './chart-text.native';

const DOT_RADIUS = 3;
const AREA_OPACITY = 0.6;
/** Areas behind bars behind lines, whatever order the series come in, as recharts stacks them. */
const LAYERS: readonly SeriesKind[] = ['area', 'bar', 'line'];

/** Every dot of a series as one path: a year of days is one view, not hundreds. */
const dotsPath = (points: readonly ChartPoint[]): string =>
  points.map((point) => circlePath(point, DOT_RADIUS)).join('');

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
  const progress = useChartEntrance(chart);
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

/** Everything inside the plot's box, back to front. */
function PlotLayers({ texts, ...layers }: SeriesLayersProps & { texts: ReturnType<typeof useCartesian>['texts'] }): React.JSX.Element {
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

/** A pressed row's points, one for each line and area. In a line chart they are larger, and `activeDot: false` turns them off. */
const pressedDots =
  (layout: CartesianLayout, lines: boolean, colorOf: (index: number) => string): ChartTarget['dotsOf'] =>
  (row) =>
    layout.marks.flatMap(({ kind, series, index, byRow }) => {
      const point = byRow[row];
      if (!point || kind === 'bar' || (lines && series.activeDot === false)) return [];
      return [{ ...point, r: lines ? TOOLTIP.lineDotRadius : TOOLTIP.dotRadius, color: colorOf(index) }];
    });

/** Lines, bars and areas over a category axis and a value axis. */
export function ChartCartesian(props: ChartPlotProps): React.JSX.Element {
  const { chart, width, height } = props;
  const text = useChartText(chart);
  const xAxisKey = chart.xAxisKey ?? 'name';
  const kind = (chart.type ?? 'line') as CartesianKind;
  const palette = chartPalette(text.theme, chart.variant, chart.colors);
  const series = resolveSeries(chart.data, chart.series, xAxisKey, palette);
  const room = useLegendRoom(chart.showLegend !== false && series.length > 0);
  const { layout, texts, margin } = useCartesian(props, text, { kind, series, legendPx: room.px });

  const inkOf: SeriesLayersProps['inkOf'] = (mark) =>
    markInk(kind === 'composed', mark.series, mark.kind, palette[mark.index % palette.length] ?? text.theme.palette.primary.main);
  const entries = series.map((one, index) => {
    const mark = { series: one, index, kind: seriesKind(kind, one) };
    return { name: seriesName(one), color: inkOf(mark).stroke, dashed: mark.kind !== 'bar' && Boolean(one.strokeDasharray) };
  });
  const colorOf = (index: number): string => entries[index]?.color ?? '';
  const words = { series, xAxisKey, formatValue: chart.valueFormatter ?? String };

  // A box too small for its own axes has no plot: the web draws it inside out.
  const fits = plotFits(layout.plot);
  return (
    <ChartFrame
      {...props}
      text={text}
      room={room}
      margin={margin}
      entries={entries}
      colorOf={colorOf}
      heads={[chart.xAxisLabel, chart.yAxisLabel]}
      rows={chart.data.map((row) => rowWords(row, words))}
      plot={fits ? <PlotLayers layout={layout} chart={chart} inkOf={inkOf} width={width} height={height} texts={texts} /> : null}
      target={fits ? cartesianTarget(layout, kind === 'bar', pressedDots(layout, kind === 'line', colorOf)) : null}
    />
  );
}
