/**
 * A HOVERED BUTTON KEEPS ITS LABEL AT AA AND ITS BOUNDARY AT 3:1 (FUT-6356).
 *
 * Every variant paints a hover colour chosen for another job: the solid hover
 * was `palette.dark` (3.83:1 under a dark label in the dark theme, so every
 * InlineConfirm verb failed while hovered), the outline border hovered to the
 * same dark step, and the washes move the surface toward the label. This reads
 * the rule the Button emits for each variant, colour and mode, on the two
 * default themes and on a host-style palette (a dark brand with a dark label).
 *
 * "Still shifts" is a minimum, not an inequality: the hover has to move the
 * painted fill by at least {@link MIN_SHIFT} levels (of 255) on one channel,
 * about 3%, which is where a 10% wash over a light or dark paper lands; a
 * gradient moves by its `brightness()` factor (at least 0.1 from 1), and glass,
 * whose fill is a translucent paper over a backdrop the test cannot see, by its lift.
 */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { blend, decomposeColor, getContrastRatio, recomposeColor } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import type { UiThemeOptions } from '../../../tokens/theme';
import { holdContrast, inkOn } from './Button.hover';
import { buttonVariantStyles, getColorFromTheme } from './Button.styles';

const LABEL = 4.5;
const BOUNDARY = 3;
const MIN_SHIFT = 8;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const VARIANTS = ['solid', 'outline', 'ghost', 'text', 'glass', 'gradient'] as const;
const HOST = { main: '#d9867a', dark: '#9b5f56', light: '#e8aaa1', contrastText: '#140c0b' };
const THEMES: Array<[string, UiThemeOptions]> = [
  ['light', { mode: 'light' }],
  ['dark', { mode: 'dark' }],
  [
    'host dark (ink #140c0b, dark #9b5f56)',
    { mode: 'dark', palette: { primary: HOST, secondary: HOST, danger: HOST, success: HOST, warning: HOST, info: HOST } },
  ],
];

type Rule = Record<string, unknown>;

/** A colour as the eye sees it: its alpha laid over `surface`. */
function seen(color: string, surface: string): string {
  const { values } = decomposeColor(color);
  return blend(surface, recomposeColor({ type: 'rgb', values: values.slice(0, 3) }), values[3] ?? 1);
}

const shiftOf = (a: string, b: string): number =>
  Math.max(...decomposeColor(a).values.slice(0, 3).map((v, i) => Math.abs(v - (decomposeColor(b).values[i] ?? 0))));

describe.each(THEMES)('hovered Button, %s theme', (_name, options) => {
  const ui = createUiTheme(options);
  const theme = createTheme(muiThemeOptionsFrom(ui));
  const paper = theme.palette.background.paper;

  describe.each(VARIANTS)('%s', (variant) => {
    it.each(COLORS)('%s: label >= 4.5:1, boundary >= 3:1, and the hover still shifts', (color) => {
      const palette = getColorFromTheme(theme, color);
      const rest = buttonVariantStyles(theme, variant, palette, color) as Rule;
      const hover = rest['&:hover'] as Rule;
      const ink = String(hover.color ?? rest.color);
      const hoverBg = String(hover.backgroundColor ?? '');

      if (variant === 'gradient') {
        const stops = String(rest.background).match(/(#[0-9a-f]{6}|rgba?\([^)]*\))/gi) ?? [];
        const factor = Number(/brightness\(([\d.]+)\)/.exec(String(hover.filter))?.[1]);
        const lit = stops.map((stop) => {
          const { values } = decomposeColor(stop);
          return recomposeColor({ type: 'rgb', values: values.slice(0, 3).map((v) => Math.min(255, v * factor)) });
        });
        for (const stop of lit) expect(getContrastRatio(inkOn(ink, stop), stop)).toBeGreaterThanOrEqual(LABEL);
        // FUT-7096: the label is dimmed with the stops, so where no rung of the
        // ladder keeps it at AA the filter is 1 (Button.gradient-hover.contrast.test.ts
        // measures that). The hover still moves: the lift and the deeper shadow.
        if (factor !== 1) expect(Math.abs(factor - 1)).toBeGreaterThanOrEqual(0.1 - 1e-9);
        expect(String(hover.transform)).toContain('translateY');
        expect(hover.boxShadow).not.toBe(rest.boxShadow);
        return;
      }

      const fill = variant === 'solid' ? hoverBg : seen(hoverBg, paper);
      // FUT-6356: a translucent ink is judged laid over the fill, as the eye sees it.
      expect(getContrastRatio(inkOn(ink, fill), fill)).toBeGreaterThanOrEqual(LABEL);
      if (variant === 'outline') {
        const edge = String(hover.borderColor);
        expect(getContrastRatio(edge, paper)).toBeGreaterThanOrEqual(BOUNDARY);
        expect(getContrastRatio(edge, fill)).toBeGreaterThanOrEqual(BOUNDARY);
      }
      if (variant === 'glass') {
        expect(String(hover.transform)).toContain('translateY');
        return;
      }
      const restFill = variant === 'solid' ? String(rest.backgroundColor) : paper;
      expect(shiftOf(fill, restFill)).toBeGreaterThanOrEqual(MIN_SHIFT);
    });
  });
});

describe('holdContrast', () => {
  const abs = { white: '#fff', black: '#000' };
  it('returns the colour untouched when it already holds', () => {
    expect(holdContrast('#000000', ['#ffffff'], LABEL, abs)).toBe('#000000');
  });
  it('steps until the first passing step and no further', () => {
    const out = holdContrast('#9b5f56', ['#140c0b'], LABEL, abs);
    expect(getContrastRatio(out, '#140c0b')).toBeGreaterThanOrEqual(LABEL);
  });
  it('terminates when nothing passes and returns the best ratio it saw, never the failing start', () => {
    const against = ['#777777', '#000000', '#ffffff'];
    const out = holdContrast('#808080', against, LABEL, abs);
    const worst = (c: string): number => Math.min(...against.map((a) => getContrastRatio(c, a)));
    expect(worst(out)).toBeGreaterThanOrEqual(worst('#808080'));
  });
  it('judges a translucent colour composited over what it sits on', () => {
    const out = holdContrast('#a36b63', ['rgba(0, 0, 0, 0.87)'], LABEL, abs);
    expect(getContrastRatio(inkOn('rgba(0, 0, 0, 0.87)', out), out)).toBeGreaterThanOrEqual(LABEL);
  });
  it('does not throw on a colour it cannot read', () => {
    expect(holdContrast('var(--brand)', ['#fff'], LABEL, abs)).toBe('var(--brand)');
  });
});
