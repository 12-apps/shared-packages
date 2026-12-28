/**
 * A PRESSED NATIVE BUTTON KEEPS ITS LABEL AT AA AND ITS BORDER AT 3:1 (FUT-6356).
 *
 * The native `pressed` paint used `palette.dark` (and the gradient's second
 * stop) under a label that was chosen for the rest fill. Same rule as the web
 * hover, read from the paint the native Button builds.
 */
import { describe, expect, it } from 'vitest';

import { blend, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { inkOn } from './Button.hover';
import { buttonPalette } from './Button.metrics';
import { paintFor } from './Button.native';

const HOST = { main: '#d9867a', dark: '#9b5f56', light: '#e8aaa1', contrastText: '#140c0b' };
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const THEMES = [
  ['light', createUiTheme({ mode: 'light' })],
  ['dark', createUiTheme({ mode: 'dark' })],
  ['host dark', createUiTheme({ mode: 'dark', palette: { primary: HOST, secondary: HOST, danger: HOST, success: HOST, warning: HOST, info: HOST } })],
] as const;

describe.each(THEMES)('pressed native Button, %s theme', (_name, theme) => {
  const paper = theme.palette.background.paper;
  it.each(COLORS)('%s: solid and gradient fills hold 4.5:1 under the label', (color) => {
    for (const variant of ['solid', 'gradient'] as const) {
      const paint = paintFor(theme, variant, color, buttonPalette(theme, color), false);
      const label = String((paint.label as { color: string }).color);
      const fill = String(paint.pressed.backgroundColor);
      // FUT-6356: a translucent label is judged laid over the pressed fill.
      expect(getContrastRatio(inkOn(label, fill), fill)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('a pressed solid shows another fill than the one at rest', () => {
    const paint = paintFor(theme, 'solid', 'primary', buttonPalette(theme, 'primary'), false);
    expect(paint.pressed.backgroundColor).not.toBe(paint.container.backgroundColor);
  });

  it('a translucent dark label holds 4.5:1 composited on the pressed fill', () => {
    const theme = createUiTheme({ mode: 'dark', palette: { danger: { main: '#de897c', dark: '#a36b63', light: '#eba99f', contrastText: 'rgba(0, 0, 0, 0.87)' } } });
    for (const variant of ['solid', 'gradient'] as const) {
      const paint = paintFor(theme, variant, 'danger', buttonPalette(theme, 'danger'), false);
      const fill = String(paint.pressed.backgroundColor);
      const label = String((paint.label as { color: string }).color);
      expect(getContrastRatio(inkOn(label, fill), fill)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it.each(COLORS)('%s: outline border holds 3:1 on the surface and on the wash', (color) => {
    const palette = buttonPalette(theme, color);
    const paint = paintFor(theme, 'outline', color, palette, false);
    const washed = blend(paper, color === 'neutral' ? theme.palette.text.primary : palette.main, 0.1);
    const edge = String(paint.pressed.borderColor);
    expect(getContrastRatio(edge, paper)).toBeGreaterThanOrEqual(3);
    expect(getContrastRatio(edge, washed)).toBeGreaterThanOrEqual(3);
  });
});
