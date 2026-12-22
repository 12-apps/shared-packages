import * as React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { Ground } from './mapGround';

/**
 * A ground, corner to corner over the box it is given. It is drawn in a unit
 * box and stretched, so it needs no measure and is right on its first frame.
 */
export function GroundFill({ ground, style }: { ground: Ground; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  // `useId` writes `:` or `«»`, which a `url(#…)` cannot carry.
  const id = `ground${React.useId().replace(/\W/g, '')}`;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none" style={style}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          {ground.map((stop, index) => (
            <Stop key={index} offset={index} stopColor={stop.color} stopOpacity={stop.opacity} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width="1" height="1" fill={`url(#${id})`} />
    </Svg>
  );
}
