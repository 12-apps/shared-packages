import * as React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { ChartInk } from './Chart.ink';
import { TOOLTIP } from './Chart.metrics';
import type { ChartProps } from './Chart.props.native';
import { ChartLegendRow, legendRowPx, type LegendEntry } from './ChartLegendRow.native';
import { ChartTooltip } from './ChartTooltip.native';
import { Still } from './chart-motion.native';
import { circlePath, type ChartPoint } from './chart-paths';
import { chartReading, type RowWords } from './chart-reading.base';
import type { ChartTarget } from './chart-target.base';
import { useLastSettled, type ChartText } from './chart-text.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** What `Chart` hands the drawing of any type: its own props and the box it has. */
export interface ChartPlotProps {
  chart: ChartProps;
  width: number;
  height: number;
  testID: string;
}

interface LegendRoom {
  shown: boolean;
  px: number;
  known: boolean;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** The height the legend takes under the plot: an estimate until it is drawn. */
export function useLegendRoom(shown: boolean): LegendRoom {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const [drawn, setDrawn] = React.useState<number | null>(null);
  return {
    shown,
    px: shown ? drawn || legendRowPx(theme.spacing, fontScale) : 0,
    known: !shown || drawn !== null,
    onLayout: (event) => setDrawn(event.nativeEvent.layout.height),
  };
}

/** The chart's values as one image with a name; without a value to say, nothing at all. */
const imageProps = (label: string): object =>
  label ? { role: 'img', accessible: true, 'aria-label': label } : { 'aria-hidden': true, importantForAccessibility: 'no-hide-descendants' };

interface PressProps {
  target: ChartTarget;
  onPoint: (point: ChartPoint) => void;
  onLeave: () => void;
  testID: string;
}

/** The plot as one target. It takes no focus and has no name: a row cannot be told apart in it without sight. */
function PlotPress({ target: { press }, onPoint, onLeave, testID }: PressProps): React.JSX.Element {
  // Kept from the press' start: a browser's own click carries no `locationX`.
  const point = React.useRef<ChartPoint>({ x: 0, y: 0 });
  return (
    <Pressable
      testID={testID}
      accessible={false}
      focusable={false}
      tabIndex={-1}
      onPressIn={({ nativeEvent }: GestureResponderEvent) => {
        point.current = { x: press.x0 + nativeEvent.locationX, y: press.y0 + nativeEvent.locationY };
      }}
      onPress={() => onPoint(point.current)}
      onHoverOut={onLeave}
      style={[styles.placed, { left: press.x0, top: press.y0, width: press.x1 - press.x0, height: press.y1 - press.y0 }]}
    />
  );
}

/** Which row's values are shown, and where it was pressed. */
interface Picked {
  row: number;
  point: ChartPoint;
}

/**
 * The row's tooltip: opened by a press, closed by the same row again or by a
 * place with no value. It is forgotten as soon as its row has no value or no
 * place in the drawing, so it never opens by itself when the row is back.
 */
function usePicked(rows: ReadonlyArray<RowWords | null>, target: ChartTarget | null, wanted: boolean) {
  const [picked, setPicked] = React.useState<Picked | null>(null);
  const open = picked && target && wanted ? openRow(picked, rows, target) : null;
  if (picked && !open) setPicked(null);
  return {
    open,
    pick: (row: number | null, point: ChartPoint): void => {
      const said = row !== null && Boolean(rows[row]);
      setPicked((old) => (!said || old?.row === row ? null : { row, point }));
    },
    close: () => setPicked(null),
  };
}

/** The picked row on the drawing it was pressed on; `null` when it has no value, or no place there. */
function openRow({ row, point }: Picked, rows: ReadonlyArray<RowWords | null>, target: ChartTarget) {
  const words = rows[row] ?? null;
  const anchor = target.anchorOf(row, point);
  return words && anchor ? { marks: { target, row }, words, anchor, frame: target.frame } : null;
}

/** What marks the pressed row over the plot: its line, then its points. */
function RowMarks({ target, row, ink, width, height, testID }: { target: ChartTarget; row: number; ink: ChartInk; width: number; height: number; testID: string }): React.JSX.Element {
  const cursor = target.cursorOf(row);
  return (
    <Still>
      <Svg width={width} height={height} testID={testID}>
        {cursor && !cursor.filled ? <Path d={cursor.d} stroke={ink.cursor} fill="none" /> : null}
        {target.dotsOf(row).map(({ x, y, r, color }, index) => (
          <Path key={index} d={circlePath({ x, y }, r)} fill={color} stroke={ink.gap} strokeWidth={TOOLTIP.dotRing} />
        ))}
      </Svg>
    </Still>
  );
}

/** A pressed category's band, or its outline, under its bars. */
function RowBand({ target, row, ink, width, height, testID }: React.ComponentProps<typeof RowMarks>): React.JSX.Element | null {
  const cursor = target.cursorOf(row);
  if (!cursor?.filled) return null;
  return (
    <Still>
      <Svg width={width} height={height} testID={testID}>
        <Path d={cursor.d} {...ink.band} />
      </Svg>
    </Still>
  );
}

function LegendUnder({ room, margin, entries, text, testID }: Pick<ChartFrameProps, 'room' | 'margin' | 'entries' | 'text' | 'testID'>): React.JSX.Element | null {
  if (!room.shown) return null;
  return (
    <View style={[styles.placed, margin]} onLayout={room.onLayout}>
      <ChartLegendRow entries={entries} word={text.ink.quiet} testID={testID} />
    </View>
  );
}

interface ChartFrameProps extends ChartPlotProps {
  /** The drawing; `null` when the box has no room for one. */
  plot: React.ReactNode;
  target: ChartTarget | null;
  /** Each row in words, `null` for one with no value: what the image is named and what the tooltip shows. */
  rows: ReadonlyArray<RowWords | null>;
  /** What is said before the rows. */
  heads: ReadonlyArray<string | undefined>;
  /** The colour of a value of `rows`, by its index. */
  colorOf: (index: number) => string;
  entries: readonly LegendEntry[];
  text: ChartText;
  room: LegendRoom;
  margin: { left: number; right: number; bottom: number };
}

/** What every type shares around its drawing: the name, the legend, the press and the tooltip. */
export function ChartFrame({ chart, width, height, testID, plot, target, rows, heads, colorOf, entries, text, room, margin }: ChartFrameProps): React.JSX.Element {
  const tooltip = chart.showTooltip !== false;
  const settled = useLastSettled({ plot, target }, text.settled() && room.known);
  const { plot: drawing, target: live } = settled.drawing;
  const { open, pick, close } = usePicked(rows, live, tooltip);

  const box = { width, height };

  const onPoint = (point: ChartPoint): void => {
    const row = live?.rowAt(point) ?? null;
    pick(row, point);
    const data = row === null ? undefined : chart.data[row];
    if (data) chart.onClick?.(data);
  };

  return (
    <>
      {open ? <RowBand {...open.marks} {...box} ink={text.ink} testID={`${testID}-band`} /> : null}
      <View testID={`${testID}-plot`} style={[styles.fill, settled.shown ? null : styles.unseen]} {...imageProps(chartReading(heads, rows))}>
        {drawing}
      </View>
      {text.ruler()}
      <LegendUnder room={room} margin={margin} entries={entries} text={text} testID={`${testID}-legend`} />
      {open ? <RowMarks {...open.marks} {...box} ink={text.ink} testID={`${testID}-cursor`} /> : null}
      {live && chart.data.length > 0 && (tooltip || chart.onClick) ? <PlotPress target={live} onPoint={onPoint} onLeave={close} testID={`${testID}-press`} /> : null}
      {open ? (
        <ChartTooltip
          key={JSON.stringify(open.words)}
          words={open.words}
          colorOf={colorOf}
          anchor={open.anchor}
          frame={open.frame}
          room={box}
          testID={`${testID}-tooltip`}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  fill: StyleSheet.absoluteFill,
  unseen: { opacity: 0 },
  placed: { position: 'absolute' },
});
