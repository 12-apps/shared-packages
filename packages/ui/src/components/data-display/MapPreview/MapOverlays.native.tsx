import * as React from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { HEATMAP_VIEWBOX } from './MapPreview.constants';
import { HEAT, ROUTE } from './MapPreview.metrics';
import type { HeatmapPoint } from './MapPreview.types';
import { useLoopedProgress } from '../../../platform/animation';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { tintOf } from '../../../tokens/declared-role';

const { width, height } = HEATMAP_VIEWBOX;

/** Each point's weight drives its radius and its opacity, so denser areas read hotter where circles overlap. */
export function HeatmapOverlay({ points }: { points: HeatmapPoint[] }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID="map-heatmap" aria-hidden style={styles.overlay}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
        {points.map((point, index) => (
          <Circle
            key={`${point.lat}-${point.lng}-${index}`}
            cx={width / 2 + point.lng * HEAT.unitsPerDegree}
            cy={height / 2 - point.lat * HEAT.unitsPerDegree}
            r={Math.max(0, HEAT.maxRadius * point.weight)}
            fill={tintOf(theme.palette.danger)}
            opacity={Math.max(0, Math.min(1, HEAT.maxOpacity * point.weight))}
          />
        ))}
      </Svg>
    </View>
  );
}

const MarchingPath = Animated.createAnimatedComponent(Path);

export function RouteOverlay({ color, moving }: { color: string; moving: boolean }): React.JSX.Element {
  // An SVG attribute is not a transform, so the native driver cannot carry it.
  const progress = useLoopedProgress(moving, { durationMs: ROUTE.march.ms, useNativeDriver: false });
  const offset = React.useMemo(
    () => progress.interpolate({ inputRange: [0, 1], outputRange: [0, ROUTE.march.distance] }),
    [progress],
  );
  return (
    <View testID="map-route" aria-hidden style={styles.overlay}>
      <Svg width="100%" height="100%" viewBox={ROUTE.viewBox}>
        <MarchingPath
          d={ROUTE.d}
          stroke={color}
          strokeWidth={ROUTE.strokeWidth}
          fill="none"
          strokeDasharray={ROUTE.dash}
          strokeDashoffset={moving ? offset : 0}
          opacity={ROUTE.opacity}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
});
