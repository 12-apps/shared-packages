/**
 * A HELD BUTTON'S WORD READS NO WORSE THAN AT REST (FUT-8231).
 *
 * MUI's press ripple is the word's own ink at 30%, under the word: it took a
 * light outline label from 4.56:1 to 3.06:1. This reads the rules the button
 * emits, lays what a press paints over the ground as the browser does, and
 * measures the word: on the theme's grounds and on grounds no button can know,
 * from rest (a touch) and from the hover (a mouse).
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { inkOn, laidOver, worstRatio } from '../../../tokens/hold-contrast';
import { pageGrounds } from '../../../tokens/page-grounds';
import { createUiTheme } from '../../../tokens/theme';
import { Button } from './Button';
import type { ButtonProps } from './Button.types';

/** `rippleVisible`'s opacity in MUI's TouchRipple. */
const RIPPLE_OPACITY = 0.3;
const PRESS = '.MuiTouchRipple-ripple:not(.MuiTouchRipple-ripplePulsate)';
const VARIANTS = ['outline', 'text', 'ghost', 'glass'] as const;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
/** Brands at both ends, in the middle, and saturated. */
const BRANDS = ['#ffe45c', '#101010', '#f5f5f5', '#767676', '#e4007c', '#00c2a8'] as const;
/** Grounds a host may paint and the button is not told: a photo, a hero band, a tinted card. */
const UNKNOWN = ['#000000', '#3b3b3b', '#767676', '#b9c4a0', '#7a1f3d', '#ffffff'];

afterEach(cleanup);

/** What the browser matches while the button is in a state, with each suffix's weight over the button's own class. */
const REST: Record<string, number> = { '': 0 };
const HOVERED = { ...REST, ':hover': 1 };
const touched = (active: boolean): Record<string, number> => ({ '': 0, [`:has(${PRESS})`]: 2, ...(active ? { '.active': 1 } : {}) });
const clicked = (active: boolean): Record<string, number> => ({
  ...HOVERED,
  ...touched(active),
  [`:where(:has(${PRESS})):hover`]: 1,
  ...(active ? {} : { [`:where(:has(${PRESS}):not(.active)):hover`]: 1 }),
});

/** A rule, or the rules of an `@supports` the browsers of today all answer. */
const supported = (rule: CSSRule): CSSRule[] => (rule.cssText.startsWith('@supports') ? Array.from((rule as CSSGroupingRule).cssRules) : [rule]);

/** The value of `property` that wins among the rules `cls` emits at these suffixes: the heaviest, then the last. */
const winner = (cls: string, suffixes: Record<string, number>, property: string): string | undefined =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules).flatMap(supported))
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.style.getPropertyValue(property) !== '')
    .map((rule) => ({ weight: suffixes[rule.selectorText.replace(`.${cls}`, '')], value: rule.style.getPropertyValue(property) }))
    .filter((rule): rule is { weight: number; value: string } => rule.weight !== undefined)
    .sort((one, other) => one.weight - other.weight)
    .pop()?.value;

const pick = (from: Record<string, number>, suffix: string): Record<string, number> =>
  Object.fromEntries(Object.entries(from).map(([own, weight]) => [`${own}${suffix}`, weight]));

interface Painted {
  ink: string;
  fill: string;
}

/** What a button paints at rest, and the word over the ground of a press begun from rest and from the hover. */
function paints(theme: ReturnType<typeof createTheme>, props: ButtonProps): { rest: Painted; hover: Painted; held: Array<Painted & { ripple: string }> } {
  render(
    <ThemeProvider theme={theme}>
      <Button {...props} dataTestId="b">
        Salvar
      </Button>
    </ThemeProvider>,
  );
  const cls = String(screen.getByTestId('b').className.split(/\s+/u).find((name) => name.startsWith('css-')));
  const painted = (state: Record<string, number>): Painted => ({
    ink: String(winner(cls, state, 'color')),
    fill: String(winner(cls, state, 'background-color')),
  });
  const active = props.active === true;
  const held = [touched(active), clicked(active)].map((state) => {
    const own = painted(state);
    return { ...own, ripple: winner(cls, { ...pick(state, ` ${PRESS}`), ...pick(state, ' .MuiTouchRipple-ripple') }, 'color') ?? own.ink };
  });
  const rest = painted(active ? { '': 0, '.active': 1 } : REST);
  const hover = painted(HOVERED);
  cleanup();
  return { rest, hover, held };
}

const under = (color: string, ground: string): string => (color === 'transparent' ? ground : inkOn(color, ground));

/** Every reading of a held word that is under the theme's number and under what the same word reads at rest. */
function lost(theme: ReturnType<typeof createTheme>, props: ButtonProps, text: number): string[] {
  const { rest, held } = paints(theme, props);
  return [...pageGrounds(theme), ...UNKNOWN].flatMap((ground) => {
    const floor = Math.min(text, worstRatio(rest.ink, [under(rest.fill, ground)], 1));
    return held.flatMap(({ ink, fill, ripple }) => {
      const filled = under(fill, ground);
      const washed = ripple === 'transparent' ? filled : laidOver(filled, inkOn(ripple, filled), RIPPLE_OPACITY);
      const reads = worstRatio(ink, [washed], 1);
      return reads < floor ? [`${props.variant} ${props.color} on ${ground}: ${reads.toFixed(2)} < ${floor.toFixed(2)}`] : [];
    });
  });
}

describe.each(['light', 'dark'] as const)('a held button, %s', (mode) => {
  describe.each([4.5, 7])('text at %s', (text) => {
    it.each(VARIANTS)('%s: the word of every role keeps the theme number, or its reading at rest', (variant) => {
      const theme = createTheme({ ...muiThemeOptionsFrom(createUiTheme({ mode })), contrast: { text } });
      expect(COLORS.flatMap((color) => lost(theme, { variant, color }, text))).toEqual([]);
    });

    it.each(VARIANTS)('%s: so does the word of any brand', (variant) => {
      const readings = BRANDS.flatMap((main) => {
        const theme = createTheme({ ...muiThemeOptionsFrom(createUiTheme({ mode, palette: { primary: { main } } })), contrast: { text } });
        return lost(theme, { variant, color: 'primary' }, text);
      });
      expect(readings).toEqual([]);
    });
  });
});

describe.each(['light', 'dark'] as const)('a held button whose caller paints it, %s', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
  const own = { color: 'rgb(250, 240, 230)', backgroundColor: 'rgb(18, 52, 86)' };
  const lit = { color: 'rgb(255, 255, 255)', backgroundColor: 'rgb(30, 70, 110)' };

  it.each(VARIANTS)('%s: a touch keeps the ink and the fill of its `sx`', (variant) => {
    const { rest, held } = paints(theme, { variant, sx: own });
    expect(rest).toEqual({ ink: own.color, fill: own.backgroundColor });
    expect(held[0]).toEqual({ ...rest, ripple: 'transparent' });
  });

  it.each(VARIANTS)('%s: a mouse keeps the hover of its `sx`', (variant) => {
    const { hover, held } = paints(theme, { variant, sx: { ...own, '&:hover': lit } });
    expect(hover).toEqual({ ink: lit.color, fill: lit.backgroundColor });
    expect(held[1]).toEqual({ ...hover, ripple: 'transparent' });
  });

  it('a selected text button keeps its wash', () => {
    const painted = paints(theme, { variant: 'text', active: true });
    const wash = painted.rest.fill;
    expect(wash).not.toBe('transparent');
    expect(painted.held.map(({ fill }) => fill)).toEqual([wash, wash]);
  });

  it.each(['outline', 'ghost', 'glass'] as const)('a selected %s button, which draws no wash at rest, wears its rest look under a mouse too', (variant) => {
    const { rest, held } = paints(theme, { variant, active: true });
    expect(held).toEqual([{ ...rest, ripple: 'transparent' }, { ...rest, ripple: 'transparent' }]);
  });
});
