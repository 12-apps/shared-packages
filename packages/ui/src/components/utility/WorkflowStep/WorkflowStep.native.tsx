import * as React from 'react';
import { View, type ViewProps, type ViewStyle } from 'react-native';

import type { WorkflowStepItem, WorkflowStepOrientation, WorkflowStepVariant } from './WorkflowStep.base';
import { progressValueRange, progressValueText, resolveWorkflowStepProps, withDerivedStatus } from './WorkflowStep.logic';
import { rowStyle, StepConnectorComponent, StepContentComponent, StepIndicatorComponent } from './WorkflowStep.parts.native';
import type { WorkflowStepProps } from './WorkflowStep.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';

/** The list's box: steps in a row or a column, closer together in the `minimal` variant. */
export function containerStyle(theme: UiTheme, orientation: WorkflowStepOrientation, variant: WorkflowStepVariant): ViewStyle {
  const vertical = orientation === 'vertical';
  const minimal = variant === 'minimal';
  return {
    flexDirection: vertical ? 'column' : 'row',
    alignItems: vertical ? 'flex-start' : 'center',
    gap: theme.spacing(vertical ? (minimal ? 1 : 2) : minimal ? 0.5 : 1),
    width: '100%',
    position: 'relative',
  };
}

/** Every prop the workflow reads itself; the rest are the `View`'s. */
const OWN_PROPS = new Set<string>([
  'steps', 'currentStep', 'variant', 'orientation', 'color', 'size', 'showProgress', 'animated', 'interactive',
  'showNumbers', 'showIcons', 'completedIcon', 'errorIcon', 'onStepClick', 'disabled', 'labels', 'style',
  'testID', 'dataTestId', 'data-testid',
] satisfies readonly (keyof WorkflowStepProps | 'dataTestId')[]);

function viewPropsOf(props: WorkflowStepProps): Omit<ViewProps, 'style'> {
  return Object.fromEntries(Object.entries(props).filter(([key]) => !OWN_PROPS.has(key)));
}

type Resolved = ReturnType<typeof resolveWorkflowStepProps<WorkflowStepProps>>;

interface RowProps {
  step: WorkflowStepItem;
  index: number;
  isLast: boolean;
  props: Resolved;
  testId: string | undefined;
  onClick: (index: number, step: WorkflowStepItem) => void;
}

/** One row of the workflow: its indicator, its text, and the rule leading to the next. */
function StepRow({ step, index, isLast, props, testId, onClick }: RowProps): React.JSX.Element {
  const { orientation, variant, color, showProgress, disabled, interactive, animated } = props;
  const isCompleted = step.status === 'completed';
  return (
    <View style={rowStyle(orientation, isLast)}>
      <StepIndicatorComponent
        {...props}
        step={step}
        index={index}
        isActive={step.status === 'current'}
        isCompleted={isCompleted}
        isError={step.status === 'error'}
        onClick={onClick}
        data-testid={`${testId}-indicator-${index}`}
      />
      <StepContentComponent
        step={step}
        index={index}
        orientation={orientation}
        interactive={interactive}
        disabled={disabled}
        data-testid={`${testId}-content-${index}`}
      />
      {showProgress && !isLast ? (
        <StepConnectorComponent
          isCompleted={isCompleted}
          orientation={orientation}
          variant={variant}
          color={color}
          animated={animated}
          data-testid={`${testId}-connector-${index}`}
        />
      ) : null}
    </View>
  );
}

/**
 * WorkflowStep on React Native: the same steps, statuses and progressbar as
 * the web, drawn with views. Gaps are in NATIVE-NOTES.md.
 */
export const WorkflowStep = React.forwardRef<View, WorkflowStepProps>(function WorkflowStep(rawProps, ref) {
  const theme = useUiTheme();
  const props = resolveWorkflowStepProps(rawProps);
  const { steps, currentStep, orientation, variant, onStepClick, disabled, labels, style } = props;
  const testId = resolveTestId(rawProps);
  const handleStepClick = React.useCallback(
    (stepIndex: number, step: WorkflowStepItem) => {
      if (onStepClick && !disabled && !step.disabled) onStepClick(stepIndex, step);
    },
    [onStepClick, disabled],
  );
  const stepsWithStatus = React.useMemo(() => withDerivedStatus(steps, currentStep), [steps, currentStep]);
  const { max, now } = progressValueRange(steps, currentStep);
  const viewProps = viewPropsOf(rawProps);

  return (
    <View
      ref={ref}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={now}
      aria-valuetext={progressValueText(steps, currentStep, labels)}
      testID={testId}
      {...viewProps}
      style={[containerStyle(theme, orientation, variant), style]}
    >
      {stepsWithStatus.map((step, index) => (
        <StepRow
          key={index}
          step={step}
          index={index}
          isLast={index === steps.length - 1}
          props={props}
          testId={testId}
          onClick={handleStepClick}
        />
      ))}
    </View>
  );
});

WorkflowStep.displayName = 'WorkflowStep';

/** A row of steps is a block on the web: it takes a line of its own. */
(WorkflowStep as InlineLevel).inlineLevel = false;

export default WorkflowStep;
