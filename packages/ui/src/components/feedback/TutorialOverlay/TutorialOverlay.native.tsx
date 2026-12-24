import * as React from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { dimsThePage, resolveTutorialProps } from './TutorialOverlay.base';
import { scrimStyle } from './TutorialOverlay.look.native';
import { TUTORIAL_METRICS as M } from './TutorialOverlay.metrics';
import { TutorialStepBody } from './TutorialOverlay.parts.native';
import { TutorialStage } from './TutorialOverlay.stage.native';
import type { TutorialOverlayProps } from './TutorialOverlay.types.native';
import { useTutorialSteps } from './useTutorialSteps';
import { focusOn } from '../../../platform/focus.native';
import type { InlineLevel } from '../../../platform/inline-level';
import type { MeasurableNode } from '../../../platform/use-anchored-panel.native';
import { hearPageKeys, type WebKeyEvent } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Progress } from '../../data-display/Progress/Progress.native';
import { Portal } from '../../utility/Portal/Portal.native';
import { useEscapeKey } from '../../utility/TopLayer/TopLayer.native';

/** In a browser (react-native-web), the arrows step through the tour and Escape skips it, as on the web. */
function useTourKeys(enabled: boolean, onNext: () => void, onPrev: () => void, onSkip: () => void): void {
  React.useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (event: WebKeyEvent): void => {
      if (event.key === 'ArrowLeft') onPrev();
      else if (event.key === 'ArrowRight') onNext();
      else if (event.key === 'Escape') onSkip();
    };
    return hearPageKeys(onKey);
  }, [enabled, onNext, onPrev, onSkip]);
}

/** The device's Back skips the tour. A browser has none (react-native-web has no BackHandler): its Escape is `useTourKeys`. */
function useDeviceBack(onSkip: () => void, shown: boolean): void {
  useEscapeKey(onSkip, { active: shown && Platform.OS !== 'web' });
}

interface CarriedFocus {
  primaryRef: React.RefObject<View | null>;
  onPlaced: () => void;
  onNext: () => void;
  onPrev: () => void;
  onRestart: () => void;
  /** The same moves from the page's keys: they drop a carry still waiting, and carry none. */
  onKeyNext: () => void;
  onKeyPrev: () => void;
}

/**
 * A step moved from its own card's buttons mounts a new card, and the button
 * that had the focus goes with the old one: the new card's main button takes
 * the focus once the card is placed, as the web's does, rather than the page.
 * A carry that finds no card to land on (the tour closed, or the step's target
 * never answered) is dropped: nothing moves the focus later by surprise.
 */
function useCarriedFocus(go: { onNext: () => void; onPrev: () => void; onRestart: () => void }, shown: boolean): CarriedFocus {
  const primaryRef = React.useRef<View>(null);
  const carry = React.useRef(false);
  const { onNext, onPrev, onRestart } = go;
  React.useEffect(() => {
    if (!shown) carry.current = false;
  }, [shown]);
  const onPlaced = React.useCallback(() => {
    if (!carry.current) return;
    carry.current = false;
    focusOn(primaryRef.current);
  }, []);
  return React.useMemo(() => {
    const moved = (carries: boolean, move: () => void) => () => {
      carry.current = carries;
      move();
    };
    return {
      primaryRef,
      onPlaced,
      onNext: moved(true, onNext),
      onPrev: moved(true, onPrev),
      onRestart: moved(true, onRestart),
      onKeyNext: moved(false, onNext),
      onKeyPrev: moved(false, onPrev),
    };
  }, [onPlaced, onNext, onPrev, onRestart]);
}

/**
 * THE GUIDED TOUR, ON REACT NATIVE: a layer over the whole app (through the
 * `PortalHost`) that rings each step's target and sets its card beside it.
 * A step names its target by a `TutorialTarget` key or a ref (the web's names
 * a CSS selector). The device's Back skips the tour while it is shown; in a
 * browser the arrows and Escape do what they do on the web.
 */
export function TutorialOverlay(componentProps: TutorialOverlayProps): React.JSX.Element | null {
  const props = resolveTutorialProps(componentProps);
  const { copy, steps, active, showProgress, allowClickThrough, variant, allowSkip, animated } = props;
  const theme = useUiTheme();
  const layerRef = React.useRef<View>(null);
  const tour = useTutorialSteps({
    steps,
    initialStep: props.initialStep,
    onComplete: props.onComplete,
    onSkip: props.onSkip,
    onStepComplete: props.onStepComplete,
  });
  const { currentStep, currentStepData: step, isLastStep, handleNext, handlePrev, handleSkip, handleRestart } = tour;
  useDeviceBack(handleSkip, active && step !== undefined);
  const focus = useCarriedFocus({ onNext: handleNext, onPrev: handlePrev, onRestart: handleRestart }, active);
  useTourKeys(props.allowKeyboardNavigation && active, focus.onKeyNext, focus.onKeyPrev, handleSkip);

  if (!active || !step || steps.length === 0) return null;

  return (
    <Portal>
      <View
        ref={layerRef}
        testID="tutorial-overlay"
        collapsable={false}
        pointerEvents={allowClickThrough ? 'box-none' : 'auto'}
        style={[StyleSheet.absoluteFill, LAYER_CLIP, { zIndex: theme.zIndex.modal + M.zAbove.overlay }]}
      >
        {dimsThePage(variant) ? <View pointerEvents="none" style={[scrimStyle, StyleSheet.absoluteFill]} /> : null}
        <TutorialStage
          key={currentStep}
          step={step}
          currentStep={currentStep}
          layerRef={layerRef as React.RefObject<MeasurableNode | null>}
          variant={variant}
          animated={animated}
          onPlaced={focus.onPlaced}
        >
          <TutorialStepBody
            copy={copy}
            step={step}
            currentStep={currentStep}
            stepCount={steps.length}
            isLastStep={isLastStep}
            allowSkip={allowSkip}
            showProgress={showProgress}
            requiresActionBeforeNext={Boolean(step.requiresAction) && !isLastStep}
            onNext={focus.onNext}
            onPrev={focus.onPrev}
            onSkip={handleSkip}
            onRestart={focus.onRestart}
            primaryRef={focus.primaryRef}
          />
        </TutorialStage>
        {showProgress ? (
          <View pointerEvents="none" style={[styles.progress, { zIndex: theme.zIndex.modal + M.zAbove.progress }]}>
            <Progress variant="linear" size="sm" value={tour.progress} dataTestId="tutorial-progress" />
          </View>
        ) : null}
      </View>
    </Portal>
  );
}

/** It draws nothing in place: the tour is drawn over the app, at the `PortalHost`. */
(TutorialOverlay as InlineLevel).inlineLevel = true;

/** The pulse grows past the target; clipped here so it never widens the page. */
const LAYER_CLIP = { overflow: 'hidden' } as const;

const styles = StyleSheet.create({
  progress: { position: 'absolute', top: 0, left: 0, right: 0 },
});
