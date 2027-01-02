/**
 * A BUTTON ON A SOFT GROUND KEEPS ITS PAIRS AT AA (FUT-7256).
 *
 * Reads the rules a grounded button emits, for every colour and every variant
 * with no fill of its own, on each soft ground of the two default themes and
 * of a host that states its own soft fills: the label makes 4.5:1 and an
 * outline's edge 3:1, at rest, hovered, pressed and with `glow`, measured
 * unrounded on the ground as painted (the wash composited over it, and one
 * channel step either side of it: the browser rounds its own way). And it pins
 * the finding: without `ground` some of those pairs miss.
 */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { decomposeColor } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import type { UiThemeOptions } from '../../../tokens/theme';
import type { SoftGroundName } from './Button.base';
import { buttonGroundStyles, groundColor, groundedStyles, unmeasuredOnGround } from './Button.ground.styles';
import { paintOnGround } from './Button.ground';
import { inkOn } from './Button.hover';
import { buttonEmphasisStyles, buttonVariantStyles, getColorFromTheme } from './Button.styles';

const LABEL = 4.5;
const EDGE = 3;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const VARIANTS = ['outline', 'text', 'ghost', 'glass'] as const;
const PAIRS = VARIANTS.flatMap((variant) => COLORS.map((color) => [variant, color] as const));
const GROUNDS: SoftGroundName[] = ['soft-success', 'soft-warning', 'soft-danger', 'soft-info'];
/** A host that states its own soft fills, stronger than the default 8% mix, by day and by night. */
const HOST_DAY = { success: '#d7ead9', warning: '#f6e3c2', error: '#f5d5d2', info: '#d3e4f5' };
const HOST_NIGHT = { success: '#1f3a25', warning: '#40321a', error: '#45211f', info: '#1b3145' };
const THEMES: Array<[string, UiThemeOptions, typeof HOST_DAY | undefined]> = [
  ['light', { mode: 'light' }, undefined],
  ['dark', { mode: 'dark' }, undefined],
  ['host light (stated soft fills)', { mode: 'light' }, HOST_DAY],
  ['host dark (stated soft fills)', { mode: 'dark' }, HOST_NIGHT],
];

type Rule = Record<string, unknown>;
const HOVER = '@media (hover: hover)';
const TOUCH = '@media (hover: none)';

const channels = (color: string): number[] => decomposeColor(color).values.slice(0, 3);
const luminance = (rgb: number[]): number => {
  const [r = 0, g = 0, b = 0] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG ratio, UNROUNDED (MUI's rounds the luminance, so 2.9992 reads as 3), of `ink` on `surface`, a translucent ink composited over it first. */
const ratio = (ink: unknown, surface: string): number => {
  const [light = 0, dark = 0] = [channels(inkOn(String(ink), surface)), channels(surface)].map(luminance).sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
};
/** The worst ratio on `surface` and on the same colour one channel step darker and lighter. */
const paintedRatio = (ink: unknown, surface: string): number =>
  Math.min(...[-1, 0, 1].map((step) => ratio(ink, `rgb(${channels(surface).map((v) => Math.min(255, Math.max(0, v + step))).join(', ')})`)));
/** `color` as `brightness(factor)` paints it, its alpha kept. */
const lit = (color: unknown, factor: number): string => {
  if (color === 'transparent') return 'rgba(0, 0, 0, 0)';
  const { values } = decomposeColor(String(color));
  return `rgba(${[...values.slice(0, 3).map((v) => Math.min(255, Math.round(v * factor))), values[3] ?? 1].join(', ')})`;
};
/** The press as it lies over the button: the ripple's colour at MUI's 30%. */
const RIPPLE = '& .MuiTouchRipple-ripple';
const pressOf = (held: Rule): string => {
  const { values } = decomposeColor(String((held[RIPPLE] as Rule).color));
  return `rgba(${[...values.slice(0, 3), (values[3] ?? 1) * 0.3].join(', ')})`;
};
const brightness = (rule: Rule): number => Number(/^brightness\(([\d.]+)\)$/u.exec(String(rule.filter))?.[1]);
/** A translucent fill as the eye sees it over `ground`. */
const over = (fill: unknown, ground: string): string => (fill === 'transparent' ? ground : inkOn(String(fill), ground));

describe.each(THEMES)('a button on a soft ground, %s theme', (_name, options, soft) => {
  const base = muiThemeOptionsFrom(createUiTheme(options));
  const theme = createTheme(soft === undefined ? base : { ...base, uiSoftSignal: soft });

  describe.each(GROUNDS)('ground %s', (ground) => {
    const fill = groundColor(theme, ground);
    const rulesFor = (variant: string, color: string): { own: Rule; held: Rule } => {
      const palette = getColorFromTheme(theme, color);
      return {
        own: buttonVariantStyles(theme, variant, palette, color) as Rule,
        held: buttonGroundStyles(theme, variant, palette, color, ground) as Rule,
      };
    };

    it.each(PAIRS)('%s %s: the label makes 4.5:1 at rest and hovered', (variant, color) => {
      const { own, held } = rulesFor(variant, color);
      const hover = (held[HOVER] as Rule)['&:hover'] as Rule;
      const rest = over(own.backgroundColor, fill);

      expect(paintedRatio(held.color, rest), `rest ${String(held.color)} on ${rest}`).toBeGreaterThanOrEqual(LABEL);
      const washed = over(hover.backgroundColor, fill);
      expect(paintedRatio(hover.color, washed), `hover ${String(hover.color)} on ${washed}`).toBeGreaterThanOrEqual(LABEL);
    });

    it.each(PAIRS)('%s %s: a press is seen, and the label and the edge hold under it', (variant, color) => {
      const { own, held } = rulesFor(variant, color);
      const hover = (held[HOVER] as Rule)['&:hover'] as Rule;
      // Pressed under a pointer (over the hover) and by a finger (over the rest look).
      for (const [look, under] of [[hover, over(hover.backgroundColor, fill)], [held, over(own.backgroundColor, fill)]] as const) {
        const pressed = over(pressOf(held), under);
        expect(ratio(pressed, under), `press ${pressed} over ${under}`).toBeGreaterThanOrEqual(1.05);
        expect(paintedRatio(look.color, pressed), `label ${String(look.color)} on ${pressed}`).toBeGreaterThanOrEqual(LABEL);
        if (variant === 'outline') expect(paintedRatio(look.borderColor, pressed), `edge on ${pressed}`).toBeGreaterThanOrEqual(EDGE);
      }
    });

    it.each(PAIRS)('%s %s with glow: the label and the edge hold under its filter, at rest, hovered and pressed', (variant, color) => {
      const { own, held } = rulesFor(variant, color);
      const palette = getColorFromTheme(theme, color);
      const glow = groundedStyles(theme, variant, palette, color, ground)(buttonEmphasisStyles(theme, palette, true, false, variant, color), {}) as Rule;
      const hover = (held[HOVER] as Rule)['&:hover'] as Rule;
      // On a touch screen the glow's own `:hover` filter lies over the rest look, so both filters are read on both looks.
      for (const factor of [brightness(glow), brightness(glow['&:hover'] as Rule)]) {
        expect(factor).toBeGreaterThanOrEqual(1);
        for (const [look, paint] of [[held, own.backgroundColor], [hover, hover.backgroundColor]] as const) {
          const under = over(lit(paint, factor), fill);
          for (const surface of [under, over(lit(pressOf(held), factor), under)]) {
            expect(ratio(lit(look.color, factor), surface), `label x${factor} on ${surface}`).toBeGreaterThanOrEqual(LABEL);
            if (variant === 'outline') expect(ratio(lit(look.borderColor, factor), surface), `edge x${factor} on ${surface}`).toBeGreaterThanOrEqual(EDGE);
          }
        }
      }
    });

    it.each(COLORS)('outline %s: the edge makes 3:1 at rest, and hovered on the ground and on its wash', (color) => {
      const { held } = rulesFor('outline', color);
      const hover = (held[HOVER] as Rule)['&:hover'] as Rule;

      expect(paintedRatio(held.borderColor, fill), `rest edge ${String(held.borderColor)} on ${fill}`).toBeGreaterThanOrEqual(EDGE);
      for (const surface of [fill, over(hover.backgroundColor, fill)]) {
        expect(paintedRatio(hover.borderColor, surface), `hover edge ${String(hover.borderColor)} on ${surface}`).toBeGreaterThanOrEqual(EDGE);
      }
    });

    it.each(VARIANTS)('%s: a touch screen keeps the rest look under :hover', (variant) => {
      const { own, held } = rulesFor(variant, 'primary');
      const touch = (held[TOUCH] as Rule)['&:hover'] as Rule;

      expect(touch.color).toBe(held.color);
      expect(touch.backgroundColor).toBe(own.backgroundColor);
      expect(touch.borderColor).toBe(held.borderColor);
    });

    it.each(['solid', 'gradient'] as const)('%s reads its own fill: the ground changes nothing', (variant) => {
      expect(buttonGroundStyles(theme, variant, getColorFromTheme(theme, 'primary'), 'primary', ground)).toEqual({});
    });
  });

  it('changes nothing with no ground', () => {
    expect(buttonGroundStyles(theme, 'outline', getColorFromTheme(theme, 'primary'), 'primary', undefined)).toEqual({});
  });
});

describe('the finding: an ungrounded button on a soft fill', () => {
  it('a light primary outline label misses 4.5:1 on a host soft success fill, and holds with ground', () => {
    const theme = createTheme({ ...muiThemeOptionsFrom(createUiTheme({ mode: 'light' })), uiSoftSignal: HOST_DAY });
    const palette = getColorFromTheme(theme, 'primary');
    const own = buttonVariantStyles(theme, 'outline', palette, 'primary') as Rule;
    const held = buttonGroundStyles(theme, 'outline', palette, 'primary', 'soft-success') as Rule;

    expect(ratio(own.color, HOST_DAY.success)).toBeLessThan(LABEL);
    expect(ratio(held.color, HOST_DAY.success)).toBeGreaterThanOrEqual(LABEL);
  });

  it('keeps the variant\'s own ink wherever it already holds on the ground', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light' })));
    const palette = getColorFromTheme(theme, 'neutral');
    const own = buttonVariantStyles(theme, 'outline', palette, 'neutral') as Rule;
    const held = buttonGroundStyles(theme, 'outline', palette, 'neutral', 'soft-info') as Rule;

    expect(held.color).toBe(own.color);
  });

  it.each(['var(--soft-success)', 'color-mix(in srgb, #2e7d32 8%, #fff)', 'honeydew', 'rgba(46, 125, 50, 0.08)'])('leaves the button as it was on a ground that cannot be measured, and names it: %s', (success) => {
    const theme = createTheme({ ...muiThemeOptionsFrom(createUiTheme({ mode: 'light' })), uiSoftSignal: { success } });
    for (const color of ['primary', 'neutral']) {
      const palette = getColorFromTheme(theme, color);
      expect(buttonGroundStyles(theme, 'outline', palette, color, 'soft-success')).toEqual({});
      expect(unmeasuredOnGround(theme, 'outline', palette, color, 'soft-success')).toBe(success);
    }
  });

  it.each(['#d7ead9', '#D7EAD9', '#cec', 'rgb(215, 234, 217)', 'hsl(126, 31%, 88%)'])('measures a stated ground written as %s', (success) => {
    const theme = createTheme({ ...muiThemeOptionsFrom(createUiTheme({ mode: 'light' })), uiSoftSignal: { success } });
    const palette = getColorFromTheme(theme, 'primary');
    expect(unmeasuredOnGround(theme, 'outline', palette, 'primary', 'soft-success')).toBeUndefined();
    expect(buttonGroundStyles(theme, 'outline', palette, 'primary', 'soft-success')).toHaveProperty('color');
  });

  it('a glow that would lose only the line of a hovered button is refused', () => {
    const { ink, litInk, litEdge, holdsUnder } = paintOnGround({ ground: '#ffffff', ink: '#000000', litAlpha: 0.1, litEdge: '#8a8a8a' }, { white: '#fff', black: '#000' });
    expect([ink, litInk, litEdge !== undefined]).toEqual(['#000000', '#000000', true]);
    expect([holdsUnder(1), holdsUnder(1.4)]).toEqual([true, false]);
  });

  it('does not swallow an error the maths throws', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light' })));
    const broken = { ...theme, palette: { ...theme.palette, common: { ...theme.palette.common, black: 'var(--ink)' } } } as typeof theme;
    expect(() => paintOnGround({ ground: '#d7ead9', ink: '#e65100', litAlpha: 0.1 }, { white: '#fff', black: 'var(--ink)' })).toThrow(/var\(--ink\)/u);
    expect(() => buttonGroundStyles(broken, 'outline', getColorFromTheme(theme, 'warning'), 'warning', 'soft-success')).toThrow();
  });
});
