import { keepsItsStrongestDigit } from './step-digit.cases';
import { nativeShell } from '../../../test-utils/__tests__/contrast-shell.native';
import { Stepper } from '../../data-display/Stepper/Stepper.native';
import { WorkflowStep } from '../../utility/WorkflowStep/WorkflowStep.native';

keepsItsStrongestDigit(nativeShell, { Stepper, WorkflowStep }, { ahead: 'rgb(255, 255, 255)', off: 'rgba(255, 255, 255, 0.5)' });
