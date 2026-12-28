import type { ComponentProps } from 'react';

import type { WorkflowStepBaseProps } from './WorkflowStep.base';

export type {
  StepConnectorProps,
  StepContentProps,
  StepIndicatorProps,
  WorkflowStepBaseProps,
  WorkflowStepColor,
  WorkflowStepItem,
  WorkflowStepOrientation,
  WorkflowStepSize,
  WorkflowStepStatus,
  WorkflowStepVariant,
} from './WorkflowStep.base';

/**
 * Props for the WorkflowStep component
 */
export interface WorkflowStepProps
  extends Omit<ComponentProps<'div'>, 'onError' | 'color'>,
    WorkflowStepBaseProps {
  /** Additional CSS class names */
  className?: string;
  /** Inline styles */
  style?: React.CSSProperties;
}
