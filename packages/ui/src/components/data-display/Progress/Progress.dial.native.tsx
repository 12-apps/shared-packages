import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, type CircleProps } from 'react-native-svg';

import type { ProgressTrackColor } from './Progress.base';
import { CIRCULAR_VIEWBOX, circularRadius, progressPalette } from './Progress.metrics';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** One ring in MUI's box: the arc, or the closed track behind it when no dash is given. */
export function CircularDial({
  diameter,
  thickness,
  ...stroke
}: {
  diameter: number;
  thickness: number;
} & Pick<
  CircleProps,
  'stroke' | 'strokeDasharray' | 'strokeDashoffset' | 'strokeLinecap'
>): React.JSX.Element {
  const half = CIRCULAR_VIEWBOX / 2;
  return (
    <Svg
      width={diameter}
      height={diameter}
      viewBox={`${half} ${half} ${CIRCULAR_VIEWBOX} ${CIRCULAR_VIEWBOX}`}
    >
      <Circle
        cx={CIRCULAR_VIEWBOX}
        cy={CIRCULAR_VIEWBOX}
        r={circularRadius(thickness)}
        fill="none"
        strokeWidth={thickness}
        {...stroke}
      />
    </Svg>
  );
}

/**
 * The ring behind the arc. Drawn outside the progressbar, so neither the spin,
 * the pulse nor the glow reaches it.
 */
export function CircularTrack({
  diameter,
  thickness,
  color,
  testID,
}: {
  diameter: number;
  thickness: number;
  color: ProgressTrackColor;
  testID: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={testID} aria-hidden style={StyleSheet.absoluteFill}>
      <CircularDial
        diameter={diameter}
        thickness={thickness}
        stroke={color === 'divider' ? theme.palette.divider : progressPalette(theme, color).main}
      />
    </View>
  );
}
