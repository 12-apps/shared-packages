import * as React from 'react';
import { Animated, Platform, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';

import { ringsTheTarget } from './TutorialOverlay.base';
import { aroundTheRing, arrowInset, arrowStyle, bodyLeast, cardStyle, ringBox, ringStyle, scrimStyle } from './TutorialOverlay.look.native';
import { TUTORIAL_METRICS as M } from './TutorialOverlay.metrics';
import { placeTutorialCard, type TutorialBox, type TutorialSize } from './TutorialOverlay.placement';
import type { TutorialOverlayProps, TutorialStep } from './TutorialOverlay.types.native';
import { tutorialTargetOf } from './TutorialTarget.native';
import { webAria } from '../../../platform/aria';
import { CSS_EASINGS } from '../../../platform/css-easing.native';
import { PulseRing } from '../../../platform/pulse-ring.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import type { MeasurableNode } from '../../../platform/use-anchored-panel.native';
import { useFollowedBoxes } from '../../../platform/use-followed-boxes.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { cssEasing } from '../../utility/Transition/Transition.easing.native';
import { TRANSITION_EASINGS } from '../../utility/Transition/Transition.metrics';

const NATIVE_DRIVER = Platform.OS !== 'web';
/** MUI's `Fade`, which the web card comes in with: its `easeInOut`. */
const FADE_EASING = cssEasing(TRANSITION_EASINGS.easeInOut);

export interface TutorialStageProps {
  step: TutorialStep;
  currentStep: number;
  layerRef: React.RefObject<MeasurableNode | null>;
  variant: NonNullable<TutorialOverlayProps['variant']>;
  animated: boolean;
  /** Told once the card is placed, so the focus can follow a step to it. */
  onPlaced?: () => void;
  children: React.ReactNode;
}

/** The step's target as the window has it now: its ref's view, else the `TutorialTarget` its key names. */
function useStepTarget(step: TutorialStep): React.RefObject<MeasurableNode | null> {
  return React.useMemo(
    () => ({
      get current(): MeasurableNode | null {
        return step.targetRef?.current ?? tutorialTargetOf(step.target);
      },
    }),
    [step],
  );
}

/** The card's way in, once it is placed: a fade, then (when `animated`) the float up and back, forever. */
function useCardMotion(placed: boolean, animated: boolean): { opacity: Animated.Value; lift: Animated.AnimatedInterpolation<number> } {
  const opacity = React.useRef(new Animated.Value(0)).current;
  const float = React.useRef(new Animated.Value(0)).current;
  // The float is decoration: a person who asked the device for less motion gets a card that stands still.
  // The hook runs on every render, whatever `animated` is, so a tour can turn its float on and off.
  const reduced = useReducedMotion();
  const floats = animated && !reduced;
  React.useEffect(() => {
    if (!placed) return undefined;
    const fade = Animated.timing(opacity, { toValue: 1, duration: M.fadeMs, easing: FADE_EASING, useNativeDriver: NATIVE_DRIVER });
    fade.start();
    return () => fade.stop();
  }, [placed, opacity]);
  React.useEffect(() => {
    if (!placed || !floats) return undefined;
    const half = (toValue: number) =>
      Animated.timing(float, { toValue, duration: M.float.durationMs / 2, easing: CSS_EASINGS['ease-in-out'], useNativeDriver: NATIVE_DRIVER });
    const loop = Animated.loop(Animated.sequence([half(1), half(0)]));
    loop.start();
    return () => {
      loop.stop();
      float.setValue(0);
    };
  }, [placed, floats, float]);
  const lift = React.useMemo(() => float.interpolate({ inputRange: [0, 1], outputRange: [0, M.float.lift] }), [float]);
  return { opacity, lift };
}

/** The ring round the target, and the page round it darkened once more, as the web's `::before` shadow does. */
function TargetRing({ target, layer, padding }: { target: TutorialBox; layer: TutorialSize; padding: number }): React.JSX.Element {
  const ring = ringBox(target, padding);
  return (
    <>
      {aroundTheRing(ring, layer).map((band, index) => (
        <View key={index} pointerEvents="none" style={[scrimStyle, band]} />
      ))}
      <View testID="tutorial-highlight" pointerEvents="none" style={ringStyle(ring)}>
        <PulseRing
          color={ABSOLUTE_INK.white}
          radius={M.ringRadius}
          spread={M.pulse.spread}
          durationMs={M.pulse.durationMs}
          fadeAt={M.pulse.fadeAt}
          opacity={M.pulse.opacity}
          testID="tutorial-highlight-pulse"
        />
      </View>
    </>
  );
}

interface StagePlace {
  box: TutorialBox | null;
  layer: TutorialSize | null;
  placed: ReturnType<typeof placeTutorialCard> | null;
  /** The arrow's style, `null` for a card on no side or over its target. */
  arrow: ViewStyle | null;
  onLayout: (event: LayoutChangeEvent) => void;
  onBodyLayout: (event: LayoutChangeEvent) => void;
}

/** The card's scrolling body tells the stage its height through this (`TutorialStepBody`), so the stage knows the rest of the card's. */
export const TutorialBodyLayout = React.createContext<((event: LayoutChangeEvent) => void) | undefined>(undefined);

/**
 * How tall the card is without its scrolling body, in px: the card's height
 * less the body's, learned only from a layout the cap did not squeeze (the
 * card shorter than its cap, or none yet), where the card is exactly that and
 * its body. `null` until both have answered.
 */
function useCardChrome(): {
  chrome: number | null;
  onCard: (height: number) => void;
  onBody: (event: LayoutChangeEvent) => void;
  /** Told the cap the card is drawn at, after each draw. */
  cappedAt: (cap: number | undefined) => void;
} {
  const [chrome, setChrome] = React.useState<number | null>(null);
  const last = React.useRef<{ card: number | null; body: number | null; cap: number | undefined }>({ card: null, body: null, cap: undefined });
  const cappedAt = React.useCallback((cap: number | undefined) => {
    last.current.cap = cap;
  }, []);
  const learn = React.useCallback(() => {
    const { card, body, cap: held } = last.current;
    if (card === null || body === null || (held !== undefined && card >= held)) return;
    setChrome(card - body);
  }, []);
  const onCard = React.useCallback((height: number) => {
    last.current.card = height;
    learn();
  }, [learn]);
  const onBody = React.useCallback((event: LayoutChangeEvent) => {
    last.current.body = event.nativeEvent.layout.height;
    learn();
  }, [learn]);
  return { chrome, onCard, onBody, cappedAt };
}

/** The target in the layer's frame, the layer's size, and the card's place once all three have answered. */
function useStagePlace(step: TutorialStep, layerRef: React.RefObject<MeasurableNode | null>): StagePlace {
  const theme = useUiTheme();
  const target = useStepTarget(step);
  const boxes = useFollowedBoxes({ layer: layerRef, target });
  const [size, setSize] = React.useState<TutorialSize | null>(null);
  const { chrome, onCard, onBody, cappedAt } = useCardChrome();
  const onLayout = React.useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      setSize((last) => (last?.width === width && last.height === height ? last : { width, height }));
      onCard(height);
    },
    [onCard],
  );
  const box = boxes && {
    top: boxes.target.y - boxes.layer.y,
    left: boxes.target.x - boxes.layer.x,
    width: boxes.target.width,
    height: boxes.target.height,
  };
  const layer = boxes && { width: boxes.layer.width, height: boxes.layer.height };
  // The card keeps what is not its body and a line of the body in reach (`leastHeight`).
  const leastHeight = chrome === null ? 0 : chrome + bodyLeast(theme);
  const placed =
    box && layer && size
      ? placeTutorialCard(box, size, step.position || 'auto', M.edge, layer, { arrowInset: arrowInset(theme), fitsToRoom: true, leastHeight })
      : null;
  const maxHeight = placed?.maxHeight;
  React.useEffect(() => cappedAt(maxHeight), [cappedAt, maxHeight]);
  const arrow = placed ? arrowStyle(theme, placed.placement, placed.arrow) : null;
  return { box, layer, placed, arrow, onLayout, onBodyLayout: onBody };
}

/**
 * ONE STEP ON SCREEN: the target and the overlay's own layer measured in the
 * window on every frame (`useFollowedBoxes`), so the ring and the card follow
 * a scroll, a rotation or a resize. Mounted afresh for each step: until the
 * new target has answered, and the card has been laid out once, nothing is
 * drawn where it would be wrong. A target that never answers (none mounted
 * under that key) keeps the card hidden, as the web's does for a selector that
 * finds nothing.
 */
export function TutorialStage({ step, currentStep, layerRef, variant, animated, onPlaced, children }: TutorialStageProps): React.JSX.Element {
  const theme = useUiTheme();
  const { box, layer, placed, arrow, onLayout, onBodyLayout } = useStagePlace(step, layerRef);
  const shown = placed !== null;
  const motion = useCardMotion(shown, animated);
  React.useEffect(() => {
    if (shown) onPlaced?.();
  }, [shown, onPlaced]);
  return (
    <>
      {box && layer && ringsTheTarget(variant) ? (
        <TargetRing target={box} layer={layer} padding={step.spotlightPadding || M.spotlightPadding} />
      ) : null}
      <Animated.View
        role="dialog"
        aria-hidden={placed === null}
        aria-labelledby={`tutorial-title-${currentStep}`}
        {...webAria({ 'aria-describedby': `tutorial-content-${currentStep}` })}
        testID={`tutorial-step-${currentStep}`}
        onLayout={onLayout}
        pointerEvents={placed ? 'auto' : 'none'}
        style={[
          cardStyle(theme, layer ?? UNMEASURED_LAYER, placed?.maxHeight),
          placed ? placed.position : HIDDEN,
          { opacity: motion.opacity, transform: [{ translateY: motion.lift }] },
        ]}
      >
        {/* No arrow on a card that points at nothing: an empty view would still take the card's gap. */}
        {arrow ? <View testID="tutorial-arrow" pointerEvents="none" style={arrow} /> : null}
        <TutorialBodyLayout.Provider value={onBodyLayout}>{children}</TutorialBodyLayout.Provider>
      </Animated.View>
    </>
  );
}

const HIDDEN = { top: 0, left: 0 } as const;
/** Before the layer has answered, the card is laid out at its widest. */
const UNMEASURED_LAYER = { width: M.cardMaxWidth + M.edge * 2 } as const;
