/** Where a scrolling `container` reads its query width, for a padding its arithmetic cannot count. */
import * as React from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

// Out of the flow, so no `style` of the box lays it out: no room taken, no touch.
const styles = StyleSheet.create({
  probe: { position: 'absolute', top: 0, left: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' },
});

export type Probe = { width: number; onLayout: (event: LayoutChangeEvent) => void };

/** As wide as the scroller, its innermost View is as wide as the content with no scroll bar. */
export function QueryProbe({ probe, padding }: { probe: Probe | undefined; padding: StyleProp<ViewStyle> }) {
  if (probe === undefined) return null;
  return (
    <View style={[styles.probe, { width: probe.width }]}>
      <View style={padding}>
        <View onLayout={probe.onLayout} />
      </View>
    </View>
  );
}
