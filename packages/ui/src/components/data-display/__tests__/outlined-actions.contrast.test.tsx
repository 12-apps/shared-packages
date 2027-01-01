import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { layerOf, outlinedAction } from '../../../tokens/control-ink';
import { EmptyState } from '../EmptyState/EmptyState';
import { ErrorState } from '../ErrorState/ErrorState';
import { SectionOnboarding } from '../SectionOnboarding/SectionOnboarding';
import { actionsOf, missedOn, THEMES } from './outlined-actions.cases';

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

it('an outlined action in a colour no ratio can be read from keeps it', () => {
  const main = 'var(--brand)';
  expect(outlinedAction(createTheme(), { main }, 0.04)).toEqual({ color: main, borderColor: main, '&:hover': { color: main, borderColor: main } });
});
