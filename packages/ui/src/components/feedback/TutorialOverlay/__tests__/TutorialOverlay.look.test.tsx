import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { PT_BR_TUTORIAL_COPY } from '../../../../pt-BR.feedback';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { getContrastRatio } from '../../../../tokens/color';
import { paintedOver } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { TutorialOverlay } from '../TutorialOverlay';

const STEPS = [
  { id: 'one', title: 'First', content: 'What it is', target: '#here', action: { label: 'Try it', onClick: () => undefined } },
  { id: 'two', title: 'Last', content: 'The end', target: '#here' },
];

/** Every stop of the sweep painted in `element`. */
const groundsOf = (element: HTMLElement): string[] => getComputedStyle(element).backgroundImage.match(/rgba?\([^)]+\)|#[0-9a-f]{3,8}/gi) ?? [];

const lowest = (element: HTMLElement, grounds: readonly string[]): number =>
  Math.min(...grounds.map((ground) => getContrastRatio(paintedOver([getComputedStyle(element).color], [ground])[0] ?? '', ground)));

describe.each([4.5, 7])('the tour at a declared %s', (text) => {
  const draw = (initialStep: number): void => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light', contrast: { text }, palette: { primary: '#ffb300' } })));
    render(<ThemeProvider theme={theme}><p id="here">Here</p><TutorialOverlay active copy={PT_BR_TUTORIAL_COPY} initialStep={initialStep} steps={STEPS} /></ThemeProvider>);
  };

  it('writes its words and its bare buttons in inks that read on the card', () => {
    draw(1);
    const card = paintedOver(groundsOf(screen.getByTestId('tutorial-step-1')), ['#4d4d4d']);
    expect(card).toHaveLength(2);
    for (const id of ['tutorial-step-title', 'tutorial-step-content', 'tutorial-prev-button']) expect(lowest(screen.getByTestId(id), card), id).toBeGreaterThanOrEqual(text);
  });

  it('writes the label of a celebrating button in one that reads on both ends of its sweep', () => {
    draw(0);
    const action = screen.getByText('Try it');
    expect(groundsOf(action)).toHaveLength(2);
    expect(lowest(action, groundsOf(action))).toBeGreaterThanOrEqual(text);
  });
});
