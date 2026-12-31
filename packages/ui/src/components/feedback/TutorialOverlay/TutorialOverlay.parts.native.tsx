import * as React from 'react';
import { Text, View } from 'react-native';

import { bodyBleedStyle, closeOut, contentStyle, dotStyle, GLYPH, progressTextStyle, titleStyle } from './TutorialOverlay.look.native';
import { TUTORIAL_METRICS as M } from './TutorialOverlay.metrics';
import { TutorialBodyLayout } from './TutorialOverlay.stage.native';
import type { TutorialStep } from './TutorialOverlay.types.native';
import type { TutorialCopy } from '../../../copy';
import { EN_US_TUTORIAL_COPY } from '../../../en-US.feedback';
import { Icon } from '../../../icons/Icon.native';
import { CloseButton } from '../../../platform/close-button.native';
import { FieldScrollView } from '../../../platform/scroll-scope.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { controlPaint } from '../../../tokens/brand-fill';
import { CELEBRATION_GRADIENTS } from '../../../tokens/ink.core';
import type { UiTheme } from '../../../tokens/theme';
import { celebrationPaint, tourPaint } from '../../../tokens/tour';
import { Button, buttonLabelType } from '../../form/Button/Button.native';

export interface TutorialStepBodyProps {
  copy: TutorialCopy;
  step: TutorialStep;
  currentStep: number;
  stepCount: number;
  isLastStep: boolean;
  allowSkip: boolean;
  showProgress: boolean;
  requiresActionBeforeNext: boolean;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
  onRestart: () => void;
  /** The step's main button, Next or Finish: where the focus goes when a step is moved from the card. */
  primaryRef?: React.Ref<View>;
}

type NavProps = Omit<TutorialStepBodyProps, 'step' | 'showProgress'>;

/** A gradient's first stop: React Native core has no gradient fill (NATIVE-NOTES.md). The ink is the web's, held on both. */
const celebrated = (theme: UiTheme, name: keyof typeof CELEBRATION_GRADIENTS): { fill: { backgroundColor?: string }; label: { color: string } } => {
  const { fills, ink } = celebrationPaint(theme, CELEBRATION_GRADIENTS[name]);
  return { fill: { backgroundColor: fills[0] }, label: { color: ink } };
};

/** Skip and start over, on the start side. */
function NavStart({ copy, currentStep, stepCount, allowSkip, onSkip, onRestart }: NavProps): React.JSX.Element {
  const theme = useUiTheme();
  const atStart = currentStep === 0;
  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing(1) }}>
      {allowSkip ? (
        <Button variant="text" size="sm" onPress={onSkip} testID="tutorial-skip-button">
          {copy.skip}
        </Button>
      ) : null}
      {stepCount > 1 ? (
        <Button
          variant="ghost"
          color="neutral"
          size="sm"
          onPress={onRestart}
          disabled={atStart}
          aria-label={copy.restart}
          testID="tutorial-restart-button"
          icon={
            <Icon
              name="Refresh"
              size={GLYPH.restart}
              color={atStart ? theme.palette.action.disabled : tourPaint(theme, M.scrim).mark}
            />
          }
        />
      ) : null}
    </View>
  );
}

/** Back, and next or finish, on the end side. */
function NavEnd(props: NavProps): React.JSX.Element {
  const { copy, currentStep, stepCount, isLastStep, requiresActionBeforeNext, onNext, onPrev, primaryRef } = props;
  const theme = useUiTheme();
  const onPrimary = controlPaint(theme, 'primary', theme.palette.primary).ink;
  const finish = celebrated(theme, 'mint');
  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing(1), marginLeft: 'auto' }}>
      {stepCount > 1 && currentStep > 0 ? (
        <Button
          variant="text"
          size="sm"
          onPress={onPrev}
          testID="tutorial-prev-button"
          icon={<Icon name="NavigateBefore" size={GLYPH.button} color={tourPaint(theme, M.scrim).link} />}
        >
          {copy.previous}
        </Button>
      ) : null}
      {isLastStep ? (
        <Button
          size="sm"
          onPress={onNext}
          ref={primaryRef}
          style={finish.fill}
          testID="tutorial-finish-button"
          iconPosition="right"
          icon={<Icon name="CheckCircle" size={GLYPH.button} color={finish.label.color} />}
        >
          <Text style={[buttonLabelType(theme, 'sm'), finish.label]} numberOfLines={1}>
            {stepCount === 1 ? copy.complete : copy.finish}
          </Text>
        </Button>
      ) : (
        <Button
          size="sm"
          onPress={onNext}
          ref={primaryRef}
          disabled={requiresActionBeforeNext}
          accessibilityHint={requiresActionBeforeNext ? copy.requiresAction : undefined}
          testID="tutorial-next-button"
          iconPosition="right"
          icon={
            <Icon
              name="NavigateNext"
              size={GLYPH.button}
              color={requiresActionBeforeNext ? theme.palette.action.disabled : onPrimary}
            />
          }
        >
          {copy.next}
        </Button>
      )}
    </View>
  );
}

/** One dot a step, the current one larger. */
function StepDots({ currentStep, stepCount }: { currentStep: number; stepCount: number }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View
      testID="tutorial-step-indicators"
      aria-hidden
      style={{ flexDirection: 'row', gap: theme.spacing(1), marginVertical: theme.spacing(2) }}
    >
      {Array.from({ length: stepCount }, (_, index) => (
        <View key={index} testID={`tutorial-indicator-${index}`} style={dotStyle(theme, index, currentStep)} />
      ))}
    </View>
  );
}

/** The step's title, and the close button beside it when the tour can be skipped. */
function StepHeader({ copy, step, currentStep, allowSkip, onSkip }: TutorialStepBodyProps): React.JSX.Element {
  const theme = useUiTheme();
  const out = closeOut(theme);
  return (
    <View testID="tutorial-step-header" style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      <Text role="heading" nativeID={`tutorial-title-${currentStep}`} testID="tutorial-step-title" style={titleStyle(theme)}>
        {step.title}
      </Text>
      {allowSkip ? (
        <View style={{ marginLeft: theme.spacing(1), marginTop: -out, marginRight: -out }}>
          <CloseButton onPress={onSkip} testID="tutorial-close-button" label={copy.close ?? EN_US_TUTORIAL_COPY.close} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * The card's content: title (and close), text, the count, the step's action, the
 * dots and the controls. All but the controls scroll (`tutorial-step-body`), the
 * title with the text, so a card held to a short screen keeps its controls in
 * reach and its text in a region that has room, however many lines the title
 * wraps to, as the native `Modal` scrolls its body. Close scrolls with the
 * title; Skip, in the controls, and Escape or the device's Back stay in reach.
 */
export function TutorialStepBody(props: TutorialStepBodyProps): React.JSX.Element {
  const { copy, step, currentStep, stepCount, showProgress } = props;
  const theme = useUiTheme();
  const onBodyLayout = React.useContext(TutorialBodyLayout);
  const bleed = bodyBleedStyle(theme);
  const action = celebrated(theme, 'violet');
  return (
    <>
      <FieldScrollView testID="tutorial-step-body" onLayout={onBodyLayout} style={bleed.box} contentContainerStyle={[bleed.content, { gap: theme.spacing(2) }]}>
        <StepHeader {...props} />
        <Text nativeID={`tutorial-content-${currentStep}`} testID="tutorial-step-content" style={contentStyle(theme)}>
          {step.content}
        </Text>
        {showProgress ? (
          <Text style={progressTextStyle(theme)}>
            {(copy.progress ?? EN_US_TUTORIAL_COPY.progress)(currentStep + 1, stepCount)}
          </Text>
        ) : null}
        {step.action ? (
          <Button size="sm" onPress={step.action.onClick} style={action.fill} testID="tutorial-action-button">
            <Text style={[buttonLabelType(theme, 'sm'), action.label]} numberOfLines={1}>
              {step.action.label}
            </Text>
          </Button>
        ) : null}
        <StepDots currentStep={currentStep} stepCount={stepCount} />
      </FieldScrollView>
      <View
        testID="tutorial-navigation"
        style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: theme.spacing(1) }}
      >
        <NavStart {...props} />
        <NavEnd {...props} />
      </View>
    </>
  );
}
