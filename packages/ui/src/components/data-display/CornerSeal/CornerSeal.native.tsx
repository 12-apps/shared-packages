import * as React from 'react';
import { Animated, Easing, Platform, type ViewStyle } from 'react-native';

import {
  CORNER_SEAL_EXIT,
  CORNER_SEAL_IN,
  CORNER_SEAL_LEAVE,
  CORNER_SEAL_TILT_DEG,
  CORNER_SEAL_Z_INDEX,
  cornerSealMotion,
  cornerSealOrigin,
  type CornerSealMotion,
} from './CornerSeal.metrics';
import type { CornerSealNarrow, CornerSealOffset, CornerSealProps } from './CornerSeal.types.native';
import { CSS_EASINGS } from '../../../platform/css-easing.native';
import { useEntrance } from '../../../platform/entrance.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { resolveTestId } from '../../../platform/test-id';
import { webData } from '../../../platform/web-data';
import { useContainerWidths } from '../../layout/Box/box-container.native';
import { pxAsDp } from '../../layout/Box/box-px';

const [X1, Y1, X2, Y2] = CORNER_SEAL_IN.curve;
/** The pop-in's overshoot, built once: a run keyed on its easing restarts when handed a new function. */
const POP_IN_EASING = Easing.bezier(X1, Y1, X2, Y2);

const EASE_IN = CSS_EASINGS['ease-in'];
const { peakAt } = CORNER_SEAL_EXIT;
/** CSS eases each stretch of a keyframe by itself: in to the peak, then in again to the end. */
const hopEasing = (lap: number): number =>
  lap < peakAt ? EASE_IN(lap / peakAt) * peakAt : peakAt + EASE_IN((lap - peakAt) / (1 - peakAt)) * (1 - peakAt);

const HOP_AT = [0, peakAt, 1];
const REST_TILT = `${CORNER_SEAL_TILT_DEG}deg`;

/** What hides a decorative seal from VoiceOver, TalkBack and, under react-native-web, the DOM's tree. */
const DECORATIVE = {
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
  accessibilityElementsHidden: true,
} as const;

/** `narrow`: the closer left offset once the named container (or the nearest) is measured under the width. */
function useLeft(left: CornerSealOffset, narrow: CornerSealNarrow | undefined): CornerSealOffset {
  const widths = useContainerWidths();
  if (narrow === undefined) return left;
  const width = narrow.container === undefined ? widths.nearest : widths.named[narrow.container];
  return typeof width === 'number' && width < narrow.width ? narrow.left : left;
}

/**
 * The leave or the exit hop, run once from 0 to 1 when its movement starts and
 * the person has not asked for less motion; back at 0 (the seal at rest) otherwise.
 */
function useDeparture(motion: CornerSealMotion, leaveMs: number | undefined, reduced: boolean): Animated.Value {
  const progress = React.useRef(new Animated.Value(0)).current;
  const leaving = motion === 'leave' || motion === 'exit';
  const durationMs = motion === 'exit' ? CORNER_SEAL_EXIT.durationMs : (leaveMs ?? 0);
  const easing = motion === 'exit' ? hopEasing : EASE_IN;

  React.useEffect(() => {
    progress.setValue(0);
    if (!leaving || reduced) return undefined;
    const run = Animated.timing(progress, { toValue: 1, duration: durationMs, easing, useNativeDriver: Platform.OS !== 'web' });
    run.start();
    return () => run.stop();
  }, [leaving, reduced, durationMs, easing, progress]);

  return progress;
}

type Moved = Pick<ViewStyle, 'opacity'> & { transform: unknown[] };

/** The pop-in: the tilt held, the size from a third up past its own and back, the seal fading in. */
const arriving = (progress: Animated.Value): Moved => ({
  opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }) as unknown as number,
  transform: [{ rotate: REST_TILT }, { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [CORNER_SEAL_IN.fromScale, 1] }) }],
});

/** The leave: the tilt held, the size down to a fifth, the seal fading out. */
const fading = (progress: Animated.Value): Moved => ({
  opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) as unknown as number,
  transform: [{ rotate: REST_TILT }, { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, CORNER_SEAL_LEAVE.toScale] }) }],
});

/** The exit hop, in the order CSS writes it: moved, then turned, then sized. */
const hopping = (progress: Animated.Value): Moved => {
  const { peak, end } = CORNER_SEAL_EXIT;
  const over = (rest: number, top: number, last: number) => progress.interpolate({ inputRange: HOP_AT, outputRange: [rest, top, last] });
  return {
    opacity: over(1, 1, 0) as unknown as number,
    transform: [
      { translateX: over(0, peak.x, end.x) },
      { translateY: over(0, peak.y, end.y) },
      { rotate: progress.interpolate({ inputRange: HOP_AT, outputRange: [REST_TILT, `${peak.rotateDeg}deg`, `${end.rotateDeg}deg`] }) },
      { scale: over(1, peak.scale, end.scale) },
    ],
  };
};

const AT_REST: Moved = { opacity: 1, transform: [{ rotate: REST_TILT }] };

/** What the seal's motion draws now: `arrival` runs the pop-in, `departure` the leave and the exit hop. */
const movedBy = (motion: CornerSealMotion, arrival: Animated.Value, departure: Animated.Value): Moved => {
  if (motion === 'in') return arriving(arrival);
  if (motion === 'leave') return fading(departure);
  return motion === 'exit' ? hopping(departure) : AT_REST;
};

/**
 * The native `CornerSeal`: an `Animated.View` placed over its parent's corner,
 * tilted about the same origin, taking no touch. It draws no shadow (see
 * NATIVE-NOTES). The parent is `position="relative"` and must not clip.
 */
export const CornerSeal: React.FC<CornerSealProps> = ({
  children,
  top,
  left,
  narrow,
  origin,
  phase = 'shown',
  entrance = false,
  popIn = true,
  leaveMs,
  decorative = true,
  kind,
  ...testIdProps
}) => {
  const motion = cornerSealMotion({ phase, entrance, popIn, leaveMs });
  const reduced = useReducedMotion();
  const arrival = useEntrance(motion === 'in', { durationMs: CORNER_SEAL_IN.durationMs, easing: POP_IN_EASING });
  const departure = useDeparture(motion, leaveMs, reduced);
  const moved = movedBy(motion, arrival, departure);
  const placed: ViewStyle = {
    position: 'absolute',
    top: pxAsDp(top),
    left: pxAsDp(useLeft(left, narrow)),
    zIndex: CORNER_SEAL_Z_INDEX,
    pointerEvents: 'none',
    transformOrigin: cornerSealOrigin(origin),
  };
  return (
    <Animated.View
      testID={resolveTestId(testIdProps)}
      {...(decorative ? DECORATIVE : null)}
      {...webData({ ...(kind === undefined ? {} : { seal: kind }), sealPhase: phase, sealMotion: entrance ? 'auto' : 'none' })}
      style={[placed, moved as ViewStyle]}
    >
      {children}
    </Animated.View>
  );
};

// Laid over its parent's corner, out of the flow: it takes no line of an inline form, as on the web.
(CornerSeal as InlineLevel).inlineLevel = true;
