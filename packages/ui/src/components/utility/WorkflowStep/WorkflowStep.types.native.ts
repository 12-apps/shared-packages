import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { WorkflowStepBaseProps } from './WorkflowStep.base';
import type { TestIdProps } from '../../../platform/test-id';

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
 * The native `WorkflowStep`: the shared contract, plus a `View`'s own props
 * where they do not overlap. The web's `className` and CSS `style` have no
 * native meaning: `style` takes a `ViewStyle` here (NATIVE-NOTES.md).
 */
export type WorkflowStepProps = WorkflowStepBaseProps &
  Omit<ViewProps, keyof WorkflowStepBaseProps | 'style'> &
  Pick<TestIdProps, 'testID'> & {
    style?: StyleProp<ViewStyle>;
  };
