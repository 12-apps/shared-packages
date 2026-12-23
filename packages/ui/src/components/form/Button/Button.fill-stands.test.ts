/**
 * THE FILL OF A SOLID BUTTON STANDS ON THE PAGE (FUT-8028).
 *
 * The ink that is best for the label can step the fill toward the page: the light
 * warning fell from 3.11 to 2.52 at a declared 7. So the label holds what the theme
 * declares, and the fill reads at 3:1 on the page and the paper, or no lower than the
 * brand does as typed.
 */
import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';
import { variantStyles, type ColorPalette } from './Button.variants';

type Mode = 'light' | 'dark';
const BLUE = 'rgba(21, 101, 192, 0.6)';
const AMBER = 'rgba(245, 166, 35, 0.6)';

const painted = (mode: Mode, text: number, name: 'primary' | 'warning' | 'info', seed?: string) => {
  const ui = createUiTheme({ mode, contrast: { text }, ...(seed ? { palette: { primary: seed } } : {}) });
  const theme = createTheme(muiThemeOptionsFrom(ui));
  const css = variantStyles(theme, 'solid', theme.palette[name] as ColorPalette, name) as Record<string, string> & { '&:hover': { backgroundColor: string } };
  return { ink: String(css.color), fills: [String(css.backgroundColor), css['&:hover'].backgroundColor], grounds: [ui.palette.background.default, ui.palette.background.paper] };
};

describe('a solid button, at rest and hovered', () => {
  it.each([
    ['light', 7, 'warning', undefined],
    ['light', 7, 'info', undefined],
    ['light', 4.5, 'primary', BLUE],
    ['light', 7, 'primary', BLUE],
    ['dark', 4.5, 'primary', AMBER],
    ['dark', 7, 'primary', AMBER],
    ['dark', 3, 'primary', 'rgba(254, 15, 98, 0.6)'],
  ] as const)('%s at %s, %s %s: the label holds and the fill reads 3:1', (mode, text, name, seed) => {
    const { ink, fills, grounds } = painted(mode, text, name, seed);
    for (const fill of fills) {
      expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(text);
      for (const ground of grounds) expect(exactSeen(fill, ground)).toBeGreaterThanOrEqual(3);
    }
  });

  it('a hover never sinks under 3:1 where the rest fill stands, at the ratio a theme lowers to 3', () => {
    const { fills, grounds } = painted('dark', 3, 'primary', '#c65d00');
    for (const ground of grounds) expect(exactSeen(fills[1]!, ground)).toBeGreaterThanOrEqual(3);
  });

  it('a pale brand at 7 hovers away from the page, as far as its label holds', () => {
    const { ink, fills, grounds } = painted('light', 7, 'primary', '#97a5c8');
    expect(exactSeen(ink, fills[1]!)).toBeGreaterThanOrEqual(7);
    for (const ground of grounds) expect(exactSeen(fills[1]!, ground)).toBeGreaterThan(exactSeen(fills[0]!, ground));
    expect(exactSeen(fills[1]!, '#fff')).toBeGreaterThan(2.9);
  });
});
