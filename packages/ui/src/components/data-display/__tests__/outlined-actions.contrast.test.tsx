import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { layerOf, outlinedAction } from '../../../tokens/control-ink';
import { createUiTheme } from '../../../tokens/theme';
import { CLICKED, heldReads, paintedIn, TOUCHED } from '../../form/Button/__tests__/press-css';
import { expectsARing } from '../../form/Button/__tests__/focus-ring';
import { EmptyState } from '../EmptyState/EmptyState';
import { ErrorState } from '../ErrorState/ErrorState';
import { SectionOnboarding } from '../SectionOnboarding/SectionOnboarding';
import { actionsOf, groundsOf, missedOn, THEMES } from './outlined-actions.cases';

afterEach(cleanup);

describe.each(THEMES)('the outlined action of a state, web, $name', ({ theme }) => {
  const mui = createTheme(muiThemeOptionsFrom(theme));

  it.each(actionsOf({ ErrorState, EmptyState, SectionOnboarding }))('%s reads', (id, state) => {
    render(<ThemeProvider theme={mui}>{state}</ThemeProvider>);
    const { color, borderTopColor } = window.getComputedStyle(screen.getByTestId(id));
    expect(missedOn(theme, { word: color, line: borderTopColor })).toEqual([]);
  });

  it.each(['primary', 'error', 'warning'] as const)('%s reads over the wash MUI lays under a pointer', (role) => {
    const { hoverOpacity } = mui.palette.action;
    const { color, borderColor } = outlinedAction(mui, mui.palette[role], hoverOpacity)['&:hover'];
    expect(missedOn(theme, { word: color, line: borderColor }, [layerOf(mui.palette[role].main, hoverOpacity)])).toEqual([]);
  });
});

it.each(['error', 'warning'] as const)('the retry of an ErrorState of severity %s is in the colour of that severity', (severity) => {
  const mui = createTheme(muiThemeOptionsFrom(createUiTheme()));
  render(<ThemeProvider theme={mui}><ErrorState message="m" severity={severity} onRetry={() => undefined} /></ThemeProvider>);
  const { color, borderTopColor } = window.getComputedStyle(screen.getByTestId('error-state-retry-button'));
  const own = outlinedAction(mui, mui.palette[severity], mui.palette.action.hoverOpacity);
  const asRead = (said: string): string => Object.assign(document.createElement('i').style, { color: said }).color;
  expect([color, borderTopColor]).toEqual([own.color, own.borderColor].map(asRead));
});

it('an outlined action in a colour no ratio can be read from keeps it', () => {
  const main = 'var(--brand)';
  expect(outlinedAction(createTheme(), { main }, 0.04)).toEqual({ color: main, borderColor: main, '&:hover': { color: main, borderColor: main } });
});

describe.each(THEMES)('the outlined action of a state, held, web, $name', ({ theme }) => {
  const mui = createTheme(muiThemeOptionsFrom(theme));
  const number = theme.contrast.text;

  it.each(actionsOf({ ErrorState, EmptyState, SectionOnboarding }))('%s keeps its word under a finger and a mouse', (id, state) => {
    render(<ThemeProvider theme={mui}>{state}</ThemeProvider>);
    const reads = [TOUCHED, CLICKED].map((held) => heldReads(paintedIn(screen.getByTestId(id), held), groundsOf(theme)));
    expect(Math.min(...reads), reads.map((read) => read.toFixed(2)).join(' | ')).toBeGreaterThanOrEqual(number);
  });

  it.each(['primary', 'error', 'warning'] as const)('%s keeps its word and its line where a tap leaves the hover on and no wash is painted', (role) => {
    const { color, borderColor } = outlinedAction(mui, mui.palette[role], mui.palette.action.hoverOpacity)['&:hover'];
    expect(missedOn(theme, { word: color, line: borderColor })).toEqual([]);
  });
});

it.each(actionsOf({ ErrorState, EmptyState, SectionOnboarding }))('%s rings under the keyboard, and paints no pulsate of its ink', async (id, state) => {
  render(<ThemeProvider theme={createTheme(muiThemeOptionsFrom(createUiTheme()))}>{state}</ThemeProvider>);
  await expectsARing(screen.getByTestId(id));
});
