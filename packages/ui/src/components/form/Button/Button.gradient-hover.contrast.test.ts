/**
 * A HOVERED GRADIENT KEEPS ITS LABEL AT 4.5:1 UNDER ITS OWN FILTER (FUT-7096).
 *
 * A gradient's hover is `filter: brightness()`, and the filter dims or lifts
 * the label with the stops. `gradientHoverBrightness` measured the stops
 * under the filter but the label without it: under `brightness(0.9)` white is
 * painted #e6e6e6, so a hovered light primary or secondary read 4.32:1 and a
 * success 4.34:1, and a host's #3a853d 4.32:1, in light and dark. A glowing
 * gradient hovers through the same filter (it keeps the gradient's own).
 *
 * This reads the rule the Button emits, with and without `glow`, for every
 * colour and theme, and measures the label over each stop AS THE BROWSER
 * PAINTS IT: every channel of the stop and of the label times the factor,
 * rounded; the ratio unrounded.
 */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { decomposeColor } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import type { UiThemeOptions } from '../../../tokens/theme';
import { buttonEmphasisStyles, buttonVariantStyles, getColorFromTheme } from './Button.styles';

const LABEL = 4.5;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
/** White on #3a853d is 4.56:1. */
const HELD = { main: '#3a853d', dark: '#2a6b2d', light: '#3a853d', contrastText: '#ffffff' };
const HOST = { main: '#d9867a', dark: '#9b5f56', light: '#e8aaa1', contrastText: '#140c0b' };
const THEMES: Array<[string, UiThemeOptions]> = [
  ['light', { mode: 'light' }],
  ['dark', { mode: 'dark' }],
  ['light host #3a853d', { mode: 'light', palette: { primary: HELD, secondary: HELD, success: HELD, danger: HELD } }],
  ['dark host #3a853d', { mode: 'dark', palette: { primary: HELD, secondary: HELD, success: HELD, danger: HELD } }],
  ['host dark (ink #140c0b)', { mode: 'dark', palette: { primary: HOST, secondary: HOST, danger: HOST, success: HOST, warning: HOST, info: HOST } }],
];

type Rule = Record<string, unknown>;
type Rgb = number[];

const luminance = ([r = 0, g = 0, b = 0]: Rgb): number => {
  const lin = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const exact = (a: Rgb, b: Rgb): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
/** A colour under `brightness(f)` as painted: channels times f, rounded, capped; a translucent label laid over the stop. */
const paint = (color: string, factor: number, ground: Rgb): Rgb => {
  const { values } = decomposeColor(color);
  const lit = values.slice(0, 3).map((v) => Math.min(255, Math.round(v * factor)));
  const alpha = values[3] ?? 1;
  return alpha >= 1 ? lit : lit.map((v, i) => Math.round(v * alpha + (ground[i] ?? 0) * (1 - alpha)));
};

const factorOf = (filter: unknown): number => Number(/brightness\(([\d.]+)\)/.exec(String(filter))?.[1] ?? Number.NaN);

describe.each(THEMES)('hovered gradient Button, %s theme', (_name, options) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme(options)));

  describe.each([false, true])('glow %s', (glow) => {
    it.each(COLORS)('%s: the label makes 4.5:1 on each stop under the hover filter, label dimmed too', (color) => {
      const palette = getColorFromTheme(theme, color);
      const rule = { ...buttonVariantStyles(theme, 'gradient', palette, color), ...buttonEmphasisStyles(theme, palette, glow, false, 'gradient', color) } as Rule;
      const ink = String(rule.color);
      const stops = String(rule.background).match(/(#[0-9a-f]{3,8}|rgba?\([^)]*\))/gi) ?? [];
      const factor = factorOf((rule['&:hover'] as Rule).filter);
      expect(stops.length).toBe(2);
      expect(Number.isFinite(factor)).toBe(true);
      for (const stop of stops) {
        const lit = paint(stop, factor, [0, 0, 0]);
        expect(exact(paint(ink, factor, lit), lit), `${ink} on ${stop} under brightness(${factor})`).toBeGreaterThanOrEqual(LABEL);
      }
    });
  });
});
