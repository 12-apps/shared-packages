import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';

interface HatchStripe {
  color: string;
  width: number;
}

/**
 * The web's `repeating-linear-gradient(135deg, …)` as an SVG pattern: two
 * diagonal stripes side by side, over the whole of the box it is put in (which
 * clips it). `ground` makes it opaque.
 */
export function ScheduleHatch({ stripes, ground }: { stripes: readonly [HatchStripe, HatchStripe]; ground?: string }): React.JSX.Element {
  // An SVG reference takes no colon, and `useId` writes them.
  const id = `hatch${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [first, second] = stripes;
  const period = first.width + second.width;
  return (
    <View aria-hidden style={[StyleSheet.absoluteFill, { backgroundColor: ground, pointerEvents: 'none' }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} patternUnits="userSpaceOnUse" width={period} height={period} patternTransform="rotate(45)">
            <Rect x={0} y={0} width={first.width} height={period} fill={first.color} />
            <Rect x={first.width} y={0} width={second.width} height={period} fill={second.color} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
