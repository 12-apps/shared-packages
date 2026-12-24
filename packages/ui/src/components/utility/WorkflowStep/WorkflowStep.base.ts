import type { ReactNode } from 'react';

import type { WorkflowStepLabels } from '../../../copy/labels';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR. No MUI and no react-native here: this
 * file is in both declaration outputs. The web adds the `<div>`'s props,
 * `className` and a CSS `style`; the native build adds a `ViewStyle`.
 */

/** Status of an individual workflow step */
export type WorkflowStepStatus = 'pending' | 'current' | 'completed' | 'error';

/** Visual variant of the workflow step component */
export type WorkflowStepVariant = 'default' | 'minimal' | 'outlined' | 'filled';

/** Layout orientation of the workflow steps */
export type WorkflowStepOrientation = 'horizontal' | 'vertical';

/** Color theme for the workflow step component */
export type WorkflowStepColor = ColorValue;

/** Size variant for step indicators */
export type WorkflowStepSize = SizeValue;

/**
 * Individual step item configuration
 */
export interface WorkflowStepItem {
  /** The title of the step */
  title: string;
  /** Optional description text for the step */
  description?: string;
  /** Current status of the step */
  status: WorkflowStepStatus;
  /** Optional custom icon for the step */
  icon?: ReactNode;
  /** Whether this step is disabled */
  disabled?: boolean;
  /** Optional data attribute for testing */
  'data-testid'?: string;
}

/**
 * The props both renderers read.
 */
export interface WorkflowStepBaseProps {
  /** Array of step objects defining the workflow */
  steps: WorkflowStepItem[];
  /** Index of the currently active step (0-based) */
  currentStep?: number;
  /** Visual style variant */
  variant?: WorkflowStepVariant;
  /** Layout orientation */
  orientation?: WorkflowStepOrientation;
  /** Theme color */
  color?: WorkflowStepColor;
  /** Size of step indicators */
  size?: WorkflowStepSize;
  /** Whether to show progress bar between steps */
  showProgress?: boolean;
  /** Enable transition animations */
  animated?: boolean;
  /** Allow clicking on steps to navigate */
  interactive?: boolean;
  /** Show step numbers in indicators */
  showNumbers?: boolean;
  /** Show custom icons for each step */
  showIcons?: boolean;
  /** Custom icon for completed steps (overrides step-specific icons) */
  completedIcon?: ReactNode;
  /** Custom icon for error steps (overrides step-specific icons) */
  errorIcon?: ReactNode;
  /** Callback when a step is clicked (only called if interactive=true) */
  onStepClick?: (stepIndex: number, step: WorkflowStepItem) => void;
  /** Disable all interactions */
  disabled?: boolean;
  /**
   * The indicators' accessible names and the progressbar's value text. Any key
   * left out keeps its English wording; a host passes
   * `UI_LABELS[locale].workflowStep`.
   */
  labels?: Partial<WorkflowStepLabels>;
  /** Data attribute for testing */
  'data-testid'?: string;
}

/**
 * Props for individual step indicator
 */
export interface StepIndicatorProps {
  step: WorkflowStepItem;
  index: number;
  isActive: boolean;
  isCompleted: boolean;
  isError: boolean;
  variant: WorkflowStepVariant;
  color: WorkflowStepColor;
  size: WorkflowStepSize;
  showNumbers: boolean;
  showIcons: boolean;
  completedIcon?: ReactNode;
  errorIcon?: ReactNode;
  interactive: boolean;
  animated: boolean;
  disabled: boolean;
  onClick?: (index: number, step: WorkflowStepItem) => void;
  /** Names the indicator; English when omitted. */
  labels?: Partial<WorkflowStepLabels>;
  'data-testid'?: string;
}

/**
 * Props for step connector/progress line
 */
export interface StepConnectorProps {
  isCompleted: boolean;
  orientation: WorkflowStepOrientation;
  variant: WorkflowStepVariant;
  color: WorkflowStepColor;
  /**
   * Gates the connector's colour transition (FUT-2773), the same way the
   * indicator's already did. Optional and defaults to `true` — the
   * connector's own prior, unconditional behaviour — so an external caller
   * that already builds a `StepConnectorProps`-typed value without this
   * field keeps rendering exactly as it did before this field existed.
   */
  animated?: boolean;
  'data-testid'?: string;
}

/**
 * Props for step content (title and description)
 */
export interface StepContentProps {
  step: WorkflowStepItem;
  /** @deprecated Unused since FUT-2773 — the content block is inert and no longer keyed off it. */
  index: number;
  orientation: WorkflowStepOrientation;
  interactive: boolean;
  disabled: boolean;
  /** @deprecated Unused since FUT-2773 — the content block is inert and never calls this itself; the indicator is the step's one interactive element. */
  onClick?: (index: number, step: WorkflowStepItem) => void;
  'data-testid'?: string;
}
