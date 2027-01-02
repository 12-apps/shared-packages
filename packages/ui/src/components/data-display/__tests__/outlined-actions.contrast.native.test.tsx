import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../provider/UiProvider.native';
import { EmptyState } from '../EmptyState/EmptyState.native';
import { ErrorState } from '../ErrorState/ErrorState.native';
import { SectionOnboarding } from '../SectionOnboarding/SectionOnboarding.native';
import { rgbValues } from '../../../tokens/color';
import { actionsOf, missedOn, THEMES } from './outlined-actions.cases';

afterEach(cleanup);

/** The colour the words of `button` are drawn in: on its innermost text. */
const wordOf = (button: HTMLElement): string =>
  window.getComputedStyle([...button.querySelectorAll('*')].filter((node) => node.textContent && !node.closest('svg')).at(-1) ?? button).color;

describe.each(THEMES)('the outlined action of a state, native, $name', ({ theme }) => {
  it.each(actionsOf({ ErrorState, EmptyState, SectionOnboarding }))('%s reads', (id, state) => {
    render(<UiProvider theme={theme}>{state}</UiProvider>);
    const button = screen.getByTestId(id);
    const glyph = button.querySelector('svg')?.getAttribute('fill') ?? undefined;
    expect(missedOn(theme, { word: wordOf(button), line: button.style.borderTopColor, glyph })).toEqual([]);
  });

  it.each(['error', 'warning'] as const)('the glyph of the retry is in the ink of its word, %s', (severity) => {
    render(<UiProvider theme={theme}><ErrorState message="x" onRetry={() => undefined} severity={severity} /></UiProvider>);
    const button = screen.getByTestId('error-state-retry-button');
    expect(rgbValues(button.querySelector('svg')?.getAttribute('fill') ?? '')).toEqual(rgbValues(wordOf(button)));
  });
});
