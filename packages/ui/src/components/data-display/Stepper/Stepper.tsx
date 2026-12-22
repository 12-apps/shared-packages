import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { resolveLabels } from '../../../utils/resolve-labels';
import type { StepperLabels } from '../../../copy/labels';
import CheckCircle from '@mui/icons-material/CheckCircle';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import Typography from '@mui/material/Typography/index.js';
import { styled } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import {
  CIRCLE_SIZE,
  CONNECTOR_MIN,
  STEP_ICON_SIZE,
  STEP_MIN_WIDTH,
  stepAriaLabel,
  stepIsClickable,
} from './Stepper.metrics';
import type { Step, StepItemProps, StepperProps } from './Stepper.types';
import { themeHoverFill } from '../../../tokens/contrast';
import { inkPair } from '../../../tokens/ink';
import { rem, sxRem } from '../../../tokens/relative';
import type { SizeValue } from '../../../tokens/scales';
import { stepFills, stepInkOver } from '../../../tokens/step-tones';
import { focusRingStyles, focusRippleFor } from '../../form/Button/Button.focus';
import { pressRippleStyles } from '../../form/Button/Button.ripple';
import { rippleUnderLabelStyles } from '../../form/Button/Button.styles';


const StepperRoot = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'orientation',
})<{ orientation: 'horizontal' | 'vertical'; component?: React.ElementType }>(({ orientation }) => ({
  display: 'flex',
  flexDirection: orientation === 'horizontal' ? 'row' : 'column',
  // Use flex-start to align all step circles at the same vertical position
  alignItems: 'flex-start',
}));

const StepItem = styled(Box, {
  shouldForwardProp: (prop) => !['orientation', 'isLast'].includes(prop as string),
})<{ orientation: 'horizontal' | 'vertical'; isLast: boolean }>(({ orientation, isLast }) => ({
  display: 'flex',
  // For horizontal: row layout so connector appears beside step content
  // For vertical: column layout so connector appears below step content
  flexDirection: orientation === 'horizontal' ? 'row' : 'column',
  // For horizontal: flex-start to keep circles aligned at top
  // For vertical: center to align connector with centered circle
  alignItems: orientation === 'horizontal' ? 'flex-start' : 'center',
  flex: orientation === 'horizontal' && !isLast ? 1 : 'none',
  // Horizontal, the last step takes an equal share capped at its own width:
  // on desktop that IS its own width, as `none` gave; on a phone it lets the
  // last step give up room instead of pushing the row past the viewport.
  ...(orientation === 'horizontal' && isLast && { flex: '1 1 0%', maxWidth: 'max-content' }),
  position: 'relative',
  // For vertical: ensure consistent width for proper centering
  ...(orientation === 'vertical' && {
    width: '100%',
  }),
}));


/** The circle's fill and digit ink, at rest and under the pointer. */
function circlePaint(theme: Theme, lit: boolean) {
  const { primary, text } = theme.palette;
  const fills = lit ? { idle: primary.main, hover: themeHoverFill(theme, primary) } : stepFills(theme);
  const ink = lit ? primary.contrastText : text.primary;
  const inkOn = (fill: string) => stepInkOver(theme, fill, ink, inkPair(theme));
  return {
    rest: { backgroundColor: fills.idle, color: lit ? ink : inkOn(fills.idle) },
    hover: { backgroundColor: fills.hover, color: lit ? ink : inkOn(fills.hover) },
  };
}

const StepButton = styled(Button, {
  shouldForwardProp: (prop) =>
    !['isActive', 'isCompleted', 'clickable', 'stepSize', 'orientation'].includes(prop as string),
})<{
  isActive: boolean;
  isCompleted: boolean;
  clickable: boolean;
  stepSize: SizeValue;
  orientation: 'horizontal' | 'vertical';
}>(
  ({ theme, isActive, isCompleted, clickable, stepSize, orientation }) => {
    const paint = circlePaint(theme, isActive || isCompleted);
    // A filled circle, so it takes the filled Button's focus and press (FUT-7124): a ring
    // instead of the pulsate, and a ripple under the digit that moves the fill away from it.
    const press = ({ color, backgroundColor }: typeof paint.rest) =>
      pressRippleStyles(theme, 'solid', color, backgroundColor);
    return {
      minWidth: rem(theme, CIRCLE_SIZE[stepSize]),
      width: rem(theme, CIRCLE_SIZE[stepSize]),
      height: rem(theme, CIRCLE_SIZE[stepSize]),
      borderRadius: '50%',
      padding: 0,
      ...paint.rest,
      ...rippleUnderLabelStyles(),
      ...press(paint.rest),
      ...focusRingStyles(theme, 'solid'),
      // Vertical: a focused circle keeps its ring close and does not grow, off the label.
      ...(orientation === 'vertical' ? { '&&&.Mui-focusVisible, &&&:focus-visible': { outlineOffset: 0, transform: 'none' } } : {}),
      cursor: clickable ? 'pointer' : 'default',
      pointerEvents: clickable ? 'auto' : 'none',
      transition: theme.transitions.create(['background-color', 'transform'], {
        duration: theme.transitions.duration.short,
      }),
      '&:hover': clickable ? { ...paint.hover, ...press(paint.hover), transform: 'scale(1.05)' } : {},
      '&:disabled': {
        backgroundColor: stepFills(theme).disabled,
        color: theme.palette.text.disabled,
      },
    };
  },
);

const StepConnector = styled(Box, {
  shouldForwardProp: (prop) =>
    !['orientation', 'isCompleted', 'size'].includes(prop as string),
})<{ orientation: 'horizontal' | 'vertical'; isCompleted: boolean; size: SizeValue }>(
  ({ theme, orientation, isCompleted, size }) => ({
    backgroundColor: isCompleted ? theme.palette.primary.main : stepFills(theme).idle,
    transition: theme.transitions.create('background-color', {
      duration: theme.transitions.duration.short,
    }),
    ...(orientation === 'horizontal'
      ? {
          flex: 1,
          height: rem(theme, 2),
          // Vertically centered on the circle (circle/2 - 1 for the 2px line).
          marginTop: rem(theme, CIRCLE_SIZE[size] / 2 - 1),
          marginLeft: rem(theme, 8),
          marginRight: rem(theme, 8),
          // Only binds when the row is squeezed: a phone keeps a short dash.
          minWidth: rem(theme, CONNECTOR_MIN),
        }
      : {
          width: rem(theme, 2),
          height: rem(theme, 32),
          marginTop: rem(theme, 8),
          marginBottom: rem(theme, 8),
          // Use margin auto to center horizontally
          marginLeft: 'auto',
          marginRight: 'auto',
        }),
  }),
);

const StepLabel = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'orientation',
})<{ orientation: 'horizontal' | 'vertical' }>(({ theme, orientation }) => ({
  textAlign: 'center',
  marginTop: orientation === 'horizontal' ? rem(theme, 8) : 0,
  // Last resort only: a single word wider than the whole row may break.
  overflowWrap: orientation === 'horizontal' ? 'break-word' : undefined,
  // Positioned, a vertical label paints over the focus ring's halo (FUT-7124); nothing moves.
  position: orientation === 'vertical' ? 'relative' : undefined,
}));

type StepSize = SizeValue;
type LabelVariant = 'caption' | 'body2';

/** Space-joined state classes for a step (active / completed / optional). */
function stepClasses(isActive: boolean, isCompleted: boolean, optional?: boolean): string {
  return [
    isActive && 'stepper-step-active',
    isCompleted && 'stepper-step-completed',
    optional && 'stepper-step-optional',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * The circle content-column width per orientation/size. On a phone the column
 * may shrink to its longest word, never inside one ("pagame / nto"), and the
 * connectors give up the rest; from `sm` up the floor is the size's stop, as
 * it always was, so a desktop row is unchanged.
 */
function contentSx(orientation: 'horizontal' | 'vertical', size: StepSize) {
  return orientation === 'horizontal'
    ? (theme: Theme) => ({
        minWidth: 'min-content',
        [theme.breakpoints.up('sm')]: { minWidth: rem(theme, STEP_MIN_WIDTH[size]) },
        maxWidth: rem(theme, 150),
        flex: '0 1 auto',
      })
    : { flexShrink: 0 };
}

interface StepPartProps {
  labels: StepperLabels;
  step: Step;
  index: number;
  isActive: boolean;
  size: StepSize;
  labelVariant: LabelVariant;
}

/** The step circle: a check when completed, otherwise the 1-based index. */
const StepCircle: React.FC<
  StepPartProps & {
    isCompleted: boolean;
    isClickable: boolean;
    orientation: 'horizontal' | 'vertical';
    onClick: () => void;
  }
> = ({ step, index, isActive, isCompleted, isClickable, orientation, size, labelVariant, onClick, labels }) => {
  return (
    <StepButton
      isActive={isActive}
      isCompleted={isCompleted}
      clickable={isClickable}
      stepSize={size}
      orientation={orientation}
      onClick={onClick}
      disabled={step.disabled}
      aria-current={isActive ? 'step' : undefined}
      aria-label={stepAriaLabel(labels, index, step, isActive, isCompleted)}
      data-testid={`stepper-step-icon-${index}`}
      focusRipple={focusRippleFor('solid')}
    >
      {isCompleted ? (
        <CheckCircle sx={{ fontSize: sxRem(STEP_ICON_SIZE[size]) }} />
      ) : (
        <Typography variant={labelVariant} fontWeight="bold">
          {index + 1}
        </Typography>
      )}
    </StepButton>
  );
};

/** The step label block: title, optional marker, and description. */
const StepLabelBlock: React.FC<StepPartProps & { orientation: 'horizontal' | 'vertical' }> = ({
  step,
  index,
  isActive,
  orientation,
  size,
  labelVariant,
  labels,
}) => (
  <StepLabel
    orientation={orientation}
    data-testid={`stepper-step-label-${index}`}
    sx={size === 'sm' && orientation === 'horizontal' ? { mt: sxRem(2) } : undefined}
  >
    <Typography
      variant={labelVariant}
      fontWeight={isActive ? 'bold' : 'normal'}
      color={isActive ? 'primary' : 'textPrimary'}
    >
      {step.label}
      {/* A break opportunity with no width: a narrow column may put the marker
          on its own line instead of welding it to the label's last word. */}
      {step.optional && <wbr />}
      {step.optional && (
        <Typography component="span" variant="caption" color="textSecondary" sx={{ ml: 1 }}>
          ({labels.optional})
        </Typography>
      )}
    </Typography>
    {step.description && (
      <Typography variant="caption" color="textSecondary" display="block">
        {step.description}
      </Typography>
    )}
  </StepLabel>
);

const StepperItem: React.FC<StepItemProps> = ({
  step,
  index,
  isActive,
  isCompleted,
  isLast,
  orientation,
  size,
  variant,
  clickable,
  onStepClick,
  renderConnector,
  nextStep,
  labels,
}) => {
  const labelVariant: LabelVariant = size === 'sm' ? 'caption' : 'body2';
  const isClickable = stepIsClickable(Boolean(clickable), step.disabled, variant, isActive);
  const handleStepClick = () => {
    if (isClickable && onStepClick) onStepClick(step.id);
  };
  const connector =
    renderConnector && nextStep ? (
      renderConnector(step, nextStep, { completed: isCompleted, active: isActive })
    ) : (
      <StepConnector orientation={orientation} isCompleted={isCompleted} size={size} data-testid={`stepper-connector-${index}`} />
    );

  return (
    <StepItem
      orientation={orientation}
      isLast={isLast}
      role="listitem"
      data-testid={`stepper-step-${index}`}
      className={stepClasses(isActive, isCompleted, step.optional)}
    >
      <Box
        display="flex"
        flexDirection="column"
        alignItems="center"
        data-testid={`stepper-step-content-${index}`}
        sx={contentSx(orientation, size)}
      >
        <StepCircle
          step={step}
          index={index}
          isActive={isActive}
          isCompleted={isCompleted}
          isClickable={isClickable}
          orientation={orientation}
          size={size}
          labelVariant={labelVariant}
          labels={labels}
          onClick={handleStepClick}
        />
        <StepLabelBlock
          step={step}
          index={index}
          isActive={isActive}
          orientation={orientation}
          size={size}
          labelVariant={labelVariant}
          labels={labels}
        />
      </Box>
      {!isLast && connector}
    </StepItem>
  );
};

export const Stepper: React.FC<StepperProps> = ({
  steps,
  activeId,
  completed = new Set(),
  orientation = 'horizontal',
  size = 'md',
  variant = 'linear',
  onStepChange,
  clickable,
  renderConnector,
  labels: labelOverrides,
  className,
  'data-testid': rawTestId,
  dataTestId: camelTestId,
  testID,
}) => {
  const dataTestId = rawTestId ?? camelTestId ?? testID;
  const labels = resolveLabels(EN_US_UI_LABELS.stepper, labelOverrides);
  // Determine clickable behavior
  const isClickable = clickable ?? variant === 'non-linear';

  return (
    <StepperRoot
      component="ol"
      orientation={orientation}
      className={className}
      data-testid={dataTestId || 'stepper-container'}
      sx={{
        listStyle: 'none',
        padding: 0,
        margin: 0,
      }}
    >
      {steps.map((step, index) => {
        const isActive = step.id === activeId;
        const isCompleted = completed.has(step.id);
        const isLast = index === steps.length - 1;
        const nextStep = !isLast ? steps[index + 1] : undefined;

        return (
          <StepperItem
            key={step.id}
            step={step}
            index={index}
            isActive={isActive}
            isCompleted={isCompleted}
            isLast={isLast}
            orientation={orientation}
            size={size}
            variant={variant}
            clickable={isClickable}
            onStepClick={onStepChange}
            renderConnector={renderConnector}
            nextStep={nextStep}
            labels={labels}
          />
        );
      })}
    </StepperRoot>
  );
};