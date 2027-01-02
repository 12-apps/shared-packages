/** The native `WorkflowStep` reads at the number its theme declares on every surface that paints itself (FUT-8234). */
import { workflowStepDraws } from './workflowStep-ink.cases';
import { keepsItsInkWhenOff } from './workflowStep-off.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { WorkflowStep } from '../WorkflowStep.native';

readsEverywhere(nativeShell, workflowStepDraws(WorkflowStep));
keepsItsInkWhenOff(nativeShell, WorkflowStep);
