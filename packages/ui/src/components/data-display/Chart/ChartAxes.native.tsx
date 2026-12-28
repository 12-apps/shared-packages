import * as React from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { CARTESIAN } from './Chart.metrics';
import type { ChartProps } from './Chart.types.native';
import type { AxisTick, CartesianLayout } from './chart-cartesian';
import { gridInk, RECHARTS_INK } from './chart-look.native';
import type { Side } from './chart-polar';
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
    ...grid.horizontal.map((y) => across(y, plot.x0, plot.x1)),
    ...grid.vertical.map((x) => down(x, plot.y0, plot.y1)),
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
    across(plot.y1, plot.x0, plot.x1),
    ...categoryAxis.map((tick) => down(tick.at, plot.y1, plot.y1 + CARTESIAN.tickSize)),
    ...(valueAxis ? [down(plot.x0, plot.y0, plot.y1)] : []),
    ...(valueAxis ?? []).map((tick) => across(tick.at, plot.x0 - CARTESIAN.tickSize, plot.x0)),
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

/** One label beginning, ending or centred at x, cut short with an ellipsis at the chart's edge. */
export function SideText({ side, ...text }: React.ComponentProps<typeof CentredText> & { side: Side }): React.JSX.Element {
  if (side === 'middle') return <CentredText {...text} />;
  const { x, y, width, line, style, children } = text;
  const box: TextStyle = side === 'start' ? { left: x, width: Math.max(width - x, 0) } : { left: 0, width: Math.max(x, 0), textAlign: 'right' };
  return (
    <Text numberOfLines={1} style={[styles.label, style, { top: y - line / 2 }, box]}>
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
  const categoryY = plot.y1 + reach + CATEGORY_MIDDLE_EM * em;
  const name = { ...style, color: RECHARTS_INK.axisName };
  return (
    <View style={styles.layer}>
      {keyed(valueAxis ?? []).map((tick) => (
        // Placed from the left, as the lines are: a chart being resized is wider or narrower than its drawing for a frame.
        <Text key={tick.key} numberOfLines={1} style={[styles.label, styles.end, style, { left: plot.x0 - reach - width, top: tick.textAt - line / 2, width }]}>
          {tick.text}
        </Text>
      ))}
      {keyed(categoryAxis).map((tick) => (
        <CentredText key={tick.key} x={tick.textAt} y={categoryY} width={width} line={line} style={style}>
          {tick.text}
        </CentredText>
      ))}
      {xAxisLabel ? (
        <CentredText x={(plot.x0 + plot.x1) / 2} y={categoryY + line} width={width} line={line} style={name}>
          {xAxisLabel}
        </CentredText>
      ) : null}
      {yAxisLabel ? (
        <Text numberOfLines={1} style={[styles.label, name, { left: nameStrip.left, width: nameStrip.width, top: (plot.y0 + plot.y1 - line) / 2 }]}>
          {yAxisLabel}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  label: { position: 'absolute' },
  end: { textAlign: 'right' },
});
