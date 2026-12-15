/**
 * FUT-7027: THE ACCENT AND THE DASHED OUTLINE READ AT 3:1 ON THEIR SURFACE, light
 * and dark (WCAG 1.4.11, non-text contrast), on the WEB.
 *
 * Measured on what the code paints, not on a restated colour: the Card's own
 * `sx` (`accentCardSx`, `dashedCardSx`) and the Chip's computed border. Two
 * themes per mode: MUI's stock palette, and the package's own seeds through
 * `muiThemeOptionsFrom(createUiTheme())`. The surfaces are `background.paper`
 * (an accent card's ground) and `background.default` (the page a transparent
 * card or a chip sits on). The divider hairline is 1.3:1 and is why a dashed
 * border takes `text.secondary` (5.7:1 light, 9.4:1 dark).
 */
import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Chip } from '../../../data-display/Chip/Chip';
import type { ChipColor } from '../../../data-display/Chip/Chip.base';
import { accentCardSx, dashedCardSx } from '../Card';
import type { CardAccent } from '../Card.accent';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';

afterEach(cleanup);

const TONES: readonly CardAccent[] = ['primary', 'warning', 'info', 'success', 'error'];
const CHIP_COLOURS: readonly ChipColor[] = ['neutral', 'primary', 'secondary', 'warning', 'info', 'success', 'danger'];
const MODES = ['light', 'dark'] as const;

/** A translucent colour as it shows over an opaque one. */
function over(ground: string, colour: string): string {
  const { values, type } = decomposeColor(colour);
  return blend(ground, colour, type.endsWith('a') ? (values[3] ?? 1) : 1);
}

const ratio = (colour: string, ground: string): number => getContrastRatio(over(ground, colour), ground);

const surfaces = (theme: Theme): Array<[string, string]> => [
  ['paper', theme.palette.background.paper],
  ['default', theme.palette.background.default],
];

type Look = Record<string, unknown>;

describe.each(MODES)('%s mode', (mode) => {
  const themes: Array<[string, Theme]> = [
    ['MUI stock', createTheme({ palette: { mode } })],
    ['package seeds', createTheme(muiThemeOptionsFrom(createUiTheme({ mode })))],
  ];

  describe.each(themes)('%s theme', (_name, theme) => {
    it.each(TONES)('the %s start edge and ring read at 3:1', (tone) => {
      const edge = (accentCardSx(theme, tone) as Look).borderLeftColor as string;
      const ring = (accentCardSx(theme, tone, 'paper', { side: 'all', dashed: true }) as Look).borderColor as string;
      for (const [, ground] of surfaces(theme)) {
        expect(ratio(edge, ground)).toBeGreaterThanOrEqual(3);
        expect(ratio(ring, ground)).toBeGreaterThanOrEqual(3);
      }
    });

    it('the dashed card border reads at 3:1, plain and beside an accent edge', () => {
      const plain = (dashedCardSx(theme) as Look).borderColor as string;
      const hairline = (accentCardSx(theme, 'primary', 'paper', { dashed: true }) as Look).borderColor as string;
      for (const [, ground] of surfaces(theme)) {
        expect(ratio(plain, ground)).toBeGreaterThanOrEqual(3);
        expect(ratio(hairline, ground)).toBeGreaterThanOrEqual(3);
      }
    });

    it.each(CHIP_COLOURS)('the dashed outlined %s chip reads at 3:1', (color) => {
      render(
        <ThemeProvider theme={theme}>
          <Chip label="x" variant="outlined" color={color} dashed dataTestId="c" />
        </ThemeProvider>,
      );
      const painted = getComputedStyle(screen.getByTestId('c'));
      expect(painted.borderTopStyle).toBe('dashed');
      for (const [, ground] of surfaces(theme)) {
        expect(ratio(painted.borderTopColor, ground)).toBeGreaterThanOrEqual(3);
      }
    });
  });
});
