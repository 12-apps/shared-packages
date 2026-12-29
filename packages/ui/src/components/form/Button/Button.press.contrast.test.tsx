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

/** The last value of `property` among the rules `cls` emits at exactly `suffix`. */
const styled = (cls: string, suffix: string, property: string): string | undefined =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText === `.${cls}${suffix}`)
    .map((rule) => rule.style.getPropertyValue(property))
    .filter(Boolean)
    .pop();

interface Painted {
  ink: string;
  fill: string;
}

/** What a button paints at rest, and the word over the ground of a press begun from rest and from the hover. */
function paints(theme: ReturnType<typeof createTheme>, props: ButtonProps): { rest: Painted; held: Array<Painted & { ripple: string }> } {
  render(
    <ThemeProvider theme={theme}>
      <Button {...props} dataTestId="b">
        Salvar
      </Button>
    </ThemeProvider>,
  );
  const cls = String(screen.getByTestId('b').className.split(/\s+/u).find((name) => name.startsWith('css-')));
  const rest = { ink: String(styled(cls, '', 'color')), fill: String(styled(cls, '', 'background-color')) };
  const hover = { ink: styled(cls, ':hover', 'color') ?? rest.ink, fill: styled(cls, ':hover', 'background-color') ?? rest.fill };
  const pressed = `:has(${PRESS})`;
  const held = [rest, hover].map((from) => {
    const ink = styled(cls, pressed, 'color') ?? from.ink;
    return {
      ink,
      fill: styled(cls, pressed, 'background-color') ?? from.fill,
      ripple: styled(cls, `${pressed} .MuiTouchRipple-ripple`, 'color') ?? styled(cls, ` ${PRESS}`, 'color') ?? ink,
    };
  });
  cleanup();
  return { rest, held };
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
