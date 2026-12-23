/**
 * A PRESSED NATIVE BUTTON KEEPS ITS LABEL AT AA AND ITS BORDER AT 3:1 (FUT-6356).
 *
 * The native `pressed` paint used `palette.dark` (and the gradient's second
 * stop) under a label that was chosen for the rest fill. Same rule as the web
 * hover, read from the paint the native Button builds.
 */
import { describe, expect, it } from 'vitest';

import { exactSeen } from '../../../tokens/__tests__/measure';
import { blend, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { inkOn } from './Button.hover';
import { buttonPalette } from './Button.metrics';
import { paintFor } from './Button.native';
import { tintOf } from '../../../tokens/declared-role';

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
    const washed = blend(paper, color === 'neutral' ? theme.palette.text.primary : tintOf(palette), 0.1);
    const edge = String(paint.pressed.borderColor);
    expect(getContrastRatio(edge, paper)).toBeGreaterThanOrEqual(3);
    expect(getContrastRatio(edge, washed)).toBeGreaterThanOrEqual(3);
  });
});

/** At the default ratios a paint that forgot to read the theme looks the same; these declare others (FUT-8028). */
describe.each(['light', 'dark'] as const)('pressed native Button under a theme that declares its contrast, %s', (mode) => {
  it.each(COLORS)('%s: the outline border holds contrast.nonText 6 on the paper', (color) => {
    const theme = createUiTheme({ mode, contrast: { nonText: 6 } });
    const paint = paintFor(theme, 'outline', color, buttonPalette(theme, color), false);
    const edge = String(paint.pressed.borderColor);
    // A neutral outline borders in the theme's secondary text, no colour of its own to hold.
    if (color === 'neutral') expect(edge).toBe(theme.palette.text.secondary);
    else expect(exactSeen(edge, theme.palette.background.paper)).toBeGreaterThanOrEqual(5.99);
  });

  it.each(COLORS)('%s: solid and gradient hold contrast.text 7, at rest and pressed', (color) => {
    const theme = createUiTheme({ mode, contrast: { text: 7 } });
    for (const variant of ['solid', 'gradient'] as const) {
      const paint = paintFor(theme, variant, color, buttonPalette(theme, color), false);
      const label = String((paint.label as { color: string }).color);
      for (const fill of [paint.container.backgroundColor, paint.pressed.backgroundColor]) {
        expect(exactSeen(label, String(fill)), variant).toBeGreaterThanOrEqual(7);
      }
    }
  });
});

/** The wash under a pressed outline, ghost or text button eats into the ratio its label had at rest. */
describe.each(['light', 'dark'] as const)('the label over the pressed wash, %s', (mode) => {
  it.each([3, 4.5, 7])('holds contrast.text %s on the page and on the paper, for outline, ghost and text', (text) => {
    const theme = createUiTheme({ mode, contrast: { text } });
    for (const color of COLORS) {
      const palette = buttonPalette(theme, color);
      for (const variant of ['outline', 'ghost', 'text'] as const) {
        const { label, pressed, pressedInk } = paintFor(theme, variant, color, palette, false);
        const ink = pressedInk ?? String((label as { color: string }).color);
        for (const ground of [theme.palette.background.default, theme.palette.background.paper]) {
          const wash = variant === 'outline' && color === 'neutral' ? theme.palette.text.primary : tintOf(palette);
          expect(pressed.backgroundColor).toBeDefined();
          expect(exactSeen(ink, blend(ground, wash, 0.1)), `${color} ${variant}`).toBeGreaterThanOrEqual(text - 0.01);
        }
      }
    }
  });

  it('keeps the resting ink where it already holds, so the label does not change colour for nothing', () => {
    const { label, pressedInk } = paintFor(createUiTheme({ mode }), 'ghost', 'primary', createUiTheme({ mode }).palette.primary, false);
    expect(pressedInk).toBe((label as { color: string }).color);
  });
});
