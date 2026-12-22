import * as React from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { ChartProps } from './Chart.types.native';
import { CARTESIAN, type AxisTick, type CartesianLayout } from './chart-cartesian';
import { gridInk, RECHARTS_INK } from './chart-look.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** The category axis' strip under the plot, in px at the web's type size. */
export const AXIS_STRIP = 30;
/** From a tick label's place to the middle of its text, in em: recharts sets it by its baseline. */
const CATEGORY_MIDDLE_EM = 0.3685;

type Size = Pick<ViewSize, 'width' | 'height'>;
interface ViewSize {
  width: number;
  height: number;
}

const across = (y: number, from: number, to: number): string => `M${from},${y}H${to}`;
const down = (x: number, from: number, to: number): string => `M${x},${from}V${to}`;

export function ChartGrid({ layout, variant, ...size }: Size & { layout: CartesianLayout; variant: ChartProps['variant'] }): React.JSX.Element {
  const { plot, grid } = layout;
  const { stroke, opacity } = gridInk(useUiTheme(), variant);
  const lines = [
    ...grid.horizontal.map((y) => across(y, plot.left, plot.right)),
    ...grid.vertical.map((x) => down(x, plot.top, plot.bottom)),
  ];
  return (
    <Svg {...size} style={styles.layer}>
      <Path d={lines.join('')} stroke={stroke} strokeOpacity={opacity} fill="none" />
    </Svg>
  );
}

/** Both axis lines and their marks. */
export function AxisLines({ layout, ...size }: Size & { layout: CartesianLayout }): React.JSX.Element {
  const { plot, valueAxis, categoryAxis } = layout;
  const lines = [
    across(plot.bottom, plot.left, plot.right),
    ...categoryAxis.map((tick) => down(tick.at, plot.bottom, plot.bottom + CARTESIAN.tickSize)),
    ...(valueAxis ? [down(plot.left, plot.top, plot.bottom)] : []),
    ...(valueAxis ?? []).map((tick) => across(tick.at, plot.left - CARTESIAN.tickSize, plot.left)),
  ];
  return (
    <Svg {...size} style={styles.layer}>
      <Path d={lines.join('')} stroke={RECHARTS_INK.axis} fill="none" />
    </Svg>
  );
}

/** One label with its middle at (x, y), in a box that never leaves the chart and always holds its text. */
function CentredText({ x, y, width, line, style, children }: { x: number; y: number; width: number; line: number; style: TextStyle; children: string }): React.JSX.Element {
  const half = Math.ceil(Math.max(Math.min(x, width - x), 0)) + 1;
  return (
    <Text numberOfLines={1} style={[styles.label, style, { left: x - half, top: y - line / 2, width: half * 2, textAlign: 'center' }]}>
      {children}
    </Text>
  );
}

interface AxisTextsProps {
  layout: CartesianLayout;
  width: number;
  /** Label height and size in px as drawn, the reader's font scale included. */
  line: number;
  em: number;
  tickMargin: number;
  /** Width and left edge of the strip the value axis' name stands in. */
  nameStrip: { left: number; width: number };
  xAxisLabel?: string;
  yAxisLabel?: string;
  style: TextStyle;
}

const keyed = (ticks: readonly AxisTick[]): Array<AxisTick & { key: string }> => ticks.map((tick) => ({ ...tick, key: `${tick.at}` }));

export function AxisTexts({ layout, width, line, em, tickMargin, nameStrip, xAxisLabel, yAxisLabel, style }: AxisTextsProps): React.JSX.Element {
  const { plot, valueAxis, categoryAxis } = layout;
  const reach = CARTESIAN.tickSize + tickMargin;
  const categoryY = plot.bottom + reach + CATEGORY_MIDDLE_EM * em;
  const name = { ...style, color: RECHARTS_INK.axisName };
  return (
    <View style={styles.layer}>
      {keyed(valueAxis ?? []).map((tick) => (
        <Text key={tick.key} numberOfLines={1} style={[styles.label, style, { right: width - plot.left + reach, top: tick.textAt - line / 2 }]}>
          {tick.text}
        </Text>
      ))}
      {keyed(categoryAxis).map((tick) => (
        <CentredText key={tick.key} x={tick.textAt} y={categoryY} width={width} line={line} style={style}>
          {tick.text}
        </CentredText>
      ))}
      {xAxisLabel ? (
        <CentredText x={(plot.left + plot.right) / 2} y={categoryY + line} width={width} line={line} style={name}>
          {xAxisLabel}
        </CentredText>
      ) : null}
      {yAxisLabel ? (
        <Text numberOfLines={1} style={[styles.label, name, { left: nameStrip.left, width: nameStrip.width, top: (plot.top + plot.bottom - line) / 2 }]}>
          {yAxisLabel}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFillObject, pointerEvents: 'none' },
  label: { position: 'absolute' },
});
