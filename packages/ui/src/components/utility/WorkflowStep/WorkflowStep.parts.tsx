import Box from '@mui/material/Box/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import React, { forwardRef, useCallback } from 'react';

import type { StepColors } from './WorkflowStep.helpers';
import { indicatorSizeFor, paintsOwnGround, pendingFill, pendingTyped, rimShade, stepColors, stepPalette, workflowLabels } from './WorkflowStep.helpers';
import type {
  StepConnectorProps,
  StepContentProps,
  StepIndicatorProps,
  WorkflowStepProps,
} from './WorkflowStep.types';
import { OnPageTheme } from '../../../provider/PageTheme';
import { heldOpacity } from '../../../tokens/held-line';
import { rem } from '../../../tokens/relative';

// `outlined` lays the page's paper inside a coloured rim, and writes on it in the page's ink;
// the other three fill it and differ only in what border they keep.
const indicatorVariantStyles = (
  theme: Theme,
  variant: WorkflowStepProps['variant'],
  { backgroundColor, borderColor, textColor }: StepColors,
): CSSObject => {
  if (variant === 'outlined') {
    return {
      border: `${rem(theme, 2)} solid ${borderColor}`,
      backgroundColor: theme.palette.background.paper,
      color: theme.palette.text.primary,
    };
  }

  const filled = { backgroundColor, color: textColor };

  switch (variant) {
    case 'filled':
      return filled;
    case 'minimal':
      return { ...filled, border: 'none' };
    case 'default':
      return { ...filled, border: `1px solid ${borderColor}` };
    default:
      return {};
  }
};

const StepItem = styled(Box, {
  shouldForwardProp: (prop) => !['orientation', 'isLast'].includes(prop as string),
})<{
  orientation: WorkflowStepProps['orientation'];
  isLast: boolean;
}>(({ orientation, isLast }) => ({
  display: 'flex',
  flexDirection: orientation === 'vertical' ? 'column' : 'row',
  alignItems: orientation === 'vertical' ? 'flex-start' : 'center',
  flex: orientation === 'horizontal' && !isLast ? 1 : 'none',
  position: 'relative',
  minWidth: 0, // Allow content to shrink
}));

const StepIndicator = styled(Box, {
  shouldForwardProp: (prop) => !['size', 'variant', 'color', 'isActive', 'isCompleted', 'isError', 'interactive', 'animated', 'disabled', 'ring', 'rim', 'around'].includes(prop as string),
})<{
  size: WorkflowStepProps['size'];
  variant: WorkflowStepProps['variant'];
  color: WorkflowStepProps['color'];
  isActive: boolean;
  isCompleted: boolean;
  isError: boolean;
  interactive: boolean;
  animated: boolean;
  disabled: boolean;
  /** The focus ring, drawn outside the circle and so in the colours of what holds it. */
  ring: string;
  /** A coloured rim on the circle's own paper, where it is not the page's shade. */
  rim?: string;
  /** The theme of what holds the circle, where its fill is seen. */
  around: Theme;
}>(({ theme, size, variant, color, isActive, isCompleted, isError, interactive, animated, disabled, ring, rim, around }) => {
  const indicatorSize = indicatorSizeFor(size);
  const palette = stepPalette(theme, color);
  const { backgroundColor, borderColor, textColor } = stepColors(theme, palette, {
    isActive,
    isCompleted,
    isError,
    variant,
  }, around);

  return {
    width: rem(theme, indicatorSize),
    height: rem(theme, indicatorSize),
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: rem(theme, 12),
    fontWeight: theme.typography.fontWeightMedium,
    cursor: interactive && !disabled ? 'pointer' : 'default',
    transition: animated
      ? theme.transitions.create(['background-color', 'border-color', 'transform'], {
          duration: theme.transitions.duration.short,
        })
      : 'none',
    flexShrink: 0,

    ...indicatorVariantStyles(theme, variant, { backgroundColor, borderColor: rim ?? borderColor, textColor }),

    // Interactive states
    ...(interactive && !disabled && {
      '&:hover': {
        transform: 'scale(1.1)',
        boxShadow: theme.shadows[2],
      },
      '&:focus-visible': {
        outline: `${rem(theme, 2)} solid ${ring}`,
        outlineOffset: rem(theme, 2),
      },
    }),

    // Disabled state
    ...(disabled && {
      opacity: 0.5,
      cursor: 'not-allowed',
    }),
  };
});

const StepContent = styled(Box, {
  shouldForwardProp: (prop) => !['orientation', 'interactive', 'disabled'].includes(prop as string),
})<{
  orientation: WorkflowStepProps['orientation'];
  interactive: boolean;
  disabled: boolean;
}>(({ theme, orientation, disabled }) => ({
  display: 'flex',
  flexDirection: 'column',
  alignItems: orientation === 'vertical' ? 'flex-start' : 'center',
  textAlign: orientation === 'vertical' ? 'left' : 'center',
  marginTop: orientation === 'vertical' ? theme.spacing(1) : theme.spacing(0.5),
  marginLeft: orientation === 'horizontal' ? theme.spacing(1) : 0,
  // Inert (FUT-2773): the content block has no click handling of its own —
  // the indicator is the step's one interactive element — so its cursor
  // never claims to be clickable, whatever `interactive` says.
  cursor: 'default',
  minWidth: 0,
  flex: 1,

  '& .step-title': {
    fontSize: rem(theme, 14),
    fontWeight: theme.typography.fontWeightMedium,
    color: theme.palette.text.primary,
    marginBottom: theme.spacing(0.5),
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    maxWidth: '100%',
  },

  '& .step-description': {
    fontSize: rem(theme, 12),
    color: theme.palette.text.secondary,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    maxWidth: '100%',
  },

  ...(disabled && {
    opacity: 0.5,
  }),
}));

const StepConnector = styled(Box, {
  shouldForwardProp: (prop) => !['orientation', 'isCompleted', 'color', 'variant', 'animated'].includes(prop as string),
})<{
  orientation: WorkflowStepProps['orientation'];
  isCompleted: boolean;
  color: WorkflowStepProps['color'];
  variant: WorkflowStepProps['variant'];
  animated: boolean;
}>(({ theme, orientation, isCompleted, color, variant, animated }) => {
  const connectorColor = isCompleted ? stepPalette(theme, color).main : pendingFill(theme);

  return {
    flex: 1,
    position: 'relative',

    ...(orientation === 'horizontal' && {
      height: rem(theme, 2),
      backgroundColor: connectorColor,
      margin: `0 ${theme.spacing(1)}`,
      minWidth: theme.spacing(2),
    }),

    ...(orientation === 'vertical' && {
      width: rem(theme, 2),
      backgroundColor: connectorColor,
      minHeight: theme.spacing(3),
      marginLeft: theme.spacing(2),
      position: 'absolute',
      left: '50%',
      transform: 'translateX(-50%)',
      top: '100%',
    }),

    transition: animated
      ? theme.transitions.create('background-color', {
          duration: theme.transitions.duration.short,
        })
      : 'none',

    ...(variant === 'minimal' && {
      opacity: heldOpacity(theme, { drawn: connectorColor, typed: isCompleted ? connectorColor : pendingTyped(theme) }, 0.6),
    }),
  };
});

type IndicatorContent = Pick<StepIndicatorProps, 'step' | 'index' | 'isCompleted' | 'isError' | 'showNumbers' | 'showIcons' | 'completedIcon' | 'errorIcon'>;

/** What the circle holds: the state's icon, else the step's, else its number. */
const indicatorContent = ({ step, index, isCompleted, isError, showNumbers, showIcons, completedIcon, errorIcon }: IndicatorContent): React.ReactNode => {
  if (isError && errorIcon) return errorIcon;
  if (isCompleted && completedIcon) return completedIcon;
  if (showIcons && step.icon) return step.icon;
  return showNumbers ? index + 1 : null;
};

/**
 * Individual step indicator component
 */
const StepIndicatorComponent = forwardRef<HTMLDivElement, StepIndicatorProps>(({
  step,
  index,
  isActive,
  isCompleted,
  isError,
  variant,
  color,
  size,
  showNumbers,
  showIcons,
  completedIcon,
  errorIcon,
  interactive,
  animated,
  disabled,
  onClick,
  labels,
  'data-testid': dataTestId,
}, ref) => {
  const isDisabled = Boolean(disabled || step.disabled);
  const around = useTheme();
  const ring = stepPalette(around, color).main;
  const state = { isActive, isCompleted, isError, variant };

  const handleClick = useCallback(() => {
    if (interactive && !isDisabled && onClick) {
      onClick(index, step);
    }
  }, [interactive, isDisabled, onClick, index, step]);

  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    if (interactive && !isDisabled && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      if (onClick) {
        onClick(index, step);
      }
    }
  }, [interactive, isDisabled, onClick, index, step]);

  return (
    <OnPageTheme paper={paintsOwnGround(state)}>
      <StepIndicator
        ref={ref}
        ring={ring}
        rim={rimShade(around, color, state)}
        around={around}
        size={size}
        variant={variant}
        color={color}
        isActive={isActive}
        isCompleted={isCompleted}
        isError={isError}
        interactive={interactive}
        animated={animated}
        disabled={isDisabled}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        role={interactive ? 'button' : undefined}
        tabIndex={!interactive ? undefined : isDisabled ? -1 : 0}
        aria-label={workflowLabels(labels).step(index + 1, step.title)}
        aria-current={isActive ? 'step' : undefined}
        aria-disabled={interactive && isDisabled ? true : undefined}
        data-testid={dataTestId}
      >
        {indicatorContent({ step, index, isCompleted, isError, showNumbers, showIcons, completedIcon, errorIcon })}
      </StepIndicator>
    </OnPageTheme>
  );
});

StepIndicatorComponent.displayName = 'StepIndicator';

/**
 * Step connector component
 */
const StepConnectorComponent = forwardRef<HTMLDivElement, StepConnectorProps>(({
  isCompleted,
  orientation,
  variant,
  color,
  // Defaults to the connector's own prior, unconditional behaviour (FUT-2773):
  // an external caller building a `StepConnectorProps` value that predates
  // this field keeps the transition it always had.
  animated = true,
  'data-testid': dataTestId,
}, ref) => (
  <StepConnector
    ref={ref}
    orientation={orientation}
    isCompleted={isCompleted}
    color={color}
    variant={variant}
    animated={animated}
    data-testid={dataTestId}
  />
));

StepConnectorComponent.displayName = 'StepConnector';

/**
 * Step content component.
 *
 * Inert on purpose (FUT-2773): the indicator is the step's one focusable
 * `role="button"` element — it already carries `aria-label="Step N: <title>"`
 * — so the title/description block gets no `role`, `tabIndex`, click or key
 * handling of its own. Two independently-interactive elements per step gave
 * assistive tech two tab stops for what a caller means as a single control.
 */
const StepContentComponent = forwardRef<HTMLDivElement, StepContentProps>(({
  step,
  orientation,
  interactive,
  disabled,
  'data-testid': dataTestId,
}, ref) => (
  <StepContent
    ref={ref}
    orientation={orientation}
    interactive={interactive}
    disabled={Boolean(disabled || step.disabled)}
    data-testid={dataTestId}
  >
    <div className="step-title">{step.title}</div>
    {step.description && (
      <div className="step-description">{step.description}</div>
    )}
  </StepContent>
));

StepContentComponent.displayName = 'StepContent';

/**
 * A plain wrapper around the styled row. Exporting the styled component itself
 * trips TS2742 — its inferred type names a pnpm-internal @mui/system path.
 */
export const StepItemRow: React.FC<{
  orientation: WorkflowStepProps['orientation'];
  isLast: boolean;
  children: React.ReactNode;
}> = ({ orientation, isLast, children }) => (
  <StepItem orientation={orientation} isLast={isLast}>
    {children}
  </StepItem>
);

export { StepConnectorComponent, StepContentComponent, StepIndicatorComponent };
