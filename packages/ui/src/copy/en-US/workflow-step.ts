import type { UiLabels } from '../labels';

export const EN_US_WORKFLOW_STEP_LABELS: UiLabels['workflowStep'] = {
  step: (position, title) => `Step ${position}: ${title}`,
  progress: (position, total) => `Step ${position} of ${total}`,
};
