import * as React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { asPage } from '../../../platform/as-page.native';

import { dimsThePage, resolveTutorialProps } from './TutorialOverlay.base';
import { useHeldFocus } from './TutorialOverlay.focus.native';
import { scrimStyle } from './TutorialOverlay.look.native';
import { TUTORIAL_METRICS as M } from './TutorialOverlay.metrics';
import { TutorialStepBody } from './TutorialOverlay.parts.native';
import { TutorialStage } from './TutorialOverlay.stage.native';
import type { TutorialOverlayProps, TutorialStep } from './TutorialOverlay.types.native';
import { useTutorialSteps } from './useTutorialSteps';
import { focusOn } from '../../../platform/focus.native';
import { ReturnFocus } from '../../../platform/return-focus.native';
import type { InlineLevel } from '../../../platform/inline-level';
import type { MeasurableNode } from '../../../platform/use-anchored-panel.native';
import { hearPageKeys, type WebKeyEvent } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Progress } from '../../data-display/Progress/Progress.native';
import { Portal } from '../../utility/Portal/Portal.native';
import { useEscapeKey } from '../../utility/TopLayer/TopLayer.native';

/** A step moved by a key: `fromCard` says the key went to something inside the tour's layer (its card's buttons). */
type KeyStep = (fromCard: boolean) => void;

/**
 * Whether the key went to a node inside the layer. react-native-web's view is a
 * DOM element, typed here without the DOM lib; a key heard on the window itself
 * has the window as its target, which is no node.
 */
const insideLayer = (layer: View | null, event: WebKeyEvent): boolean => {
  const target = event.target as { nodeType?: unknown } | null | undefined;
  if (typeof target?.nodeType !== 'number') return false;
  return (layer as unknown as { contains?: (node: unknown) => boolean } | null)?.contains?.(target) === true;
};

/** In a browser (react-native-web), the arrows step through the tour and Escape skips it, as on the web. */
function useTourKeys(
  enabled: boolean,
  layerRef: React.RefObject<View | null>,
  keys: { onKeyNext: KeyStep; onKeyPrev: KeyStep; onSkip: () => void },
): void {
  const { onKeyNext, onKeyPrev, onSkip } = keys;
  React.useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (event: WebKeyEvent): void => {
      if (event.key === 'ArrowLeft') onKeyPrev(insideLayer(layerRef.current, event));
      else if (event.key === 'ArrowRight') onKeyNext(insideLayer(layerRef.current, event));
      else if (event.key === 'Escape') onSkip();
    };
    return hearPageKeys(onKey);
  }, [enabled, layerRef, onKeyNext, onKeyPrev, onSkip]);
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
  /** The same moves from the arrows: they carry the focus only from inside the card, and drop a carry still waiting otherwise. */
  onKeyNext: KeyStep;
  onKeyPrev: KeyStep;
}

/**
 * A step moved from its own card's buttons mounts a new card, and the button
 * that had the focus goes with the old one: the new card's main button takes
 * the focus once the card is placed, as the web's does, rather than the page.
 * An arrow pressed in the card carries it the same way; one pressed with the
 * focus on the page leaves the focus there.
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
    const carried = (move: () => void) => (carries: boolean) => {
      carry.current = carries;
      move();
    };
    return {
      primaryRef,
      onPlaced,
      onNext: () => carried(onNext)(true),
      onPrev: () => carried(onPrev)(true),
      onRestart: () => carried(onRestart)(true),
      onKeyNext: carried(onNext),
      onKeyPrev: carried(onPrev),
    };
  }, [onPlaced, onNext, onPrev, onRestart]);
}

/** The tour blocks the page while it is shown, presses do not go through, and the step waits on nothing there. */
const blocksThePage = (active: boolean, allowClickThrough: boolean, step: TutorialStep | undefined): boolean =>
  active && step !== undefined && !allowClickThrough && !step.requiresAction;

/**
 * THE GUIDED TOUR, ON REACT NATIVE: a layer over the whole app (through the
 * `PortalHost`) that rings each step's target and sets its card beside it.
 * A step names its target by a `TutorialTarget` key or a ref (the web's names
 * a CSS selector). The device's Back skips the tour while it is shown; in a
 * browser the arrows and Escape do what they do on the web, Tab stays in the
 * card while the tour blocks the page (`useHeldFocus`), and the focus goes back
 * to what had it when the tour closes (`ReturnFocus`).
 */
export const TutorialOverlay = asPage(function TutorialOverlay(componentProps: TutorialOverlayProps): React.JSX.Element | null {
  const props = resolveTutorialProps(componentProps);
  const { copy, steps, active, showProgress, allowClickThrough, variant, allowSkip, animated } = props;
  const theme = useUiTheme();
  const layerRef = React.useRef<View>(null);
  const tour = useTutorialSteps({
    steps,
    initialStep: props.initialStep,
    onNavigate: props.onNavigate,
    onComplete: props.onComplete,
    onSkip: props.onSkip,
    onStepComplete: props.onStepComplete,
  });
  const { currentStep, currentStepData: step, isLastStep, handleNext, handlePrev, handleSkip, handleRestart } = tour;
  useDeviceBack(handleSkip, active && step !== undefined);
  const focus = useCarriedFocus({ onNext: handleNext, onPrev: handlePrev, onRestart: handleRestart }, active);
  useTourKeys(props.allowKeyboardNavigation && active, layerRef, { onKeyNext: focus.onKeyNext, onKeyPrev: focus.onKeyPrev, onSkip: handleSkip });
  useHeldFocus(layerRef, blocksThePage(active, allowClickThrough, step));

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
        {/* What had the focus as the tour opened has it back once the tour closes. */}
        <ReturnFocus />
        {dimsThePage(variant) ? <View pointerEvents="none" style={[scrimStyle, StyleSheet.absoluteFill]} /> : null}
        <TutorialStage
          key={currentStep}
          step={step}
          currentStep={currentStep}
          layerRef={layerRef as React.RefObject<MeasurableNode | null>}
          variant={variant}
          animated={animated}
          onPlaced={focus.onPlaced}
          onShown={props.onShown}
          onTargetLost={props.onTargetLost}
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
});

/** It draws nothing in place: the tour is drawn over the app, at the `PortalHost`. */
(TutorialOverlay as InlineLevel).inlineLevel = true;

/** The pulse grows past the target; clipped here so it never widens the page. */
const LAYER_CLIP = { overflow: 'hidden' } as const;

const styles = StyleSheet.create({
  progress: { position: 'absolute', top: 0, left: 0, right: 0 },
});
