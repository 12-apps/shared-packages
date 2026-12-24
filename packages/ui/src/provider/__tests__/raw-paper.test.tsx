/** MUI's own `Paper` in a filled surface: the words straight on it are the page's, not the surface's (FUT-8028). */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Box } from '../../components/layout/Box/Box';
import { Card } from '../../components/layout/Card/Card';
import MuiPaper from '@mui/material/Paper/index.js';
import { createTheme, ThemeProvider } from '../../mui/styles';
import { createUiTheme, type UiThemeOptions } from '../../tokens/theme';
import { muiThemeOptionsFrom } from '../mui-bridge';

afterEach(cleanup);

const THEMES: [string, UiThemeOptions][] = [['light', {}], ['dark', { mode: 'dark' }]];
const SURFACES: [string, (held: React.ReactNode) => React.ReactElement][] = [
  ['a gradient Card', (held) => <Card variant="gradient">{held}</Card>],
  ['a clickable gradient Card', (held) => <Card variant="gradient" interactive>{held}</Card>],
  ['a primary Box', (held) => <Box bg="primary">{held}</Box>],
];
const look = (id: string): Record<string, string> => {
  const { color, backgroundColor, letterSpacing } = getComputedStyle(screen.getByTestId(id));
  return { color, backgroundColor, letterSpacing };
};

describe.each(THEMES)('a raw MUI Paper, %s', (_name, options) => {
  const base = muiThemeOptionsFrom(createUiTheme(options));

  it.each(SURFACES)('writes in %s as on the page', (_where, hold) => {
    render(<ThemeProvider theme={createTheme(base)}><MuiPaper data-testid="page">a</MuiPaper>{hold(<MuiPaper data-testid="held">a</MuiPaper>)}</ThemeProvider>);
    expect(look('held')).toEqual(look('page'));
  });

  it.each(SURFACES)("keeps in %s what the host's theme writes on a Paper", (_where, hold) => {
    const theme = createTheme(base, { components: { MuiPaper: { styleOverrides: { root: { color: 'rgb(1, 2, 3)', letterSpacing: '3px' } } } } });
    render(<ThemeProvider theme={theme}>{hold(<MuiPaper data-testid="held">a</MuiPaper>)}</ThemeProvider>);
    expect(look('held')).toMatchObject({ color: 'rgb(1, 2, 3)', letterSpacing: '3px' });
  });
});
