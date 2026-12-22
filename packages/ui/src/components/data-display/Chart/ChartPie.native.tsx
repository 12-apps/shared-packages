import * as React from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { chartAnimationMs, PIE, plotHeightPx, resolveSeries } from './Chart.metrics';
import type { ChartProps } from './Chart.types.native';
import { SideText } from './ChartAxes.native';
import { ChartFrame, useLegendRoom, type ChartPlotProps } from './ChartFrame.native';
import { numberOf } from './chart-cartesian';
import { chartPalette, RECHARTS_INK, TICK_LINE, titleStyle } from './chart-look.native';
import { Bloom, Fade, useDrawIn } from './chart-motion.native';
import { pieRing, pieSlices, pieTarget, sliceSpans, type PieSlice, type Ring } from './chart-polar';
import { centreWords, placeOf, sliceWords } from './chart-reading.base';
import { useChartText, type ChartText } from './chart-text.native';

/** The width a text has in the hole: across it a little over the middle, where two lines stand. */
const HOLE_WIDTH = 1.7;
/** Below this the text is cut short instead. */
const SMALLEST = 0.5;
/** A width is rounded on the way to the screen, and an exact fit would be cut short. */
const ROUNDING = 1;
/** The least a size gives up after a try that did not fit: letters rounded to whole px keep one width over a run of sizes, and each try is a layout pass before the chart is seen. */
const STEP = 0.04;

/** Each part's size, over the chart's type size, and its weight. */
const CENTRE = {
  title: { em: 1, fontWeight: '600' },
  label: { em: PIE.centreLabelEm, fontWeight: '500' },
  value: { em: PIE.centreValueEm, fontWeight: '700' },
} as const;

interface CentrePart {
  part: keyof typeof CENTRE;
  words: string;
  /** Its width as drawn, at a share of its full size. */
  lengthAt: (share: number) => number;
}

interface CentreLine {
  words: string;
  fontSize: number;
  part: CentrePart['part'];
}

/** The centre's words and their widths. Asked for with the drawing, not in it: a text measured later would change size after it is seen. */
function centreParts(centre: ChartProps['centerLabel'], { measure }: ChartText): CentrePart[] {
  if (!centre) return [];
  const of = (part: CentrePart['part'], words: string): CentrePart => ({
    part,
    words,
    lengthAt: (share) => measure(words, { weight: CENTRE[part].fontWeight, scale: CENTRE[part].em * share }),
  });
  if (typeof centre === 'string') return [of('title', centre)];
  return [of('label', centre.label), of('value', String(centre.value))];
}

/** The smallest hole the words fit in, at the smallest they are written. */
const leastHole = (parts: readonly CentrePart[]): number =>
  Math.max(0, ...parts.map(({ lengthAt }) => (lengthAt(SMALLEST) + ROUNDING) / HOLE_WIDTH));

/** The share of its full size a part is written at: the first that fits, each tried at its own measured width. */
function shareThatFits({ lengthAt }: CentrePart, room: number): number {
  let share = 1;
  for (let length = lengthAt(share); length > room && share > SMALLEST; length = lengthAt(share)) {
    // Rounded down, or a width that grows evenly could still miss by a hair.
    const next = Math.floor(((share * room) / length) * 10000) / 10000;
    share = Math.max(share === 1 ? next : Math.min(next, share - STEP), SMALLEST);
  }
  return share;
}

/** The centre's lines, smaller where the hole is narrower than they are. */
const centreLines = (parts: readonly CentrePart[], ring: Ring, fontPx: number): CentreLine[] =>
  parts.map((one) => ({
    part: one.part,
    words: one.words,
    fontSize: fontPx * CENTRE[one.part].em * shareThatFits(one, ring.inner * HOLE_WIDTH - ROUNDING),
  }));

function PieCentre({ lines, ring, text, variant, testID }: { lines: CentreLine[]; ring: Ring; text: ChartText; variant: ChartProps['variant']; testID: string }): React.JSX.Element {
  const width = ring.inner * HOLE_WIDTH;
  const { color } = titleStyle(text.theme, variant);
  const inks: Record<CentreLine['part'], TextStyle['color']> = { title: color, label: text.theme.palette.text.secondary, value: color };
  return (
    <View testID={testID} style={[styles.centre, { left: ring.cx - width / 2, top: ring.cy - ring.inner, width, height: ring.inner * 2 }]}>
      {lines.map(({ part, words, fontSize }) => (
        <Text key={part} numberOfLines={1} style={[text.style, styles.centred, { fontSize, lineHeight: fontSize * TICK_LINE, color: inks[part], fontWeight: CENTRE[part].fontWeight }]}>
          {words}
        </Text>
      ))}
    </View>
  );
}

interface PieLayersProps extends ChartPlotProps {
  slices: PieSlice[];
  ring: Ring;
  /** Each row's value as written, `null` for one left out. */
  labels: Array<string | null> | null;
  centre: CentreLine[];
  colorOf: (row: number) => string;
  text: ChartText;
}

/** Whether a slice's value has room beside its line. A number cut short would read as another number, so one with no room is left out. */
function hasRoom({ side, to }: PieSlice['label'], length: number, width: number): boolean {
  if (side === 'middle') return length <= width;
  return length <= (side === 'start' ? width - to.x : to.x);
}

function PieLayers({ chart, width, height, testID, slices, ring, labels, centre, colorOf, text }: PieLayersProps): React.JSX.Element {
  const progress = useDrawIn(chartAnimationMs(chart));
  const labelled = slices.filter(({ row, label }) => labels?.[row] !== null && hasRoom(label, text.measure(labels?.[row] ?? ''), width));
  return (
    <>
      <Bloom progress={progress} width={width} height={height} cx={ring.cx} cy={ring.cy}>
        <Svg width={width} height={height}>
          {slices.map(({ row, d }) => (
            <Path key={row} d={d} fill={colorOf(row)} fillRule="evenodd" stroke={RECHARTS_INK.slice} />
          ))}
        </Svg>
      </Bloom>
      {labels ? (
        <Fade progress={progress}>
          <Svg width={width} height={height}>
            {labelled.map(({ row, label: { from, to } }) => (
              <Path key={row} d={`M${from.x},${from.y}L${to.x},${to.y}`} stroke={colorOf(row)} fill="none" />
            ))}
          </Svg>
          {labelled.map(({ row, label }) => (
            <SideText key={row} x={label.to.x} y={label.textY} side={label.side} width={width} line={text.line} style={{ ...text.style, color: colorOf(row) }}>
              {labels[row] ?? ''}
            </SideText>
          ))}
        </Fade>
      ) : null}
      {centre.length > 0 ? (
        <PieCentre lines={centre} ring={ring} text={text} variant={chart.variant} testID={`${testID}-centre`} />
      ) : null}
    </>
  );
}

/** The pie's circle, its slices and their values' texts, in the room the legend leaves. */
function pieDrawing({ chart, width, height }: ChartPlotProps, values: ReadonlyArray<number | null>, legend: number, text: ChartText) {
  const { fontScale, line, measure, fontPx } = text;
  const formatValue = chart.valueFormatter ?? String;
  const spans = sliceSpans(values);
  const asked = chart.showValues ? values.map((value) => (value === null ? '' : formatValue(value))) : null;
  const inner = (chart.innerRadius ?? 0) * fontScale;
  const parts = inner > 0 ? centreParts(chart.centerLabel, text) : [];
  const wanted = { outer: (plotHeightPx(chart.size, chart.height) * fontScale) / PIE.heightOverRadius, inner, leastInner: leastHole(parts) };
  const room = { width, height, legend, line };
  const ring = pieRing(spans, asked?.map((label) => measure(label) + ROUNDING) ?? null, wanted, room);
  if (!ring) return null;
  const slices = pieSlices(spans, ring, line);
  const labels = asked?.map((label, row) => (ring.leftOut.includes(row) ? null : label)) ?? null;
  return { ring, slices, labels, centre: centreLines(parts, ring, fontPx), target: pieTarget(spans, slices, ring, room) };
}

/** Each row's share of a circle, or of a ring with an `innerRadius`. */
export function ChartPie(props: ChartPlotProps): React.JSX.Element {
  const { chart } = props;
  const text = useChartText(chart);
  const xAxisKey = chart.xAxisKey ?? 'name';
  const palette = chartPalette(text.theme, chart.variant, chart.colors);
  const series = resolveSeries(chart.data, chart.series, xAxisKey, palette);
  const colorOf = (row: number): string => palette[row % palette.length] ?? text.theme.palette.primary.main;
  const entries = chart.data.map((row, index) => ({ name: placeOf(row, xAxisKey), color: colorOf(index), dashed: false }));
  const legend = useLegendRoom(chart.showLegend !== false && entries.length > 0);

  const values = chart.data.map((row) => numberOf(row[series[0]?.dataKey ?? 'value']));
  const drawing = pieDrawing(props, values, legend.px, text);

  return (
    <ChartFrame
      {...props}
      text={text}
      room={legend}
      margin={{ left: PIE.margin, right: PIE.margin, bottom: PIE.margin }}
      entries={entries}
      colorOf={colorOf}
      heads={[drawing && drawing.ring.inner > 0 ? centreWords(chart.centerLabel) : '']}
      rows={chart.data.map((row, index) => sliceWords(row, index, { series, xAxisKey, formatValue: chart.valueFormatter ?? String }))}
      plot={drawing ? <PieLayers {...props} {...drawing} colorOf={colorOf} text={text} /> : null}
      target={drawing?.target ?? null}
    />
  );
}

const styles = StyleSheet.create({
  centre: { position: 'absolute', justifyContent: 'center', pointerEvents: 'none' },
  centred: { textAlign: 'center' },
});
