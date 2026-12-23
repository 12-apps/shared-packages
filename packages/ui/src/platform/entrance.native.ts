import * as React from 'react';
import { AccessibilityInfo, Animated, Platform } from 'react-native';

import { CSS_EASINGS } from './css-easing.native';

/** CSS's `ease`. React Native's own `Easing.ease` is another curve. */
export const CSS_EASE = CSS_EASINGS.ease;

/** CSS eases each half of a there-and-back keyframe by itself: out, then back. */
export const easeEachHalf = (lap: number): number => (lap < 0.5 ? CSS_EASE(lap * 2) / 2 : (1 + CSS_EASE(lap * 2 - 1)) / 2);

export interface EntranceOptions {
  durationMs: number;
  delayMs?: number;
  /** CSS's `ease` unless the keyframe names another. */
  easing?: (value: number) => number;
  /** `false` where the value drives a layout property (a width). */
  useNativeDriver?: boolean;
}

/**
 * A CSS ENTRANCE KEYFRAME, run once from 0 to 1 when the component appears.
 *
 * The device answers whether motion is reduced a moment late, so the value waits
 * at 0 for that answer: an entrance that first drew its end and then started
 * over would flash. A person who asked for less motion gets the end at once,
 * and so does everybody when the device cannot answer.
 */
export function useEntrance(enabled: boolean, options: EntranceOptions): Animated.Value {
  const { durationMs, delayMs = 0, easing = CSS_EASE, useNativeDriver = Platform.OS !== 'web' } = options;
  const progress = React.useRef(new Animated.Value(enabled ? 0 : 1)).current;

  React.useEffect(() => {
    if (!enabled) {
      progress.setValue(1);
      return undefined;
    }
    let mounted = true;
    const entrance = Animated.timing(progress, {
      toValue: 1,
      duration: durationMs,
      delay: delayMs,
      easing,
      useNativeDriver,
    });
    const settle = (reduced: boolean): void => {
      if (!mounted) return;
      if (reduced) progress.setValue(1);
      else entrance.start();
    };
    AccessibilityInfo.isReduceMotionEnabled().then(settle, () => settle(true));
    return () => {
      mounted = false;
      entrance.stop();
    };
  }, [enabled, durationMs, delayMs, easing, useNativeDriver, progress]);

  return progress;
}
