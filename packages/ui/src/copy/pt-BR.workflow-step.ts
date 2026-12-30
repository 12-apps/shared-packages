import type { UiLabels } from './labels';

export const PT_BR_WORKFLOW_STEP_LABELS: UiLabels['workflowStep'] = {
  step: (position, title) => `Etapa ${position}: ${title}`,
  progress: (position, total) => `Etapa ${position} de ${total}`,
};
