import { keepsItsStrongestDigit } from './step-digit.cases';
import { webShell } from '../../../test-utils/__tests__/contrast-shell';
import { Stepper } from '../../data-display/Stepper/Stepper';
import { WorkflowStep } from '../../utility/WorkflowStep/WorkflowStep';

keepsItsStrongestDigit(webShell, { Stepper, WorkflowStep }, { ahead: '#FFFDF8', off: 'rgba(255, 253, 248, 0.5)' });
