import * as React from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { chartAnimationMs } from './Chart.metrics';
import type { ChartProps } from './Chart.types.native';
import { useEntrance } from '../../../platform/entrance.native';

/** 0 to 1 once, when the plot first shows, as the web draws its series in. At 1 from the start without a duration. */
export const useChartEntrance = (chart: Pick<ChartProps, 'animate' | 'animationDuration'>): Animated.Value => {
  const durationMs = chartAnimationMs(chart);
  return useEntrance(durationMs > 0, { durationMs });
};

interface LayerProps {
  progress: Animated.Value;
  children: React.ReactNode;
}

/** Uncovers its children from the left. Two moves that cancel out, because a transform runs off the JS thread and a width does not. */
export function Uncover({ progress, width, children }: LayerProps & { width: number }): React.JSX.Element {
  const slide = (from: number): Animated.AnimatedInterpolation<number> =>
    progress.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });
  return (
    <Animated.View style={[styles.layer, styles.clip, { transform: [{ translateX: slide(-width) }] }]}>
      <Animated.View style={[styles.fill, { transform: [{ translateX: slide(width) }] }]}>{children}</Animated.View>
    </Animated.View>
  );
}

/** Grows its children up (or down) from `baseline`; a view scales around its middle, so it also moves. */
export function Grow({ progress, height, baseline, children }: LayerProps & { height: number; baseline: number }): React.JSX.Element {
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [baseline - height / 2, 0] });
  return <Animated.View style={[styles.layer, { transform: [{ translateY }, { scaleY: progress }] }]}>{children}</Animated.View>;
}

/** Grows its children in every direction from (cx, cy). */
export function Bloom({ progress, width, height, cx, cy, children }: LayerProps & { width: number; height: number; cx: number; cy: number }): React.JSX.Element {
  const move = (from: number): Animated.AnimatedInterpolation<number> => progress.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });
  const transform = [{ translateX: move(cx - width / 2) }, { translateY: move(cy - height / 2) }, { scale: progress }];
  return <Animated.View style={[styles.layer, { transform }]}>{children}</Animated.View>;
}

/** Shows its children little by little, in their place. */
export const Fade = ({ progress, children }: LayerProps): React.JSX.Element => (
  <Animated.View style={[styles.layer, { opacity: progress }]}>{children}</Animated.View>
);

/** A layer that stands still. */
export const Still = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <View style={styles.layer}>{children}</View>
);

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  fill: StyleSheet.absoluteFill,
  clip: { overflow: 'hidden' },
});
