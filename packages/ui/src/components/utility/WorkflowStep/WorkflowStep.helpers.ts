import type { Theme } from '@mui/material/styles/index.js';

import type { StepColors, StepPalette, StepState } from './WorkflowStep.paint';
import { neutralStepPalette, stepColorsFor } from './WorkflowStep.paint';
import type { WorkflowStepProps } from './WorkflowStep.types';
import { inkPair } from '../../../tokens/ink';
import { paletteKey } from '../../../tokens/scales';

export { indicatorSizeFor } from './WorkflowStep.metrics';
export { pendingFill } from './WorkflowStep.paint';
export type { StepColors } from './WorkflowStep.paint';
export {
  progressValueRange,
  progressValueText,
  resolveWorkflowStepProps,
  withDerivedStatus,
  workflowLabels,
} from './WorkflowStep.logic';
export type { ProgressValueRange } from './WorkflowStep.logic';

type StepColor = NonNullable<WorkflowStepProps['color']>;

/**
 * The step's colour pair, keyed through `paletteKey` so `danger` reads MUI's
 * `error` (the palette has no `danger`). `neutral` lands on `grey`, a ramp with
 * no `main`, so its pair is derived from the ramp — with the contrast computed,
 * not assumed.
 */
export const stepPalette = (theme: Theme, color?: StepColor): StepPalette => {
  const key = paletteKey(color || 'primary');
  if (key === 'grey') return neutralStepPalette(theme);

  return theme.palette[key];
};

/**
 * An indicator is one of four things, in priority order: failed, done, the step
 * you are on, or still ahead. Only the active one respects `variant` — an active
 * outlined step stays hollow with a coloured rim.
 */
export const stepColors = (theme: Theme, palette: StepPalette, state: StepState): StepColors =>
  stepColorsFor(theme, palette, theme.palette.error, state, inkPair(theme));
