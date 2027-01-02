import * as React from 'react';
import { Animated } from 'react-native';

import { background } from './box-colors';
import { GROWING_HALO, type GrowingHaloOptions, type GrowingHaloPace, type HaloOrigin } from './box-growing-halo.metrics';
import { HALO_CORNERS, type BoxHalo, type BoxHaloFrame } from './box-halo';
import { CSS_EASINGS } from '../../../platform/css-easing.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiPaletteKey } from '../../../tokens/theme';

interface DiscProps extends Omit<GrowingHaloPace, 'delaysMs'> {
  delayMs: number;
  fill: string;
  from: HaloOrigin;
  corners: object;
  testID: string;
}

/** One disc: the size of its box at the start of a lap, grown and gone at its end. */
function Disc({ scale, alpha, durationMs, delayMs, fill, from, corners, testID }: DiscProps): React.JSX.Element {
  const lap = React.useRef(new Animated.Value(0)).current;
  const [started, setStarted] = React.useState(delayMs === 0);

  React.useEffect(() => {
    if (started) return undefined;
    const turn = setTimeout(() => setStarted(true), delayMs);
    return () => clearTimeout(turn);
  }, [started, delayMs]);

  React.useEffect(() => {
    if (!started) return undefined;
    const run = Animated.loop(
      Animated.timing(lap, { toValue: 1, duration: durationMs, easing: CSS_EASINGS['ease-out'], useNativeDriver: false }),
    );
    run.start();
    return () => run.stop();
  }, [lap, started, durationMs]);

  const between = (start: number, end: number) => lap.interpolate({ inputRange: [0, 1], outputRange: [start, end] });
  return (
    <Animated.View
      testID={testID}
      aria-hidden
      style={{
        ...corners,
        position: 'absolute',
        pointerEvents: 'none',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: fill,
        transformOrigin: from === 'center' ? 'center' : `${from} center`,
        transform: [{ scale: between(1, scale) }],
        opacity: started ? between(alpha, 0) : 0,
      }}
    />
  );
}

interface GrowingDiscsProps extends BoxHaloFrame, Required<GrowingHaloOptions> {
  color: UiPaletteKey;
}

/** Nothing for a person who asked for less motion, nor before the device says whether they did. */
function GrowingDiscs({ color, pace, from, step, style, testID }: GrowingDiscsProps): React.JSX.Element | null {
  const theme = useUiTheme();
  const reduced = useReducedMotion();
  const { delaysMs, ...look } = GROWING_HALO[pace];
  if (reduced) return null;
  const corners = Object.fromEntries(HALO_CORNERS.filter((corner) => style[corner] !== undefined).map((corner) => [corner, style[corner]]));
  return (
    <>
      {delaysMs.map((delayMs, index) => (
        <Disc key={`${pace}-${delayMs}`} {...look} delayMs={delayMs} fill={background(theme, color, step)} from={from} corners={corners} testID={index === 0 ? testID : `${testID}-${index + 1}`} />
      ))}
    </>
  );
}

/** The native `growingHalo`: the same discs as views that fill the box. */
export function growingHalo(color: UiPaletteKey, { pace = 'soft', from = 'center', step = 'main' }: GrowingHaloOptions = {}): BoxHalo {
  return { color, ring: (frame) => <GrowingDiscs color={color} pace={pace} from={from} step={step} {...frame} /> };
}
