import * as React from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type TextStyle } from 'react-native';

import { presetOf } from './Chart.metrics';
import type { ChartProps } from './Chart.types.native';
import { TICK_LINE, tickStyle } from './chart-look.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { estimateText } from '../HeatMap/heat-map-measure.base';

interface TextWidths {
  /** A text's drawn width, or an estimate on the generous side until it is known. */
  measure: (text: string) => number;
  /** Whether every text asked for since this render began has been drawn. Ask it after measuring. */
  settled: () => boolean;
  /** Draws every text asked for since this render began, unseen, to learn its width. Render it after measuring. */
  ruler: () => React.JSX.Element;
}

/** The chart's type in px as drawn, which is design px at the reader's font scale, and what measures its texts. */
export function useChartText({ size, variant }: Pick<ChartProps, 'size' | 'variant'>) {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const { fontPx, tickMarginPx } = presetOf(size);
  const em = fontPx * fontScale;
  const style = tickStyle(theme, variant, fontPx);
  return { theme, fontScale, fontPx, em, line: em * TICK_LINE, tickMargin: tickMarginPx * fontScale, style, ...useTextWidths(style, em) };
}

export type ChartText = ReturnType<typeof useChartText>;

/** Text widths at one type size. A device can only measure a text by drawing it. */
function useTextWidths(style: TextStyle, px: number): TextWidths {
  const [known, setKnown] = React.useState<Record<string, number>>({});
  const asked = new Set<string>();
  const keyOf = (text: string): string => `${px}|${text}`;
  const learn = (text: string, width: number): void => {
    const asking = new Set([...asked].map(keyOf));
    // Only what is on the axes now is kept: a live chart's old labels go.
    setKnown((old) =>
      old[keyOf(text)] === width
        ? old
        : { ...Object.fromEntries(Object.entries(old).filter(([key]) => asking.has(key))), [keyOf(text)]: width },
    );
  };
  return {
    measure: (text) => {
      if (text !== '') asked.add(text);
      // A text drawn 0 wide (hidden, or only spaces) keeps its estimate, but is not waited for.
      return known[keyOf(text)] || estimateText(text, px);
    },
    settled: () => [...asked].every((text) => keyOf(text) in known),
    ruler: () => (
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.ruler}>
        {[...asked].map((text) => (
          <Text key={keyOf(text)} style={[style, styles.text]} onLayout={(event) => learn(text, event.nativeEvent.layout.width)}>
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
