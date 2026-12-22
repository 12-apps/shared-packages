import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { chartAnimationMs, RADAR, resolveSeries, TOOLTIP } from './Chart.metrics';
import type { ChartSeries } from './Chart.types.native';
import { SideText } from './ChartAxes.native';
import { ChartFrame, useLegendRoom, type ChartPlotProps } from './ChartFrame.native';
import { axisFormat, drawnMargin } from './chart-geometry.native';
import { chartPalette, gridInk, RECHARTS_INK } from './chart-look.native';
import { Bloom, Still, useDrawIn } from './chart-motion.native';
import { radarLayout, radarTarget, type RadarLayout } from './chart-polar';
import { rowWords, seriesName } from './chart-reading.base';
import { useChartText, type ChartText } from './chart-text.native';

const SHAPE_OPACITY = 0.6;

interface RadarLayersProps extends ChartPlotProps {
  layout: RadarLayout;
  series: ChartSeries[];
  strokeOf: (index: number) => string;
  text: ChartText;
}

/** The value axis' numbers, each turned a quarter and running down from its place on the axis. */
function RadarTicks({ layout: { ticks, cy, radius }, text: { em, line, style } }: Pick<RadarLayersProps, 'layout' | 'text'>): React.JSX.Element {
  return (
    <>
      {ticks.map(({ x, text }) => (
        <Text
          key={x}
          numberOfLines={1}
          style={[styles.label, style, { left: x + RADAR.aboveEm * em - radius / 2, top: cy + radius / 2 - line / 2, width: radius }, styles.turned]}
        >
          {text}
        </Text>
      ))}
    </>
  );
}

function RadarLayers({ chart, width, height, layout, series, strokeOf, text }: RadarLayersProps): React.JSX.Element {
  const progress = useDrawIn(chartAnimationMs(chart));
  const { stroke, opacity } = gridInk(text.theme, chart.variant);
  const { cx, cy, radius, rings, spokes, names, shapes } = layout;
  return (
    <>
      <Still>
        <Svg width={width} height={height}>
          <Path d={rings + spokes} stroke={stroke} strokeOpacity={opacity} fill="none" />
          <Path d={`M${cx},${cy}h${radius}`} stroke={RECHARTS_INK.cursor} fill="none" />
        </Svg>
      </Still>
      <Bloom progress={progress} width={width} height={height} cx={cx} cy={cy}>
        <Svg width={width} height={height}>
          {shapes.map(({ index, d }) => {
            const one = series[index];
            return <Path key={index} d={d} stroke={strokeOf(index)} fill={one?.fill ?? strokeOf(index)} fillOpacity={one?.fillOpacity ?? SHAPE_OPACITY} />;
          })}
        </Svg>
      </Bloom>
      <View style={styles.layer}>
        {names.map(({ row, x, y, side, text: name }) => (
          <SideText key={row} x={x} y={y} side={side} width={width} line={text.line} style={text.style}>
            {name}
          </SideText>
        ))}
        <RadarTicks layout={layout} text={text} />
      </View>
    </>
  );
}

/** Every row a spoke of a circle, every series a shape across them. */
export function ChartRadar(props: ChartPlotProps): React.JSX.Element {
  const { chart, width, height } = props;
  const text = useChartText(chart);
  const xAxisKey = chart.xAxisKey ?? 'name';
  const palette = chartPalette(text.theme, chart.variant, chart.colors);
  const series = resolveSeries(chart.data, chart.series, xAxisKey, palette);
  const strokeOf = (index: number): string => series[index]?.color ?? palette[index % palette.length] ?? text.theme.palette.primary.main;
  const room = useLegendRoom(chart.showLegend !== false && series.length > 0);
  const margin = drawnMargin(chart, text.fontScale);
  const input = {
    data: chart.data,
    series,
    xAxisKey,
    width,
    height,
    margin,
    legend: room.px,
    line: text.line,
    em: text.em,
    // The web's radar takes whole steps unless told otherwise; the other types take decimals.
    allowDecimals: chart.allowDecimalTicks === true,
    formatValue: axisFormat(chart),
    // One px over: a width is rounded on the way to the screen, and an exact fit would be cut short.
    measure: (name: string) => text.measure(name) + 1,
  };
  const layout = radarLayout(input);
  const words = { series, xAxisKey, formatValue: chart.valueFormatter ?? String };
  const dotsOf = (row: number) =>
    (layout?.shapes ?? []).flatMap(({ index, points }) => {
      const point = points[row];
      return point ? [{ ...point, r: TOOLTIP.dotRadius, color: strokeOf(index) }] : [];
    });

  return (
    <ChartFrame
      {...props}
      text={text}
      room={room}
      margin={{ left: margin.left, right: margin.right, bottom: margin.bottom }}
      entries={series.map((one, index) => ({ name: seriesName(one), color: strokeOf(index), dashed: false }))}
      colorOf={strokeOf}
      heads={[]}
      rows={chart.data.map((row) => rowWords(row, words))}
      plot={layout ? <RadarLayers {...props} layout={layout} series={series} strokeOf={strokeOf} text={text} /> : null}
      target={layout ? radarTarget(layout, input, dotsOf) : null}
    />
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  label: { position: 'absolute' },
  turned: { transform: [{ rotate: '90deg' }] },
});
