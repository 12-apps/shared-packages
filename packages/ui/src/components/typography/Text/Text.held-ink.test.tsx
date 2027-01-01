import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text } from './Text';
import { Box } from '../../layout/Box/Box';
import { alpha, blend, decomposeColor, getContrastRatio } from '../../../tokens/color';

/**
 * The web half of the two held inks (FUT-9036): `ink="onPage"` holds a role at
 * 4.5:1 on the page, and `Box`'s `bgStep="solid"` with `ink="onSolid"` holds the
 * pair on a role's fill. The indigo seed is the one that read 4.47:1 both ways
 * (white on it, it on white); the native half is `Text.held-ink.native.test.tsx`.
 */
const SEEDS = { light: '#6366F1', dark: '#818CF8' } as const;

function drawn(mode: 'light' | 'dark'): { label: string; page: string; paper: string; badge: string; fill: string } {
  const theme = createTheme({ palette: { mode, primary: { main: SEEDS[mode] } } });
  render(
    <ThemeProvider theme={theme}>
      <Text color="primary" ink="onPage" dataTestId={`label-${mode}`}>Abertas</Text>
      <Box bg="primary" bgStep="solid" dataTestId={`fill-${mode}`}>
        <Text color="primary" ink="onSolid" dataTestId={`badge-${mode}`}>12</Text>
      </Box>
    </ThemeProvider>,
  );
  const color = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;
  return {
    label: color(`label-${mode}`),
    page: theme.palette.background.default,
    paper: theme.palette.background.paper,
    badge: color(`badge-${mode}`),
    fill: getComputedStyle(screen.getByTestId(`fill-${mode}`)).backgroundColor,
  };
}

describe('Text (web): the held inks (FUT-9036)', () => {
  it.each(['light', 'dark'] as const)('draws onPage and the onSolid pair at 4.5:1 or more, %s', (mode) => {
    const { label, page, paper, badge, fill } = drawn(mode);
    expect(getContrastRatio(label, page)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(label, paper)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(badge, fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('takes the other ink where the theme\'s contrastText falls short on the fill (white at 3.68:1 on a blue)', () => {
    const theme = createTheme({ palette: { primary: { main: '#3B82F6' } } });
    render(
      <ThemeProvider theme={theme}>
        <Box bg="primary" bgStep="solid" dataTestId="blue">
          <Text color="primary" ink="onSolid" dataTestId="on-blue">12</Text>
        </Box>
      </ThemeProvider>,
    );
    expect(theme.palette.primary.contrastText).toBe('#fff');
    const fill = getComputedStyle(screen.getByTestId('blue')).backgroundColor;
    expect(getContrastRatio(getComputedStyle(screen.getByTestId('on-blue')).color, fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps a role that already reads, and draws the text inks as main', () => {
    const theme = createTheme({ palette: { primary: { main: '#1e3a8a' } } });
    render(
      <ThemeProvider theme={theme}>
        <Text color="primary" ink="onPage" dataTestId="navy">Abertas</Text>
        <Text color="secondary" ink="onPage" dataTestId="muted">Todas</Text>
        <Box bg="paper" bgStep="solid" dataTestId="surface" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('navy')).toHaveStyle({ color: '#1e3a8a' });
    expect(screen.getByTestId('muted')).toHaveStyle({ color: theme.palette.text.secondary });
    // A step names a palette colour's fill: a surface has none.
    expect(screen.getByTestId('surface')).toHaveStyle({ backgroundColor: theme.palette.background.paper });
  });

  // onWash (FUT-9056): the page, the paper and a host popover's raised paper (lifted by night), each bare and under the
  // hover, the selected and the pressed-button washes; the indigo seeds and a yellow no fixed shade of itself holds.
  it.each([
    ['light', SEEDS.light],
    ['dark', SEEDS.dark],
    ['light', '#FACC15'],
  ] as const)('draws onWash at 4.5:1 or more on every ground a pressable row lays, %s %s', (mode, main) => {
    const theme = createTheme({ palette: { mode, primary: { main } } });
    render(
      <ThemeProvider theme={theme}>
        <Text color="primary" ink="onWash" dataTestId="wash">Limpar</Text>
      </ThemeProvider>,
    );
    const ink = getComputedStyle(screen.getByTestId('wash')).color;
    const { default: page, paper } = theme.palette.background;
    const raised = mode === 'dark' ? blend(paper, '#fff', 0.118) : paper;
    const washes = [theme.palette.action.hover, theme.palette.action.selected, alpha(theme.palette.text.primary, 0.1)];
    for (const ground of [page, paper, raised]) {
      expect(getContrastRatio(ink, ground)).toBeGreaterThanOrEqual(4.5);
      for (const wash of washes) {
        expect(getContrastRatio(ink, blend(ground, wash, decomposeColor(wash).values[3] ?? 1))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  // darkAsTyped (FUT-9321): a grey that reads 3.45:1 on white, so `dark` is moved by day and `darkAsTyped` never;
  // a text ink has no step and stays held.
  it.each(['light', 'dark'] as const)('draws darkAsTyped as the theme types it, and leaves dark held, %s', (mode) => {
    const typed = createTheme({ palette: { mode } });
    const palette = { ...typed.palette, warning: { ...typed.palette.warning, dark: '#8a8a8a' } };
    render(
      <ThemeProvider theme={{ ...typed, palette }}>
        <Text color="warning" ink="darkAsTyped" dataTestId="typed">Datas</Text>
        <Text color="warning" ink="dark" dataTestId="held">Datas</Text>
        <Text color="secondary" ink="darkAsTyped" dataTestId="muted">Datas</Text>
        <Text color="secondary" dataTestId="muted-main">Datas</Text>
      </ThemeProvider>,
    );
    const ink = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;
    expect(ink('typed')).toBe('rgb(138, 138, 138)');
    expect(getContrastRatio(ink('held'), typed.palette.background.paper)).toBeGreaterThanOrEqual(4.5);
    expect(ink('muted')).toBe(ink('muted-main'));
  });
});
