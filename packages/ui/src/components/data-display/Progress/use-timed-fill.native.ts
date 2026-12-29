import * as React from 'react';
import { Animated, Easing, type ViewStyle } from 'react-native';

import { useTimedSteps, type TimedFill } from './Progress.timed';
import { useReducedMotion } from '../../../platform/reduced-motion.native';

/**
 * The width of a bar that fills by itself, or null when it reports a value. A
 * pause stops it where it is; going on takes only the time that was left, and
 * another `fillMs` runs what is left at its own pace.
 */
export function useTimedFill({
  fillMs,
  paused,
}: TimedFill): Animated.WithAnimatedValue<ViewStyle> | null {
  const filled = React.useRef(new Animated.Value(0)).current;
  const at = React.useRef(0);
  const reduced = useReducedMotion();
  const steps = useTimedSteps(fillMs);

  React.useEffect(() => {
    if (fillMs === undefined || paused) return undefined;
    const animation = Animated.timing(filled, {
      toValue: 1,
      duration: (1 - at.current) * fillMs,
      easing: Easing.linear,
      // `width` is a layout property, which the native driver cannot animate.
      useNativeDriver: false,
    });
    animation.start();
    return () => {
      animation.stop();
      filled.stopAnimation((value) => {
        at.current = value;
      });
    };
  }, [filled, fillMs, paused]);

  if (fillMs === undefined) return null;
  return {
    width: filled.interpolate({
      inputRange: [0, 1],
      outputRange: ['0%', '100%'],
      easing: reduced ? (time) => Math.floor(time * steps) / steps : Easing.linear,
    }),
  };
}
