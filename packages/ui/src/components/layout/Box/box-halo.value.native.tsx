import * as React from 'react';
import { Animated, Easing } from 'react-native';

import type { BoxHalo, BoxHaloFrame } from './box-halo';
import { BOX_HALO } from './box-halo.metrics';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiPaletteKey } from '../../../tokens/theme';
import { markHere } from '../../../tokens/words-on-fill';

const { rest, peak, still, durationMs } = BOX_HALO;
const EASE_IN_OUT = Easing.bezier(0.42, 0, 0.58, 1);
/** Each half of a breath eased by itself, as a keyframe animation eases. */
const easedHalves = (at: number): number => (at < 0.5 ? EASE_IN_OUT(at * 2) : 1 + EASE_IN_OUT(at * 2 - 1)) / 2;

const lengthOf = (value: unknown): number => (typeof value === 'number' ? value : 0);
/** A square corner stays square, as a `box-shadow` spread leaves it; a percentage is kept. */
const aroundCorner = (radius: unknown, spread: Animated.AnimatedInterpolation<number>) => {
  if (typeof radius === 'string') return radius;
  return lengthOf(radius) > 0 ? Animated.add(spread, lengthOf(radius)) : 0;
};

/**
 * The halo as a hollow view: a border as wide as the ring, just outside the
 * box's own border (an absolute child is placed inside it). Until the device
 * says whether it reduces motion the ring stands still.
 */
function BreathingRing({ color, style, testID }: BoxHaloFrame & { color: UiPaletteKey }): React.JSX.Element {
  const theme = useUiTheme();
  const main = markHere(theme, theme.palette[color]);
  const reduced = useReducedMotion();
  const breath = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    if (reduced) return undefined;
    const run = Animated.loop(
      Animated.timing(breath, { toValue: 1, duration: durationMs, easing: easedHalves, useNativeDriver: false }),
    );
    run.start();
    return () => run.stop();
  }, [breath, reduced]);

  const between = (from: number, to: number, held: number) =>
    breath.interpolate({ inputRange: [0, 0.5, 1], outputRange: reduced ? [held, held, held] : [from, to, from] });
  const spread = between(rest.spread, peak.spread, still.spread);
  const outside = (side: unknown) => Animated.subtract(-lengthOf(side ?? style.borderWidth), spread);

  return (
    <Animated.View
      testID={testID}
      aria-hidden
      style={{
        position: 'absolute',
        pointerEvents: 'none',
        top: outside(style.borderTopWidth),
        right: outside(style.borderRightWidth),
        bottom: outside(style.borderBottomWidth),
        left: outside(style.borderLeftWidth),
        borderWidth: spread,
        borderColor: main,
        borderRadius: aroundCorner(style.borderRadius, spread),
        opacity: between(rest.alpha, peak.alpha, still.alpha),
      }}
    />
  );
}

/** The native `breathingHalo`: the same ring as a view around the box. */
export function breathingHalo(color: UiPaletteKey): BoxHalo {
  return { color, ring: (frame) => <BreathingRing color={color} {...frame} /> };
}
