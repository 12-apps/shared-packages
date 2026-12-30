import type { UiLabels } from './labels';

export const PT_BR_STEPPER_LABELS: UiLabels['stepper'] = {
  step: (position, label) => `Etapa ${position}: ${label}`,
  optional: "opcional",
  completed: "concluída",
  current: "atual",
};
