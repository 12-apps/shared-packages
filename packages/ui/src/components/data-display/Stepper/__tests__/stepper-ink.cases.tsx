import type * as React from 'react';

import type { Draws } from '../../../../test-utils/__tests__/contrast-grid';
import type { Step, StepperBaseProps } from '../Stepper.base';

const STEPS: Step[] = [
  { id: 'a', label: 'Done', description: 'yesterday' },
  { id: 'b', label: 'Now', description: 'today' },
  { id: 'c', label: 'Ahead', description: 'later', optional: true },
];

/** A stepper with a step done, one active and one ahead, in each layout. */
export const stepperDraws = (Stepper: React.ComponentType<StepperBaseProps>): Draws => {
  const draw = (props: Partial<StepperBaseProps>): React.ReactElement => <Stepper steps={STEPS} activeId="b" completed={new Set(['a'])} onStepChange={() => undefined} {...props} />;
  return {
    horizontal: draw({}),
    vertical: draw({ orientation: 'vertical' }),
    dense: draw({ dense: true }),
    'non-linear': draw({ variant: 'non-linear', clickable: true }),
    'off step': draw({ steps: STEPS.map((step) => ({ ...step, disabled: true })) }),
  };
};
