import * as React from 'react';
import {
  Animated,
  type LayoutChangeEvent,
  type TextStyle,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';

import { pickDuration, pickEasing, timingFor, type SlideDirection, type TransitionVariant } from './Transition.base';
import { cssEasing } from './Transition.easing.native';
import {
  GROW_SCALE_X,
  GROW_SCALE_Y,
  SLIDE_SHOWN_AT,
  TRANSITION_DURATIONS,
  TRANSITION_EASINGS,
} from './Transition.metrics';
import type { TransitionProps } from './Transition.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';

type Way = 'enter' | 'exit';
type Callbacks = Pick<TransitionProps, 'onEnter' | 'onEntered' | 'onExit' | 'onExited'>;

interface Motion {
  /** Where the content is headed: shown or not. */
  shown: boolean;
  /** Whether it is on its way there. */
  moving: boolean;
  /** Whether the content is in the tree. */
  mounted: boolean;
}

interface Timing {
  duration: number;
  delay: number;
  easing: (value: number) => number;
}

/** Out of reach of a touch and of the screen reader, while it is out. */
const UNREACHABLE = {
  'aria-hidden': true,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
  pointerEvents: 'none',
} as const;

/** Where the content stands once it has reached `shown`, `instant` or not. */
function settle(motion: Motion, shown: boolean, instant: boolean, unmountOnExit: boolean): Motion {
  if (shown) return { shown, moving: !instant, mounted: true };
  return { shown, moving: !instant, mounted: instant ? motion.mounted && !unmountOnExit : motion.mounted };
}

function announce(callbacks: React.RefObject<Callbacks>, shown: boolean, moment: 'start' | 'end'): void {
  const { onEnter, onEntered, onExit, onExited } = callbacks.current ?? {};
  if (moment === 'start') (shown ? onEnter : onExit)?.();
  else (shown ? onEntered : onExited)?.();
}

/**
 * The state machine MUI's transitions share: mounted while shown or leaving,
 * the progress running 0 → 1 in and back out, the four callbacks at the four
 * moments. A change is decided during the render that makes it, so no frame
 * draws the end state first.
 */
function useMotion(
  shown: boolean,
  timing: (way: Way) => Timing,
  options: { instant: boolean; unmountOnExit: boolean; mountOnEnter: boolean; callbacks: Callbacks },
): { motion: Motion; progress: Animated.Value } {
  const { instant, unmountOnExit, mountOnEnter } = options;
  const [motion, setMotion] = React.useState<Motion>(() => ({
    shown,
    moving: false,
    mounted: shown || (!unmountOnExit && !mountOnEnter),
  }));
  const progress = React.useRef(new Animated.Value(shown ? 1 : 0)).current;
  const callbacks = React.useRef<Callbacks>(options.callbacks);
  callbacks.current = options.callbacks;
  const changed = React.useRef(false);
  if (motion.shown !== shown) {
    changed.current = true;
    setMotion(settle(motion, shown, instant, unmountOnExit));
  }
  const { duration, delay, easing } = timing(shown ? 'enter' : 'exit');

  React.useEffect(() => {
    if (!changed.current) return undefined;
    announce(callbacks, shown, 'start');
    if (!motion.moving) {
      changed.current = false;
      progress.setValue(shown ? 1 : 0);
      announce(callbacks, shown, 'end');
      return undefined;
    }
    // One driver for every variant: a collapse animates a height, which the native driver cannot.
    const run = Animated.timing(progress, { toValue: shown ? 1 : 0, duration, delay, easing, useNativeDriver: false });
    run.start(({ finished }) => {
      if (!finished) return;
      changed.current = false;
      setMotion((now) => ({ ...now, moving: false, mounted: shown || (now.mounted && !unmountOnExit) }));
      announce(callbacks, shown, 'end');
    });
    return () => run.stop();
  }, [delay, duration, easing, motion.moving, progress, shown, unmountOnExit]);

  return { motion, progress };
}

const between = (progress: Animated.Value, from: number, to: number) =>
  progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] });

/** The distance a slid content travels: the window's, as far as it can be from its place. */
function slideStyle(progress: Animated.Value, direction: SlideDirection, size: { width: number; height: number }) {
  const opacity = progress.interpolate({ inputRange: [0, SLIDE_SHOWN_AT, 1], outputRange: [0, 1, 1] });
  // MUI's directions: `up` comes up from below, `left` comes in from the right.
  const offsets: Record<SlideDirection, ViewStyle['transform']> = {
    up: [{ translateY: between(progress, size.height, 0) }],
    down: [{ translateY: between(progress, -size.height, 0) }],
    left: [{ translateX: between(progress, size.width, 0) }],
    right: [{ translateX: between(progress, -size.width, 0) }],
  };
  return { opacity, transform: offsets[direction] };
}

interface Look {
  variant: TransitionVariant;
  direction: SlideDirection;
  progress: Animated.Value;
  screen: { width: number; height: number };
  /** The content's own height, for a collapse; `null` when it rests open. */
  height: number | null;
}

/** What each variant changes as the progress runs; anything unknown fades, as on the web. */
function variantStyle({ variant, direction, progress, screen, height }: Look) {
  switch (variant) {
    case 'slide':
      return slideStyle(progress, direction, screen);
    case 'scale':
    case 'grow':
      return {
        opacity: progress,
        transform: [{ scaleX: between(progress, GROW_SCALE_X, 1) }, { scaleY: between(progress, GROW_SCALE_Y, 1) }],
      };
    case 'zoom':
      return { transform: [{ scale: progress }] };
    case 'collapse':
      // `scroll`, not `hidden`: Yoga squeezes content to the height of a box that only hides.
      return height === null ? null : { height: between(progress, 0, height), overflow: 'scroll' as const };
    default:
      return { opacity: progress };
  }
}

/** The way in and the way out, each with its duration, delay and curve. */
function useTiming(props: Pick<TransitionProps, 'duration' | 'easing' | 'delay'>, variant: TransitionVariant) {
  const { duration, easing, delay = 0 } = props;
  const chosenDuration = pickDuration(TRANSITION_DURATIONS, variant, duration);
  const chosenEasing = pickEasing(TRANSITION_EASINGS, variant, easing);
  const fallbackDuration = pickDuration(TRANSITION_DURATIONS, variant);
  const fallbackEasing = pickEasing(TRANSITION_EASINGS, variant) as string;
  const enter = timingFor(chosenEasing, 'enter', fallbackEasing);
  const exit = timingFor(chosenEasing, 'exit', fallbackEasing);
  const curves = React.useMemo(() => ({ enter: cssEasing(enter), exit: cssEasing(exit) }), [enter, exit]);
  return (way: Way): Timing => ({
    duration: timingFor(chosenDuration, way, fallbackDuration as number),
    delay,
    easing: curves[way],
  });
}

/** The props that only steer the motion, kept off the wrapper view. */
const MOTION_KEYS = ['children', 'variant', 'direction', 'duration', 'delay', 'easing', 'in', 'appear', 'mountOnEnter', 'unmountOnExit', 'onEnter', 'onEntered', 'onExit', 'onExited', 'style'] as const;

/** What the wrapper view takes from the props: everything but the motion's and the test id's. */
function viewProps(props: TransitionProps): Omit<TransitionProps, (typeof MOTION_KEYS)[number]> {
  const motion = new Set<string>(MOTION_KEYS);
  const kept = Object.entries(withoutTestIdProps(props)).filter(([key]) => !motion.has(key));
  return Object.fromEntries(kept) as Omit<TransitionProps, (typeof MOTION_KEYS)[number]>;
}

/** The motion for these props, with the web's defaults: out, mounted at once, unmounted on exit. */
function useTransitionMotion(props: TransitionProps) {
  const { variant = 'fade', duration, delay, easing, in: inProp = false, mountOnEnter = false, unmountOnExit = true } = props;
  const reduced = useReducedMotion();
  const timing = useTiming({ duration, easing, delay }, variant);
  return useMotion(inProp, timing, {
    instant: reduced,
    unmountOnExit,
    mountOnEnter,
    callbacks: { onEnter: props.onEnter, onEntered: props.onEntered, onExit: props.onExit, onExited: props.onExited },
  });
}

/**
 * The native `Transition`: MUI's Fade, Slide, Grow, Collapse and Zoom on one
 * progress value. Content is mounted while `in` and while it leaves; a person
 * who asked for less motion gets the end state at once.
 */
export function Transition(props: TransitionProps): React.JSX.Element | null {
  const { children, variant = 'fade', direction = 'up', style } = props;
  const theme = useUiTheme();
  const screen = useWindowDimensions();
  const { motion, progress } = useTransitionMotion(props);
  const [measured, setMeasured] = React.useState(0);
  const measure = React.useCallback((event: LayoutChangeEvent) => setMeasured(event.nativeEvent.layout.height), []);

  if (!motion.mounted) return null;
  const resting = motion.shown && !motion.moving;
  const out = !motion.shown && !motion.moving;
  const text: TextStyle = { ...muiTypeStyle(theme, 'body1'), color: theme.palette.text.primary };

  return (
    <Animated.View
      {...viewProps(props)}
      {...(out ? UNREACHABLE : null)}
      testID={resolveTestId(props, 'transition-wrapper')}
      style={[variantStyle({ variant, direction, progress, screen, height: resting ? null : measured }), style]}
    >
      <View testID="transition-element" onLayout={variant === 'collapse' ? measure : undefined}>
        <View testID="transition-content">{renderTextChildren(children, text)}</View>
      </View>
    </Animated.View>
  );
}

/** A block while it is there, as the web's `div`; nothing in place once unmounted. */
(Transition as InlineLevel).inlineLevel = (props) => !props.in && props.unmountOnExit !== false;
