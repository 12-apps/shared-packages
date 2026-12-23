/**
 * A NATIVE GRADIENT PICKS ITS LABEL'S INK AS THE WEB DOES (FUT-7096).
 *
 * The web's `gradientInk` chooses the label with `inkOver` over BOTH stops and
 * then holds each stop under that ink, so a light gradient keeps its colour
 * and reads in the dark ink. Native hard-coded a white label and darkened the
 * stops under it: light warning (#ff9800 to #e65100) painted darkened oranges
 * under white where the web keeps both stops under the dark ink, and in the
 * dark theme every gradient differed (the web's light stops take dark ink).
 * This reads the paint the native Button builds and the rule the web emits,
 * for each colour and theme, and asks for the same ink and the same fills
 * (native paints the first stop at rest and the second pressed).
 */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { getContrastRatio } from '../../../tokens/color';
import { DARK_TEXT_PRIMARY } from '../../../tokens/ink-over';
import { createUiTheme } from '../../../tokens/theme';
import type { UiThemeOptions } from '../../../tokens/theme';
import { inkOn } from './Button.hover';
import { buttonPalette } from './Button.metrics';
import { paintFor } from './Button.native';
import { buttonVariantStyles, getColorFromTheme } from './Button.styles';

const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
const HAIR = { main: '#6465f1', contrastText: '#ffffff' };
const HOST = { main: '#d9867a', dark: '#9b5f56', light: '#e8aaa1', contrastText: '#140c0b' };
const THEMES: Array<[string, UiThemeOptions]> = [
  ['light', { mode: 'light' }],
  ['dark', { mode: 'dark' }],
  ['host dark (white at 4.49:1)', { mode: 'dark', palette: { primary: HAIR, danger: HAIR } }],
  ['host dark (ink #140c0b)', { mode: 'dark', palette: { primary: HOST, secondary: HOST, danger: HOST, success: HOST, warning: HOST, info: HOST } }],
];

type Rule = Record<string, unknown>;

const webGradient = (options: UiThemeOptions, color: (typeof COLORS)[number]): { ink: string; stops: string[] } => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme(options)));
  const rule = buttonVariantStyles(theme, 'gradient', getColorFromTheme(theme, color), color) as Rule;
  return { ink: String(rule.color), stops: String(rule.background).match(/(#[0-9a-f]{3,8}|rgba?\([^)]*\))/gi) ?? [] };
};

describe.each(THEMES)('native gradient Button, %s theme', (_name, options) => {
  const theme = createUiTheme(options);

  it.each(COLORS)('%s: the label ink and the fills are the web gradient\'s', (color) => {
    const paint = paintFor(theme, 'gradient', color, buttonPalette(theme, color), false);
    const web = webGradient(options, color);
    expect((paint.label as { color: string }).color).toBe(web.ink);
    expect(paint.container.backgroundColor).toBe(web.stops[0]);
    expect(paint.pressed.backgroundColor).toBe(web.stops[1]);
  });

  it.each(COLORS)('%s: the label holds 4.5:1 at rest and pressed', (color) => {
    const paint = paintFor(theme, 'gradient', color, buttonPalette(theme, color), false);
    const ink = String((paint.label as { color: string }).color);
    for (const fill of [String(paint.container.backgroundColor), String(paint.pressed.backgroundColor)]) {
      expect(getContrastRatio(inkOn(ink, fill), fill), `${ink} on ${fill}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('a light gradient takes the dark ink', () => {
  it('light warning: its first stop moves only until it stands on the page, under the dark ink', () => {
    const theme = createUiTheme({ mode: 'light' });
    const paint = paintFor(theme, 'gradient', 'warning', buttonPalette(theme, 'warning'), false);
    // `light` (#ff9800) stands on the page at 2.16.
    expect(paint.container.backgroundColor).toBe('rgb(214, 127, 0)');
    expect(getContrastRatio('rgb(214, 127, 0)', '#fff')).toBeGreaterThanOrEqual(3);
    expect(paint.pressed.backgroundColor).toBe(theme.palette.warning.dark);
    expect((paint.label as { color: string }).color).toBe(DARK_TEXT_PRIMARY);
  });
});
