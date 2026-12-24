/** MUI's own `Alert` in a filled surface: it paints its paper, so its words and its icon are the page's (FUT-8028). */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Box } from '../../components/layout/Box/Box';
import { Card } from '../../components/layout/Card/Card';
import MuiAlert from '@mui/material/Alert/index.js';
import { createTheme, ThemeProvider } from '../../mui/styles';
import { createUiTheme, type UiThemeOptions } from '../../tokens/theme';
import { muiThemeOptionsFrom } from '../mui-bridge';

afterEach(cleanup);

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['a green brand, dark', { mode: 'dark', palette: { primary: '#0E9F6E', success: '#0E9F6E' } }],
];
const KINDS = (['success', 'info', 'warning', 'error'] as const).flatMap((severity) => (['standard', 'outlined', 'filled'] as const).map((variant) => ({ severity, variant })));

/** What an Alert paints: its paper, its edge, its words and its icon. */
const paint = (id: string): Record<string, string> => {
  const root = screen.getByTestId(id);
  const { color, backgroundColor, borderTopColor } = getComputedStyle(root);
  return { color, backgroundColor, borderTopColor, icon: getComputedStyle(root.querySelector('.MuiAlert-icon')!).color };
};

describe.each(THEMES)('a raw MUI Alert, %s', (_name, options) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme(options)));
  const alerts = (at: string): React.ReactElement[] => KINDS.map(({ severity, variant }) => (
    <MuiAlert key={severity + variant} severity={severity} variant={variant} data-testid={`${at} ${severity} ${variant}`}>a</MuiAlert>
  ));

  it.each([
    ['a gradient Card', (held: React.ReactNode) => <Card variant="gradient">{held}</Card>],
    ['a primary Box', (held: React.ReactNode) => <Box bg="primary">{held}</Box>],
    ['a primary Box in a gradient Card', (held: React.ReactNode) => <Card variant="gradient"><Box bg="primary">{held}</Box></Card>],
  ])('paints in %s as on the page', (_where, hold) => {
    render(<ThemeProvider theme={theme}>{alerts('page')}{hold(alerts('held'))}</ThemeProvider>);
    for (const { severity, variant } of KINDS) expect(paint(`held ${severity} ${variant}`), `${severity} ${variant}`).toEqual(paint(`page ${severity} ${variant}`));
  });
});
