import type { UiLabels } from '../labels';

export const EN_US_STEPPER_LABELS: UiLabels['stepper'] = {
  step: (position, label) => `Step ${position}: ${label}`,
  optional: "optional",
  completed: "completed",
  current: "current",
};
