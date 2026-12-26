/**
 * A BUTTON ON A SOFT GROUND KEEPS ITS PAIRS AT AA (FUT-7256).
 *
 * Reads the rules a grounded button emits, for every colour and every variant
 * with no fill of its own, on each soft ground of the two default themes and
 * of a host that states its own soft fills: the label makes 4.5:1 and an
 * outline's edge 3:1, at rest and hovered, measured on the ground as painted
 * (the wash composited over it). And it pins the finding: without `ground`
 * some of those pairs miss.
 */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import type { UiThemeOptions } from '../../../tokens/theme';
import type { ButtonGround } from './Button.base';
import { buttonGroundStyles, groundColor } from './Button.ground.styles';
import { inkOn } from './Button.hover';
import { buttonVariantStyles, getColorFromTheme } from './Button.styles';

const LABEL = 4.5;
const EDGE = 3;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const VARIANTS = ['outline', 'text', 'ghost', 'glass'] as const;
const GROUNDS: ButtonGround[] = ['soft-success', 'soft-warning', 'soft-danger', 'soft-info'];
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

/** WCAG ratio of `ink` on `surface`, a translucent ink composited over it first. */
const ratio = (ink: unknown, surface: string): number => getContrastRatio(inkOn(String(ink), surface), surface);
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

    it.each(VARIANTS.flatMap((variant) => COLORS.map((color) => [variant, color] as const)))('%s %s: the label makes 4.5:1 at rest and hovered', (variant, color) => {
      const { own, held } = rulesFor(variant, color);
      const hover = (held[HOVER] as Rule)['&:hover'] as Rule;
      const rest = over(own.backgroundColor, fill);

      expect(ratio(held.color, rest), `rest ${String(held.color)} on ${rest}`).toBeGreaterThanOrEqual(LABEL);
      const lit = over(hover.backgroundColor, fill);
      expect(ratio(hover.color, lit), `hover ${String(hover.color)} on ${lit}`).toBeGreaterThanOrEqual(LABEL);
    });

    it.each(COLORS)('outline %s: the edge makes 3:1 at rest, and hovered on the ground and on its wash', (color) => {
      const { held } = rulesFor('outline', color);
      const hover = (held[HOVER] as Rule)['&:hover'] as Rule;

      expect(ratio(held.borderColor, fill), `rest edge ${String(held.borderColor)} on ${fill}`).toBeGreaterThanOrEqual(EDGE);
      for (const surface of [fill, over(hover.backgroundColor, fill)]) {
        expect(ratio(hover.borderColor, surface), `hover edge ${String(hover.borderColor)} on ${surface}`).toBeGreaterThanOrEqual(EDGE);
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

  it('leaves the button as it was on a ground the tokens cannot read', () => {
    const theme = createTheme({ ...muiThemeOptionsFrom(createUiTheme({ mode: 'light' })), uiSoftSignal: { success: 'var(--soft-success)' } });
    expect(buttonGroundStyles(theme, 'outline', getColorFromTheme(theme, 'primary'), 'primary', 'soft-success')).toEqual({});
  });
});
