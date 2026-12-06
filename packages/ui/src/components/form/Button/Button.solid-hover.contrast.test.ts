/**
 * A HOVERED SOLID BUTTON KEEPS ITS LABEL AT AA (FUT-6356).
 *
 * The solid hover painted `palette.dark`, a step chosen as a border and a
 * gradient end, never as a surface under the label. In the dark theme the
 * danger `dark` is #9b5f56: 3.83:1 under the #140c0b label, against 6.97:1 at
 * rest, so every InlineConfirm verb failed AA while hovered. This reads the
 * rule the Button emits, for every colour in both default themes.
 */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { buttonVariantStyles, getColorFromTheme } from './Button.styles';

const AA = 4.5;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const MODES = ['light', 'dark'] as const;

describe('solid Button hover fill vs its own label ink', () => {
  for (const mode of MODES) {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
    for (const color of COLORS) {
      it(`${color} in ${mode} holds ${AA}:1 on hover`, () => {
        const palette = getColorFromTheme(theme, color);
        const styles = buttonVariantStyles(theme, 'solid', palette, color);
        const ink = String(styles.color);
        const hover = (styles['&:hover'] as { backgroundColor: string }).backgroundColor;
        expect(getContrastRatio(ink, hover)).toBeGreaterThanOrEqual(AA);
      });
      it(`${color} in ${mode} still shifts on hover`, () => {
        const palette = getColorFromTheme(theme, color);
        const styles = buttonVariantStyles(theme, 'solid', palette, color);
        const hover = (styles['&:hover'] as { backgroundColor: string }).backgroundColor;
        expect(hover).not.toBe(styles.backgroundColor);
      });
    }
  }

  it('the danger of the report (ink #140c0b, dark #9b5f56) holds AA and still shifts', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark' })));
    const palette = { main: '#d9867a', dark: '#9b5f56', light: '#e8aaa1', contrastText: '#140c0b' };
    const styles = buttonVariantStyles(theme, 'solid', palette, 'danger');
    const hover = (styles['&:hover'] as { backgroundColor: string }).backgroundColor;
    expect(getContrastRatio('#140c0b', hover)).toBeGreaterThanOrEqual(AA);
    expect(hover).not.toBe(palette.main);
  });
});
