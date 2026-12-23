import * as React from 'react';
import { Animated, Easing, Platform, type ViewStyle } from 'react-native';

import { type Keyframes, type Track, type TrackKey } from './AnimatedIcon.metrics';
import { CSS_EASINGS } from '../../../platform/css-easing.native';

export interface Run {
  durationMs: number;
  delayMs?: number;
  loop: boolean;
  easing?: (value: number) => number;
  /** False for a run that moves a layout property (a corner radius). */
  nativeDriver?: boolean;
  /** A value whose change starts the run over from frame 0, as the web restarts a renamed animation: the variant. */
  restartOn?: unknown;
}

/**
 * ONE CSS `animation`, AS REACT NATIVE RUNS IT: a 0 → 1 progress over the
 * duration, after the delay once, looping or not. `running` turns false when a
 * single lap ends: with no `animation-fill-mode` the web drops the animated
 * style then, and so does the caller.
 */
export function useKeyframeRun(enabled: boolean, run: Run): { progress: Animated.Value; running: boolean } {
  const { durationMs, delayMs = 0, loop, easing = Easing.linear, restartOn } = run;
  const nativeDriver = (run.nativeDriver ?? true) && Platform.OS !== 'web';
  // A value driven natively cannot be handed to the JavaScript driver: one value for each driver.
  const [values] = React.useState(() => ({ native: new Animated.Value(0), js: new Animated.Value(0) }));
  const progress = nativeDriver ? values.native : values.js;
  const [ended, setEnded] = React.useState(false);

  React.useEffect(() => {
    setEnded(false);
    if (!enabled) return undefined;
    progress.setValue(0);
    const lap = Animated.timing(progress, { toValue: 1, duration: durationMs, easing, useNativeDriver: nativeDriver });
    const animation = Animated.sequence([Animated.delay(delayMs), loop ? Animated.loop(lap) : lap]);
    animation.start(({ finished }) => {
      if (finished && !loop) setEnded(true);
    });
    return () => animation.stop();
  }, [enabled, durationMs, delayMs, loop, easing, nativeDriver, progress, restartOn]);

  return { progress, running: enabled && !ended };
}

const TRANSFORM_ORDER = ['perspective', 'translateX', 'translateY', 'rotate', 'rotateY', 'scale', 'scaleX', 'scaleY'] as const;
const DEGREES = new Set<TrackKey>(['rotate', 'rotateY']);

/** One track on the progress, eased within each keyframe as CSS eases. */
function follow(progress: Animated.Value, track: Track, linear: boolean, unit = '') {
  const easing = linear ? Easing.linear : CSS_EASINGS['ease-in-out'];
  const outputRange = unit ? track.values.map((value) => `${value}${unit}`) : [...track.values];
  return progress.interpolate({ inputRange: [...track.at], outputRange, easing } as Animated.InterpolationConfigType);
}

/** Whether a set of keyframes moves the transform, the opacity or the corner. */
export const moves = (keyframes: Keyframes | null, group: 'transform' | 'opacity' | 'radius'): boolean => {
  if (!keyframes) return false;
  if (group === 'transform') return TRANSFORM_ORDER.some((key) => keyframes.tracks[key]);
  return Boolean(keyframes.tracks[group]);
};

/** The transform a set of keyframes draws, in the order the web's keyframes write it. */
export function transformOf(keyframes: Keyframes, progress: Animated.Value): ViewStyle['transform'] {
  const linear = keyframes.linear === true;
  return TRANSFORM_ORDER.flatMap((key) => {
    const track = keyframes.tracks[key];
    if (!track) return [];
    return [{ [key]: follow(progress, track, linear, DEGREES.has(key) ? 'deg' : '') }];
  }) as unknown as ViewStyle['transform'];
}

export const opacityOf = (keyframes: Keyframes, progress: Animated.Value) =>
  follow(progress, keyframes.tracks.opacity as Track, keyframes.linear === true);

/** `border-radius` in % of the edge, as px of a ring this wide. */
export function radiusOf(keyframes: Keyframes, progress: Animated.Value, ring: number) {
  const track = keyframes.tracks.radius as Track;
  return follow(progress, { at: track.at, values: track.values.map((percent) => (ring * percent) / 100) }, false);
}
