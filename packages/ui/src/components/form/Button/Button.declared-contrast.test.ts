/**
 * EVERY PLACE THE BUTTON HOLDS A COLOUR READS THE RATIO THE THEME DECLARES (FUT-8028).
 *
 * The suites beside this one run at the default 4.5 and 3, where a call that
 * forgot to pass the theme's ratio paints the same. Each test here declares
 * another ratio and reads one state, so that call alone turns it red.
 */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { blend, decomposeColor } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { buttonEmphasisStyles, buttonVariantStyles, getColorFromTheme } from './Button.styles';
import { tintOf } from '../../../tokens/declared-role';

type Rule = Record<string, unknown>;

/** `neutral` borders in the theme's secondary text, translucent: no step of its rgb makes it stronger than its alpha. */
const COLOURED = ['primary', 'secondary', 'success', 'info', 'danger'] as const;
const COLORS = ['primary', 'secondary', 'success', 'info', 'danger', 'neutral'] as const;
const themeAt = (contrast: { text?: number; nonText?: number }, mode: 'light' | 'dark') =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast })));
const factorOf = (filter: unknown): number => Number(/brightness\(([\d.]+)\)/.exec(String(filter))?.[1] ?? Number.NaN);
const stopsOf = (rule: Rule): string[] => String(rule.background).match(/(#[0-9a-f]{3,8}|rgba?\([^)]*\))/gi) ?? [];
/** An opaque colour as `brightness(factor)` paints it. */
const lit = (color: string, factor: number): string =>
  `rgb(${decomposeColor(color).values.slice(0, 3).map((v) => Math.min(255, Math.round(v * factor))).join(', ')})`;

describe.each(['light', 'dark'] as const)('a theme at contrast.text 7, %s', (mode) => {
  const theme = themeAt({ text: 7 }, mode);
  const paper = theme.palette.background.paper;
  const ruleOf = (variant: string, color: string): Rule => buttonVariantStyles(theme, variant, getColorFromTheme(theme, color), color) as Rule;
  const hoverOf = (variant: string, color: string): Rule => ruleOf(variant, color)['&:hover'] as Rule;

  it.each(COLORS)('%s: the solid holds 7 at rest and hovered', (color) => {
    const rule = ruleOf('solid', color);
    expect(exactSeen(String(rule.color), String(rule.backgroundColor))).toBeGreaterThanOrEqual(7);
    expect(exactSeen(String(rule.color), String(hoverOf('solid', color).backgroundColor))).toBeGreaterThanOrEqual(7);
  });

  it.each(COLORS)('%s: both stops of the gradient hold 7', (color) => {
    const rule = ruleOf('gradient', color);
    const stops = stopsOf(rule);
    expect(stops).toHaveLength(2);
    for (const stop of stops) expect(exactSeen(String(rule.color), stop)).toBeGreaterThanOrEqual(7);
  });

  it.each(['ghost', 'text'])('%s: the label holds 7 over its hover wash', (variant) => {
    for (const color of COLORS) {
      const palette = getColorFromTheme(theme, color);
      const ground = blend(paper, tintOf(palette), 0.1);
      expect(exactSeen(String(hoverOf(variant, color).color), ground), color).toBeGreaterThanOrEqual(6.99);
    }
  });

  it('outline: the label holds 7 over its hover wash', () => {
    for (const color of COLORS) {
      const rest = String(ruleOf('outline', color).color);
      expect(exactSeen(String(hoverOf('outline', color).color), blend(paper, rest, 0.1)), color).toBeGreaterThanOrEqual(6.99);
    }
  });
});

/** White on this reads 7.3:1: it holds 7 as painted, and loses it under the look of a filter. */
const NEAR = { main: '#565656', light: '#565656', dark: '#404040', contrastText: '#ffffff' };

describe('a filter over a label held at 7', () => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ contrast: { text: 7 }, palette: { success: NEAR } })));
  const palette = getColorFromTheme(theme, 'success');

  it('the gradient hover keeps 7 under its brightness()', () => {
    const rule = buttonVariantStyles(theme, 'gradient', palette, 'success') as Rule;
    const factor = factorOf((rule['&:hover'] as Rule).filter);
    for (const stop of stopsOf(rule)) {
      expect(exactSeen(lit(String(rule.color), factor), lit(stop, factor))).toBeGreaterThanOrEqual(7);
    }
  });

  it('the glow keeps 7 under its brightness(), at rest and hovered', () => {
    const fill = String((buttonVariantStyles(theme, 'solid', palette, 'success') as Rule).backgroundColor);
    const glow = buttonEmphasisStyles(theme, palette, true, false, 'solid', 'success') as Rule;
    for (const filter of [glow.filter, (glow['&:hover'] as Rule).filter]) {
      expect(exactSeen(lit('#ffffff', factorOf(filter)), lit(fill, factorOf(filter)))).toBeGreaterThanOrEqual(7);
    }
  });
});

describe('a theme below the default', () => {
  it('glass at contrast.text 3: the hover keeps the resting label, already held at 3 on the paper', () => {
    const theme = themeAt({ text: 3 }, 'light');
    const rule = buttonVariantStyles(theme, 'glass', getColorFromTheme(theme, 'info'), 'info') as Rule;
    expect(exactSeen(String(rule.color), '#fff')).toBeLessThan(4.5);
    expect((rule['&:hover'] as Rule).color).toBe(rule.color);
  });
});

describe('a theme at contrast.nonText 6', () => {
  it.each(['light', 'dark'] as const)('%s: the hovered outline holds its border at 6 on the paper and on its wash', (mode) => {
    const theme = themeAt({ nonText: 6 }, mode);
    const paper = theme.palette.background.paper;
    for (const color of COLOURED) {
      const rule = buttonVariantStyles(theme, 'outline', getColorFromTheme(theme, color), color) as Rule;
      const edge = String((rule['&:hover'] as Rule).borderColor);
      for (const ground of [paper, blend(paper, String(rule.color), 0.1)]) {
        expect(exactSeen(edge, ground), `${color} ${edge}`).toBeGreaterThanOrEqual(5.99);
      }
    }
  });
});
