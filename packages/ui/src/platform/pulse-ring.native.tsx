import * as React from 'react';
import { Animated, Easing } from 'react-native';

import { CSS_EASE } from './entrance.native';

/**
 * THE `::after` PULSE, AS A REACT NATIVE VIEW.
 *
 * `Card` and `Dialog` pulse the same way on the web: an `::after` that fills
 * the element, carries `box-shadow: 0 0 0 <spread>px currentColor` and animates
 * that spread out and back while fading, once every two seconds, from BEHIND
 * the element (`z-index: -1`). Those two read this; `Button.native.tsx` still
 * carries its own `Pulse`, a filled overlay that scales and fades rather than a
 * ring, and folding it onto this is a `form/Button` change.
 *
 * React Native cannot paint a child behind its parent's own background, so a
 * filled overlay would wash the surface instead of haloing it. This draws a
 * HOLLOW ring instead: the view is inset by the current spread and carries a
 * border of exactly that width, so the band it paints is precisely the region
 * from the surface's edge to `spread` outside it — the same band the box-shadow
 * spread covers, and nothing over the surface itself.
 *
 * Layout props cannot run on the native driver, so this animates on the JS one.
 */
export interface PulseRingProps {
  color: string;
  /** The surface's own corner radius, which the ring follows. */
  radius: number | string;
  /** The surface's bottom corners are square. */
  squareFoot?: boolean;
  /** How far out of the edge the ring grows, in px. */
  spread: number;
  durationMs: number;
  /** The fraction of the cycle the ring is still visible for. */
  fadeAt: number;
  /** The ring's opacity at the start of a cycle (with `once`, at its peak). */
  opacity: number;
  /**
   * ONE run instead of a loop, for a confirmation (`Box`'s `doneRing`): the
   * ring rises from nothing to `spread` and `opacity` at `fadeAt`, then shrinks
   * back to nothing as it fades, each stretch eased by itself with CSS's `ease`
   * (as a keyframe animation eases). It ends drawing nothing; mount it anew to
   * play it again.
   */
  once?: boolean;
  testID: string;
}

/** CSS's `ease` over each of the two stretches the peak splits a run into, as a keyframe animation eases. */
export const easedStretches = (at: number, peakAt: number): number =>
  at < peakAt ? CSS_EASE(at / peakAt) * peakAt : peakAt + CSS_EASE((at - peakAt) / (1 - peakAt)) * (1 - peakAt);

const SQUARE_FOOT = { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 } as const;

export function PulseRing({
  color,
  radius,
  squareFoot,
  spread,
  durationMs,
  fadeAt,
  opacity,
  once = false,
  testID,
}: PulseRingProps): React.JSX.Element {
  const progress = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    const lap = Animated.timing(progress, {
      toValue: 1,
      duration: durationMs,
      // One run eases each stretch by itself, so the value passes `fadeAt` exactly at that share of the time.
      easing: once ? (at: number) => easedStretches(at, fadeAt) : Easing.linear,
      useNativeDriver: false,
    });
    const run = once ? lap : Animated.loop(lap);
    run.start();
    return () => run.stop();
  }, [durationMs, fadeAt, once, progress]);

  const grow = progress.interpolate({ inputRange: [0, fadeAt, 1], outputRange: [0, spread, 0] });
  const inset = Animated.multiply(grow, -1);

  return (
    <Animated.View
      testID={testID}
      aria-hidden
      style={{
        position: 'absolute',
        pointerEvents: 'none',
        top: inset,
        left: inset,
        right: inset,
        bottom: inset,
        borderWidth: grow,
        borderColor: color,
        borderRadius: radius,
        ...(squareFoot ? SQUARE_FOOT : null),
        opacity: progress.interpolate({ inputRange: [0, fadeAt, 1], outputRange: once ? [0, opacity, 0] : [opacity, 0, 0] }),
      }}
    />
  );
}
