/** The web `WorkflowStep` reads at the number its theme declares on every surface that paints itself (FUT-8234). */
import { workflowStepDraws } from './workflowStep-ink.cases';
import { readsEverywhere } from '../../../../test-utils/contrast-grid';
import { webShell } from '../../../../test-utils/contrast-shell';
import { WorkflowStep } from '../WorkflowStep';

readsEverywhere(webShell, workflowStepDraws(WorkflowStep));
