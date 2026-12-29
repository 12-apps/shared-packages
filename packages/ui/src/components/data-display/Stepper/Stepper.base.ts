import type { ReactNode } from 'react';

import type { StepperLabels } from '../../../copy/labels';
import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR. No MUI and no react-native here: this
 * file is in both declaration outputs. The web adds `className`.
 */
export interface Step {
  id: string;
  label: string;
  description?: string;
  optional?: boolean;
  disabled?: boolean;
}

export interface ConnectorState {
  completed: boolean;
  active: boolean;
}

export interface StepperBaseProps {
  /** The words the stepper adds to your step labels; the English pack answers for any key left out. */
  labels?: Partial<StepperLabels>;
  /** Array of step configurations defining the stepper flow */
  steps: Step[];
  /** ID of the currently active step */
  activeId: string;
  /** Set of step IDs that have been completed */
  completed?: Set<string>;
  /** Display orientation of the stepper. @default 'horizontal' */
  orientation?: 'horizontal' | 'vertical';
  /**
   * Visual size of the step circles + labels. `'sm'` is a compact variant that
   * takes far less vertical space — useful above the fold on mobile checkouts.
   * @default 'md'
   */
  size?: SizeValue;
  /**
   * A horizontal row in a narrow place (a card, a side panel): every label at
   * 11px, a column that may shrink under its size's floor, and connectors with
   * 6px either side. The circles keep their `size`. A vertical stepper takes
   * only the smaller labels.
   * @default false
   */
  dense?: boolean;
  /**
   * Navigation variant controlling step access
   * - 'linear': Users can only progress to next step after completing current
   * - 'non-linear': Users can jump to any enabled step
   * @default 'linear'
   */
  variant?: 'linear' | 'non-linear';
  /** Callback fired when a step is clicked or navigated to */
  onStepChange?: (id: string) => void;
  /** Whether steps are clickable for navigation. @default false for linear, true for non-linear */
  clickable?: boolean;
  /** Custom connector renderer between steps */
  renderConnector?: (from: Step, to: Step, state: ConnectorState) => ReactNode;
  /** Test identifier of the list (default `stepper-container`); parts are `stepper-step-<i>`, `-icon-<i>`, `-label-<i>`, `stepper-connector-<i>`. */
  'data-testid'?: string;
  dataTestId?: string;
  testID?: string;
}
