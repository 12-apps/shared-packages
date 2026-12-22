import * as React from 'react';
import { Pressable, StyleSheet, Text as RNText, View, type TextStyle, type ViewStyle } from 'react-native';

import {
  CIRCLE_SIZE,
  CONNECTOR_MARGIN,
  CONNECTOR_MIN,
  CONNECTOR_THICKNESS,
  labelGap,
  labelVariantFor,
  STEP_CONTENT_MAX_WIDTH,
  STEP_ICON_SIZE,
  STEP_MIN_WIDTH,
  stepAriaLabel,
  stepIsClickable,
  VERTICAL_CONNECTOR_LENGTH,
} from './Stepper.metrics';
import type { Step, StepperProps } from './Stepper.types.native';
import type { StepperLabels } from '../../../copy/labels';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { Icon } from '../../../icons/Icon.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { stepDisabledInk, stepFills, stepInkOver } from '../../../tokens/step-tones';
import type { SizeValue } from '../../../tokens/vocabulary';
import type { UiTheme } from '../../../tokens/theme';
import { resolveLabels } from '../../../utils/resolve-labels';
import type { InlineLevel } from '../../../platform/inline-level';

type Orientation = 'horizontal' | 'vertical';

/** The circle: primary when done or current, the mode's grey otherwise; muted when disabled. */
export function circleStyle(theme: UiTheme, size: SizeValue, lit: boolean, disabled: boolean): ViewStyle {
  const d = CIRCLE_SIZE[size];
  return {
    width: d,
    height: d,
    borderRadius: d / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: disabled ? stepFills(theme).disabled : lit ? theme.palette.primary.main : stepFills(theme).idle,
  };
}

/** The line between two steps: primary once the step before it is done. */
export function connectorStyle(theme: UiTheme, orientation: Orientation, done: boolean, size: SizeValue): ViewStyle {
  const color = done ? theme.palette.primary.main : stepFills(theme).idle;
  return orientation === 'horizontal'
    ? {
        flex: 1,
        height: CONNECTOR_THICKNESS,
        marginTop: CIRCLE_SIZE[size] / 2 - CONNECTOR_THICKNESS / 2,
        marginHorizontal: CONNECTOR_MARGIN,
        minWidth: CONNECTOR_MIN,
        backgroundColor: color,
      }
    : {
        width: CONNECTOR_THICKNESS,
        height: VERTICAL_CONNECTOR_LENGTH,
        marginVertical: CONNECTOR_MARGIN,
        alignSelf: 'center',
        backgroundColor: color,
      };
}

function labelStyle(theme: UiTheme, size: SizeValue, isActive: boolean): TextStyle {
  return {
    ...muiTypeStyle(theme, labelVariantFor(size)),
    fontWeight: isActive ? 'bold' : 'normal',
    color: isActive ? theme.palette.primary.main : theme.palette.text.primary,
    textAlign: 'center',
  };
}

interface ItemProps {
  step: Step;
  index: number;
  isActive: boolean;
  isCompleted: boolean;
  isLast: boolean;
  orientation: Orientation;
  size: SizeValue;
  clickable: boolean;
  onPress: () => void;
  connector: React.ReactNode;
  labels: StepperLabels;
}

/** The circle's ink: contrast text on a lit circle, disabled grey, or the body colour. */
function stepInk(theme: UiTheme, lit: boolean, disabled: boolean): string {
  if (disabled) return stepDisabledInk(theme);
  if (lit) return theme.palette.primary.contrastText;
  return stepInkOver(theme, stepFills(theme).idle, theme.palette.text.primary);
}

/** The step's own box and its circle-plus-label column, per orientation. */
function itemLayout(horizontal: boolean, isLast: boolean, size: SizeValue): { item: ViewStyle; content: ViewStyle } {
  if (!horizontal) {
    return {
      item: { flexDirection: 'column', alignItems: 'center', width: '100%' },
      content: { alignItems: 'center', flexShrink: 0 },
    };
  }
  return {
    item: { flexDirection: 'row', alignItems: 'flex-start', ...(isLast ? { flexShrink: 1 } : { flex: 1 }) },
    content: { alignItems: 'center', minWidth: STEP_MIN_WIDTH[size], maxWidth: STEP_CONTENT_MAX_WIDTH, flexShrink: 1 },
  };
}

type CircleProps = Pick<ItemProps, 'step' | 'index' | 'isActive' | 'isCompleted' | 'size' | 'clickable' | 'onPress' | 'labels'>;

function StepCircle({ step, index, isActive, isCompleted, size, clickable, onPress, labels }: CircleProps): React.JSX.Element {
  const theme = useUiTheme();
  const lit = isActive || isCompleted;
  const disabled = Boolean(step.disabled);
  const ink = stepInk(theme, lit, disabled);
  return (
    <Pressable
      role="button"
      aria-label={stepAriaLabel(labels, index, step, isActive, isCompleted)}
      aria-current={isActive ? 'step' : undefined}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      // Not clickable is not disabled: the step is announced as itself and a press does nothing, as on the web.
      onPress={clickable ? onPress : undefined}
      testID={`stepper-step-icon-${index}`}
      style={circleStyle(theme, size, lit, disabled)}
    >
      {/* `CheckCircleIcon` is the web MUI icon's test id, so the shared stories find a completed step on both. */}
      {isCompleted ? (
        <Icon name="CheckCircle" size={STEP_ICON_SIZE[size]} color={ink} testID="CheckCircleIcon" />
      ) : (
        <RNText style={{ ...muiTypeStyle(theme, labelVariantFor(size)), fontWeight: 'bold', color: ink }}>{index + 1}</RNText>
      )}
    </Pressable>
  );
}

type LabelProps = Pick<ItemProps, 'step' | 'index' | 'isActive' | 'size' | 'labels'> & { horizontal: boolean };

function StepLabel({ step, index, isActive, size, labels, horizontal }: LabelProps): React.JSX.Element {
  const theme = useUiTheme();
  const caption = { ...muiTypeStyle(theme, 'caption'), color: theme.palette.text.secondary };
  return (
    <View testID={`stepper-step-label-${index}`} style={{ marginTop: horizontal ? labelGap(size) : 0, alignItems: 'center' }}>
      <RNText style={labelStyle(theme, size, isActive)}>
        {step.label}
        {step.optional ? <RNText style={caption}>{` (${labels.optional})`}</RNText> : null}
      </RNText>
      {step.description ? <RNText style={{ ...caption, textAlign: 'center' }}>{step.description}</RNText> : null}
    </View>
  );
}

function StepItem(props: ItemProps): React.JSX.Element {
  const { index, isLast, orientation, connector } = props;
  const horizontal = orientation === 'horizontal';
  const layout = itemLayout(horizontal, isLast, props.size);
  return (
    <View role="listitem" testID={`stepper-step-${index}`} style={layout.item}>
      <View testID={`stepper-step-content-${index}`} style={layout.content}>
        <StepCircle {...props} />
        <StepLabel {...props} horizontal={horizontal} />
      </View>
      {isLast ? null : connector}
    </View>
  );
}

/**
 * The native `Stepper`: the web's numbered circles, labels and connectors on
 * `View`s, with the same props, the same press rule and the same test ids.
 */
export function Stepper({
  steps,
  activeId,
  completed = new Set<string>(),
  orientation = 'horizontal',
  size = 'md',
  variant = 'linear',
  onStepChange,
  clickable,
  renderConnector,
  labels: labelOverrides,
  ...ids
}: StepperProps): React.JSX.Element {
  const theme = useUiTheme();
  const labels = resolveLabels(EN_US_UI_LABELS.stepper, labelOverrides);
  const canClick = clickable ?? variant === 'non-linear';

  return (
    <View
      role="list"
      testID={resolveTestId(ids, 'stepper-container')}
      style={[styles.root, { flexDirection: orientation === 'horizontal' ? 'row' : 'column' }]}
    >
      {steps.map((step, index) => {
        const isActive = step.id === activeId;
        const isCompleted = completed.has(step.id);
        const next = steps[index + 1];
        const connector =
          renderConnector && next ? (
            renderConnector(step, next, { completed: isCompleted, active: isActive })
          ) : (
            <View testID={`stepper-connector-${index}`} style={connectorStyle(theme, orientation, isCompleted, size)} />
          );
        return (
          <StepItem
            key={step.id}
            step={step}
            index={index}
            isActive={isActive}
            isCompleted={isCompleted}
            isLast={index === steps.length - 1}
            orientation={orientation}
            size={size}
            clickable={stepIsClickable(canClick, step.disabled, variant, isActive)}
            onPress={() => onStepChange?.(step.id)}
            connector={connector}
            labels={labels}
          />
        );
      })}
    </View>
  );
}

(Stepper as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  root: { alignItems: 'flex-start' },
});
