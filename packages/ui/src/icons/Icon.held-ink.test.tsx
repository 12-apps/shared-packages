import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Icon } from './Icon';
import { alpha, blend, decomposeColor, getContrastRatio } from '../tokens/color';
import { CARD_DARK_LIFT } from '../utils/raised-paper';

/**
 * The web half of `Icon ink="onWash"` (FUT-9069): the same fill the native
 * `Icon` draws, held at 3:1 on the page, the paper and a card lifted by
 * night, bare and under the hover, selected and pressed washes. The native
 * half is `Icon.held-ink.native.test.tsx`.
 */
const SEEDS = [
  ['light', '#6366F1'],
  ['dark', '#818CF8'],
  ['light', '#FACC15'],
  ['dark', '#FACC15'],
] as const;

function grounds(theme: Theme): string[] {
  const { default: page, paper } = theme.palette.background;
  const raised = theme.palette.mode === 'dark' ? blend(paper, '#fff', CARD_DARK_LIFT) : paper;
  const washes = [theme.palette.action.hover, theme.palette.action.selected, alpha(theme.palette.text.primary, 0.1)];
  return [page, paper, raised].flatMap((ground) => [ground, ...washes.map((wash) => blend(ground, wash, decomposeColor(wash).values[3] ?? 1))]);
}

const colorOf = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;

describe('Icon (web): ink="onWash" (FUT-9069)', () => {
  it.each(SEEDS)('holds a primary glyph at 3:1 or more on every washed ground, %s %s', (mode, main) => {
    const theme = createTheme({ palette: { mode, primary: { main } } });
    render(
      <ThemeProvider theme={theme}>
        <Icon name="CheckBox" color="primary" ink="onWash" dataTestId="held" />
        <Icon name="CheckBox" color="primary" dataTestId="main" />
      </ThemeProvider>,
    );
    const held = colorOf('held');
    for (const ground of grounds(theme)) expect(getContrastRatio(held, ground)).toBeGreaterThanOrEqual(3);
    // Without the ink the glyph is the brand's own main, as before.
    expect(getContrastRatio(colorOf('main'), main)).toBe(1);
  });

  it('moves the yellow brand that read 1.28:1 on the selected wash by day', () => {
    const theme = createTheme({ palette: { mode: 'light', primary: { main: '#FACC15' } } });
    render(
      <ThemeProvider theme={theme}>
        <Icon name="CheckBox" color="primary" ink="onWash" dataTestId="held" />
      </ThemeProvider>,
    );
    expect(getContrastRatio(colorOf('held'), '#FACC15')).toBeGreaterThan(1);
  });
});
