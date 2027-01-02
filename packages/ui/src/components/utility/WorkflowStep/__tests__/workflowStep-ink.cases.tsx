import type * as React from 'react';

import type { Draws } from '../../../../test-utils/__tests__/contrast-grid';
import type { WorkflowStepBaseProps, WorkflowStepItem } from '../WorkflowStep.base';

const COLOURS = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'] as const;
/** The colours each variant is drawn in: every one where it writes a word in that colour or on it, one where it only draws a line. */
const DRAWN = { default: COLOURS, filled: COLOURS, minimal: ['primary'], outlined: ['primary'] } as const;

const STEPS: WorkflowStepItem[] = [
  { title: 'Done', description: 'yesterday', status: 'completed' },
  { title: 'Now', description: 'today', status: 'current' },
  { title: 'Failed', status: 'error' },
  { title: 'Ahead', description: 'later', status: 'pending' },
];

/** A bar of every state, in each variant. */
export const workflowStepDraws = (WorkflowStep: React.ComponentType<WorkflowStepBaseProps>): Draws => ({
  ...Object.fromEntries(
    (['default', 'filled', 'minimal', 'outlined'] as const).flatMap((variant) =>
      DRAWN[variant].map((color) => [`${variant} ${color}`, <WorkflowStep key={color} steps={STEPS} currentStep={1} variant={variant} color={color} interactive showIcons={false} />]),
    ),
  ),
  'off default': <WorkflowStep steps={STEPS} currentStep={1} interactive disabled />,
});
