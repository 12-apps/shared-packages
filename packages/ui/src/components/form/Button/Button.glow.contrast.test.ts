/**
 * THE GLOW KEEPS A HELD LABEL AT 4.5:1 (FUT-7096).
 *
 * `glow` lays `filter: brightness()` over the whole button, fill and label
 * alike: 1.05 at rest and 1.1 hovered. A pair the Button holds just over AA
 * lost it under that filter: white on #3a853d read 4.56:1 as painted, 4.18:1
 * under 1.05 and 3.88:1 under 1.1. And because the glow's `&:hover` was spread
 * after the variant's, a glowing gradient lost the hover filter the gradient
 * had held for its own label (`gradientHoverBrightness`).
 *
 * This reads the rule the Button emits with `glow` on, at rest and hovered,
 * for each variant, colour and theme, and measures the label against what it
 * is painted on AS THE FILTER PAINTS IT: every channel of the fill and of the
 * label multiplied by the factor and rounded as the browser rounds it; a
 * translucent or absent fill laid over the page and the paper, which the
 * filter does not reach; the ratio unrounded (round 1: MUI's rounded
 * luminance read painted 4.47-4.49:1 pairs as 4.5). A pair that holds AA
 * without the glow has to hold it with the glow; where it still holds at the
 * glow's look (1.05, 1.1) the look is kept.
 */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { decomposeColor } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import type { UiThemeOptions } from '../../../tokens/theme';
import { glowBrightness } from './Button.hover';
import { buttonEmphasisStyles, buttonVariantStyles, getColorFromTheme } from './Button.styles';

const LABEL = 4.5;
const REST_LOOK = 1.05;
const HOVER_LOOK = 1.1;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const VARIANTS = ['solid', 'outline', 'ghost', 'text', 'glass', 'gradient'] as const;
/** White on #3a853d is 4.56:1: the held pair the triage measured falling to 4.18 and 3.88. */
const HELD = { main: '#3a853d', dark: '#2a6b2d', light: '#3a853d', contrastText: '#ffffff' };
const HOST = { main: '#d9867a', dark: '#9b5f56', light: '#e8aaa1', contrastText: '#140c0b' };
const THEMES: Array<[string, UiThemeOptions]> = [
  ['light', { mode: 'light' }],
  ['dark', { mode: 'dark' }],
  ['light host (white on #3a853d at 4.56:1)', { mode: 'light', palette: { primary: HELD, success: HELD, danger: HELD } }],
  ['host dark (ink #140c0b)', { mode: 'dark', palette: { primary: HOST, secondary: HOST, danger: HOST, success: HOST, warning: HOST, info: HOST } }],
];

type Rule = Record<string, unknown>;

type Rgb = number[];

/** WCAG 2.1 contrast, unrounded (MUI's getLuminance rounds to 3 decimals, which read 4.49 as 4.5). */
const luminance = ([r = 0, g = 0, b = 0]: Rgb): number => {
  const lin = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const exact = (a: Rgb, b: Rgb): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** What the browser paints of a colour under CSS `brightness(f)`: each of r, g, b times f, ROUNDED and capped; a translucent one over `ground`. */
const paint = (color: string, factor: number, ground: Rgb): Rgb => {
  const { values } = decomposeColor(color);
  const lit = values.slice(0, 3).map((v) => Math.min(255, Math.round(v * factor)));
  const alpha = values[3] ?? 1;
  return alpha >= 1 ? lit : lit.map((v, i) => Math.round(v * alpha + (ground[i] ?? 0) * (1 - alpha)));
};
const rgbOf = (color: string): Rgb => paint(color, 1, [0, 0, 0]);

const factorOf = (filter: unknown): number => {
  const match = /brightness\(([\d.]+)\)/.exec(String(filter ?? ''));
  return match ? Number(match[1]) : 1;
};

/** The fills the label is painted on, as the rule writes them. */
const fillsOf = (rule: Rule, variant: string): string[] => {
  if (variant === 'gradient') return String(rule.background).match(/(#[0-9a-f]{3,8}|rgba?\([^)]*\))/gi) ?? [];
  const bg = String(rule.backgroundColor ?? 'transparent');
  return bg === 'transparent' ? [] : [bg];
};

/** The worst ratio of the label over its fills under `factor`; a fill-less or translucent button over the page and the paper. */
const worstUnder = (ink: string, fills: string[], factor: number, grounds: string[]): number => {
  const base = grounds.map(rgbOf);
  const seen = fills.length === 0 ? base : fills.flatMap((fill) => base.map((ground) => paint(fill, factor, ground)));
  return Math.min(...seen.map((surface) => exact(paint(ink, factor, surface), surface)));
};

describe.each(THEMES)('glowing Button, %s theme', (_name, options) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme(options)));
  const grounds = [theme.palette.background.default, theme.palette.background.paper];

  describe.each(VARIANTS)('%s', (variant) => {
    it.each(COLORS)('%s: a label held at AA stays at AA under the glow, at rest and hovered', (color) => {
      const palette = getColorFromTheme(theme, color);
      const own = buttonVariantStyles(theme, variant, palette, color) as Rule;
      const glow = buttonEmphasisStyles(theme, palette, true, false, variant, color) as Rule;
      // Button.tsx spreads the emphasis after the variant: the glow's keys win.
      const rule = { ...own, ...glow };
      const ink = String(rule.color);
      const fills = fillsOf(rule, variant);
      const hover = (rule['&:hover'] ?? {}) as Rule;

      const states: Array<readonly [string, number, number]> = [['rest', factorOf(rule.filter), REST_LOOK]];
      // A glowing gradient's hover filter is the gradient's own (the next test), not the glow's.
      if (variant !== 'gradient') states.push(['hover', factorOf(hover.filter), HOVER_LOOK]);
      for (const [state, factor, look] of states) {
        const held = worstUnder(ink, fills, 1, grounds);
        const under = worstUnder(ink, fills, factor, grounds);
        if (held >= LABEL) expect(under, `${state}: ${ink} under brightness(${factor})`).toBeGreaterThanOrEqual(LABEL);
        // The look is kept wherever it still holds; the glow never darkens the paint.
        if (worstUnder(ink, fills, look, grounds) >= LABEL) expect(factor, state).toBe(look);
        expect(factor, state).toBeGreaterThanOrEqual(1);
        expect(factor, state).toBeLessThanOrEqual(look);
      }
    });
  });

  it.each(COLORS)('%s: a glowing gradient keeps the hover filter the gradient holds for its label', (color) => {
    const palette = getColorFromTheme(theme, color);
    const own = buttonVariantStyles(theme, 'gradient', palette, color) as Rule;
    const glow = buttonEmphasisStyles(theme, palette, true, false, 'gradient', color) as Rule;
    const hover = { ...own, ...glow }['&:hover'] as Rule;
    expect(hover.filter).toBe((own['&:hover'] as Rule).filter);
  });
});

describe('the pair the triage measured', () => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light', palette: { success: HELD } })));
  const palette = getColorFromTheme(theme, 'success');

  it('white on #3a853d is painted as given, and the glow steps under 1.05 and 1.1 to keep 4.5:1', () => {
    const own = buttonVariantStyles(theme, 'solid', palette, 'success') as Rule;
    expect(own.backgroundColor).toBe('#3a853d');
    const glow = buttonEmphasisStyles(theme, palette, true, false, 'solid', 'success') as Rule;
    const rest = factorOf(glow.filter);
    const hovered = factorOf((glow['&:hover'] as Rule).filter);
    expect(rest).toBeLessThan(REST_LOOK);
    expect(hovered).toBeLessThan(HOVER_LOOK);
    for (const factor of [rest, hovered]) {
      expect(exact(rgbOf('#ffffff'), paint('#3a853d', factor, [255, 255, 255]))).toBeGreaterThanOrEqual(LABEL);
    }
  });

  it('keeps the glow and pulse keys it always wrote', () => {
    const glow = buttonEmphasisStyles(theme, palette, true, true, 'solid', 'success') as Rule;
    expect(String(glow.boxShadow)).toContain('!important');
    expect(String((glow['&:hover'] as Rule).transform)).toContain('scale(1.02)');
    expect(glow['&::after']).toBeDefined();
  });
});

describe('glowBrightness', () => {
  it('holds the label at 4.5:1, and at the number it is given', () => {
    const reads = (factor: number): number => exact(paint('#ffffff', factor, [0, 0, 0]), paint('#555555', factor, [0, 0, 0]));
    expect(reads(1)).toBeGreaterThan(7);
    expect(glowBrightness(1.1, '#ffffff', ['#555555'], ['#ffffff'])).toBe(1.1);
    const held = glowBrightness(1.1, '#ffffff', ['#555555'], ['#ffffff'], 7);
    expect(held).toBeLessThan(1.1);
    expect(held).toBeGreaterThan(1);
    expect(reads(held)).toBeGreaterThanOrEqual(7);
    expect(reads(held + 0.01)).toBeLessThan(7);
  });
  it('keeps the look where the brightened pair still holds', () => {
    expect(glowBrightness(1.1, '#000000', ['#ffffff'], ['#ffffff'])).toBe(1.1);
  });
  it('reads a button with no fill of its own on the grounds, which the filter does not reach', () => {
    // A dark label brightened on white loses contrast; on a black ground it gains it.
    expect(glowBrightness(1.1, '#ffffff', [], ['#000000'])).toBe(1.1);
    const onWhite = glowBrightness(1.1, '#757575', [], ['#ffffff']);
    expect(onWhite).toBeLessThan(1.1);
    expect(exact(paint('#757575', onWhite, [255, 255, 255]), [255, 255, 255])).toBeGreaterThanOrEqual(LABEL);
  });
  it('a pair that fails even as painted gets the best factor it saw, never below 1', () => {
    const factor = glowBrightness(1.05, '#ffffff', ['#ffeb3b'], ['#ffffff']);
    expect(factor).toBeGreaterThanOrEqual(1);
    expect(factor).toBeLessThanOrEqual(1.05);
  });
  it('keeps the look for a colour it cannot read, rather than throwing inside a style', () => {
    expect(glowBrightness(1.05, 'var(--brand-ink)', ['#3a853d'], ['#ffffff'])).toBe(1.05);
  });
});
