/** MUI's own `Alert` in a filled surface: it paints its paper, so its words and its icon are the page's (FUT-8028). */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Box } from '../../components/layout/Box/Box';
import { Card } from '../../components/layout/Card/Card';
import MuiAlert from '@mui/material/Alert/index.js';
import { createTheme, type Theme, ThemeProvider, useTheme } from '../../mui/styles';
import { exactSeen } from '../../tokens/__tests__/measure';
import { surfaceAround } from '../../tokens/page-around';
import { createUiTheme, type UiThemeOptions } from '../../tokens/theme';
import { muiThemeOptionsFrom } from '../mui-bridge';

afterEach(cleanup);

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['a green brand, dark', { mode: 'dark', palette: { primary: '#0E9F6E', success: '#0E9F6E' } }],
  ['a blue brand whose two hover stops lie far apart, dark', { mode: 'dark', palette: { primary: '#1976d2' } }],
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

  it('paints a paper of its own in a clickable gradient Card as on the page, and an outlined one reads there no worse than on the stops as typed', () => {
    const within: { theme?: Theme } = {};
    const Read = (): null => {
      within.theme = useTheme();
      return null;
    };
    render(<ThemeProvider theme={theme}>{alerts('page')}<Card variant="gradient" interactive><Read />{alerts('held')}</Card></ThemeProvider>);
    const { grounds, typedOn } = surfaceAround(within.theme!)!;
    for (const { severity, variant } of KINDS) {
      const [held, page] = [paint(`held ${severity} ${variant}`), paint(`page ${severity} ${variant}`)];
      if (variant !== 'outlined') expect(held, `${severity} ${variant}`).toEqual(page);
      else for (const [part, asked] of [['color', 4.5], ['borderTopColor', 3], ['icon', 3]] as const) {
        const least = grounds.map((ground, i) => exactSeen(held[part]!, ground) - Math.min(asked, exactSeen(page[part]!, typedOn[i]!)));
        expect(Math.min(...least), `${severity} ${part} ${page[part]} -> ${held[part]}`).toBeGreaterThan(-0.02);
      }
    }
  });
});
