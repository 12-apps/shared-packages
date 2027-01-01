import * as React from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type TextStyle } from 'react-native';

import { presetOf } from './Chart.metrics';
import type { ChartProps } from './Chart.types.native';
import { inkOfChart, TICK_LINE, tickStyle } from './chart-look.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { estimateText } from '../HeatMap/heat-map-measure.base';

interface Written {
  weight?: TextStyle['fontWeight'];
  /** Its size over the chart's own. */
  scale?: number;
}

export interface TextWidths {
  /**
   * A text's drawn width as the axis labels are written, or as it is itself; an estimate on the generous side until it is known.
   * Measure at the size it is drawn: letters rounded to whole px make a width that does not grow evenly with the size.
   */
  measure: (text: string, written?: Written) => number;
  /** Whether every text asked for since this render began has been drawn. Ask it after measuring. */
  settled: () => boolean;
  /** Draws every text asked for since this render began, unseen, to learn its width. Render it after measuring. */
  ruler: () => React.JSX.Element;
}

/** The chart's type in px as drawn, which is design px at the reader's font scale, and what measures its texts. */
export function useChartText(chart: ChartProps) {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const { fontPx, tickMarginPx } = presetOf(chart.size);
  const em = fontPx * fontScale;
  const ink = inkOfChart(theme, chart);
  const style = tickStyle(theme, ink, fontPx);
  return { theme, ink, /** The colours series take in turn. */ palette: chart.colors ?? ink.series, fontScale, fontPx, em, line: em * TICK_LINE, tickMargin: tickMarginPx * fontScale, style, ...useTextWidths(style, { fontPx, em }) };
}

export type ChartText = ReturnType<typeof useChartText>;

/** Text widths in one type. A device can only measure a text by drawing it. */
export function useTextWidths(style: TextStyle, { fontPx, em }: { fontPx: number; em: number }): TextWidths {
  const [known, setKnown] = React.useState<Record<string, number>>({});
  const asked = new Map<string, { text: string; as: TextStyle | null }>();
  const learn = (key: string, width: number): void => {
    // Only what is on the axes now is kept: a live chart's old labels go.
    setKnown((old) =>
      old[key] === width ? old : { ...Object.fromEntries(Object.entries(old).filter(([one]) => asked.has(one))), [key]: width },
    );
  };
  return {
    measure: (text, { weight, scale = 1 } = {}) => {
      const px = em * scale;
      const key = `${px}|${weight ?? ''}|${text}`;
      if (text !== '') asked.set(key, { text, as: weight ? { fontWeight: weight, fontSize: fontPx * scale } : null });
      // A text drawn 0 wide (hidden, or only spaces) keeps its estimate, but is not waited for.
      return known[key] || estimateText(text, px);
    },
    settled: () => [...asked.keys()].every((key) => key in known),
    ruler: () => (
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.ruler}>
        {[...asked].map(([key, { text, as }]) => (
          <Text key={key} style={[style, styles.text, as]} onLayout={(event) => learn(key, event.nativeEvent.layout.width)}>
            {text}
          </Text>
        ))}
      </View>
    ),
  };
}

/**
 * What was last drawn while the new texts' widths are on their way, so an axis
 * never moves for one frame; with nothing drawn yet, the new drawing itself.
 */
export function useLastSettled<T>(drawing: T, settled: boolean): { drawing: T; shown: boolean } {
  const last = React.useRef<{ drawing: T } | null>(null);
  React.useLayoutEffect(() => {
    if (settled) last.current = { drawing };
  });
  if (settled || !last.current) return { drawing, shown: settled };
  return { drawing: last.current.drawing, shown: true };
}

const styles = StyleSheet.create({
  // No taller than nothing, so it never adds to a page; wide enough that no label wraps in it.
  ruler: { position: 'absolute', top: 0, left: 0, width: '100%', height: 0, overflow: 'hidden', opacity: 0, pointerEvents: 'none' },
  text: { position: 'absolute', top: 0, left: 0, width: 'auto' },
});
