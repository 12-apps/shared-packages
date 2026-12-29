import type { StepperLabels } from '../../../copy/labels';
import type { SizeValue } from '../../../tokens/scales';
import type { Step, StepperBaseProps } from './Stepper.base';

export type { ConnectorState, Step, StepperBaseProps } from './Stepper.base';

export interface StepperProps extends StepperBaseProps {
  /** Additional CSS class name (web only). */
  className?: string;
}

export interface StepItemProps {
  step: Step;
  index: number;
  isActive: boolean;
  isCompleted: boolean;
  isLast: boolean;
  orientation: 'horizontal' | 'vertical';
  size: SizeValue;
  dense: boolean;
  variant: 'linear' | 'non-linear';
  clickable: boolean;
  onStepClick?: (id: string) => void;
  renderConnector?: StepperProps['renderConnector'];
  nextStep?: Step;
  labels: StepperLabels;
}