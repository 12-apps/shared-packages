/**
 * The number in a step's circle keeps the strongest ink a store's night theme has for it, for both renderers (FUT-8234): the body's
 * off-white reads on the grey too, and lower. Under the pointer a lit circle keeps its own ink where that one reads.
 */
import type * as React from 'react';
import { describe, expect, it } from 'vitest';

import { readIn, SETTINGS, type Setting, type Shell } from '../../../test-utils/__tests__/contrast-grid';
import { stepperDraws } from '../../data-display/Stepper/__tests__/stepper-ink.cases';
import type { StepperBaseProps } from '../../data-display/Stepper/Stepper.base';
import { workflowStepDraws } from '../../utility/WorkflowStep/__tests__/workflowStep-ink.cases';
import type { WorkflowStepBaseProps } from '../../utility/WorkflowStep/WorkflowStep.base';

interface Steps {
  Stepper: React.ComponentType<StepperBaseProps>;
  WorkflowStep: React.ComponentType<WorkflowStepBaseProps>;
}

/** What each renderer paints: the number of a step ahead, and the same in a bar that is off. */
export interface DigitInks {
  ahead: string;
  off: string;
}

const solvedAt = (mode: 'light' | 'dark'): Setting => SETTINGS.find(({ name }) => name === `${mode} at 4.5, pale brand solved`) as Setting;

export const keepsItsStrongestDigit = (shell: Shell, { Stepper, WorkflowStep }: Steps, { ahead, off }: DigitInks): void => {
  const draws = {
    stepper: stepperDraws(Stepper)['non-linear'] as React.ReactElement,
    workflow: workflowStepDraws(WorkflowStep)['default primary'] as React.ReactElement,
    'off workflow': workflowStepDraws(WorkflowStep)['off default'] as React.ReactElement,
  };
  const digits = (mode: 'light' | 'dark') => new Map(readIn(shell, solvedAt(mode), 'page', draws).map(({ draw, words, ink }) => [`${draw}: ${words}`, ink]));

  describe('a brand solved for the night', () => {
    it.each([
      ['stepper: 3', ahead],
      ['workflow: 4', ahead],
      ['off workflow: 4', off],
    ])('paints "%s" in its strongest light ink', (digit, ink) => {
      expect(digits('dark').get(digit)).toBe(ink);
    });
  });

  it.each(['light', 'dark'] as const)('keeps the ink of a lit circle under the pointer, %s', (mode) => {
    const painted = digits(mode);
    expect(painted.get('stepper, hover: 2')).toBeDefined();
    expect(painted.get('stepper, hover: 2')).toBe(painted.get('stepper: 2'));
  });
};
