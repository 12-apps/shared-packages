import type * as React from 'react';
import { describe, expect, it } from 'vitest';

import { workflowStepDraws } from './workflowStep-ink.cases';
import { readIn, SETTINGS, type Shell } from '../../../../test-utils/__tests__/contrast-grid';
import type { WorkflowStepBaseProps } from '../WorkflowStep.base';

/** The number in each circle (done, current, failed, ahead) and a description, in the theme's own colours at half strength. */
const OFF = {
  light: { '2': 'rgba(99, 102, 241, 0.5)', '3': 'rgba(255, 255, 255, 0.5)', '4': 'rgba(0, 0, 0, 0.3)', yesterday: 'rgba(0, 0, 0, 0.3)' },
  dark: { '2': 'rgba(129, 140, 248, 0.5)', '3': 'rgba(255, 255, 255, 0.5)', '4': 'rgba(255, 255, 255, 0.5)', yesterday: 'rgba(255, 255, 255, 0.35)' },
};

/** A bar that is off keeps the theme's colours as typed, whatever number the theme declares. */
export const keepsItsInkWhenOff = (shell: Shell, WorkflowStep: React.ComponentType<WorkflowStepBaseProps>): void => {
  const { 'off default': off } = workflowStepDraws(WorkflowStep);
  describe('a bar that is off', () => {
    it.each(SETTINGS.filter(({ name }) => name.endsWith('own brand')))('keeps its ink, $name', (setting) => {
      const rows = readIn(shell, setting, 'page', { 'off default': off as React.ReactElement });
      const expected = OFF[setting.theme.palette.mode];
      const atRest = rows.filter(({ draw, words }) => draw === 'off default' && words in expected);
      expect(Object.fromEntries(atRest.map(({ words, ink }) => [words, ink]))).toEqual(expected);
    });
  });
};
