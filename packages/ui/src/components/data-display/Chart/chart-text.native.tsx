import * as React from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { estimateText } from '../HeatMap/heat-map-measure.base';

export interface TextWidths {
  /** A text's drawn width, or an estimate on the generous side until it is known. */
  measure: (text: string) => number;
  /** Draws every text asked for since this render began, unseen, to learn its width. Render it after measuring. */
  ruler: () => React.JSX.Element;
}

/** Text widths at one type size. A device can only measure a text by drawing it. */
export function useTextWidths(style: TextStyle, px: number): TextWidths {
  const [known, setKnown] = React.useState<Record<string, number>>({});
  const asked = new Set<string>();
  const keyOf = (text: string): string => `${px}|${text}`;
  const learn = (text: string, width: number): void => {
    if (width <= 0) return;
    // Only what is on the axes now is kept: a live chart's old labels go.
    setKnown((old) =>
      old[keyOf(text)] === width
        ? old
        : { ...Object.fromEntries([...asked].map(keyOf).flatMap((key) => (old[key] ? [[key, old[key]]] : []))), [keyOf(text)]: width },
    );
  };
  return {
    measure: (text) => {
      if (text !== '') asked.add(text);
      return known[keyOf(text)] ?? estimateText(text, px);
    },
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

const styles = StyleSheet.create({
  // No taller than nothing, so it never adds to a page; wide enough that no label wraps in it.
  ruler: { position: 'absolute', top: 0, left: 0, width: '100%', height: 0, overflow: 'hidden', opacity: 0, pointerEvents: 'none' },
  text: { position: 'absolute', top: 0, left: 0, width: 'auto' },
});
