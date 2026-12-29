import type { Animated, ViewStyle } from 'react-native';

import { LINEAR_INDETERMINATE } from './Progress.metrics';
import { useLoopedProgress } from '../../../platform/animation';

/**
 * MUI's `bar1Indeterminate`: a third of the track crossing it every 2.1s.
 * Two bars on the web, one here — `NATIVE-NOTES.md` records the difference.
 */
export function useSweepStyle(enabled: boolean): Animated.WithAnimatedValue<ViewStyle> | null {
  const width = `${LINEAR_INDETERMINATE.width * 100}%` as const;
  const progress = useLoopedProgress(enabled, {
    durationMs: LINEAR_INDETERMINATE.durationMs,
    // `left` is a layout property, which the native driver cannot animate.
    useNativeDriver: false,
  });
  if (!enabled) return null;
  return {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width,
    left: progress.interpolate({ inputRange: [0, 1], outputRange: [`-${width}`, '100%'] }),
  };
}
