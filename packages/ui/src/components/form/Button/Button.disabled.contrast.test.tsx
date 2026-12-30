/**
 * THE LABEL OF A WEB BUTTON THAT IS OFF READS IN THE RANGE THE THEME DECLARES (FUT-9516), on every variant, mode and
 * surface, disabled or loading. Read off what the button writes in the page.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { softGround } from '../../../button-extras';
import { createTheme, ThemeProvider, type Theme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { emittedCss } from '../../layout/SettingCard/__tests__/emitted-css';
import { Button } from './Button';
import { BRANDS, COLORS, FAINT_ENABLED, isOverAllowed, MODES, RANGES, readingsOn, solvedThemeFor, surfacesOf, themeFor, VARIANTS } from './__tests__/Button.disabled.cases';
import { groundColor } from './Button.ground.styles';
import type { ButtonProps } from './Button.types';

afterEach(cleanup);

const COLOUR = /rgba?\([^)]*\)|#[\da-f]{3,8}/giu;

/** The last `property` of the rules `applies` picks; a browser weighs `.Mui-disabled` over the bare class, so those are asked first. */
const written = (css: string, property: string, applies: (selector: string) => boolean): string | undefined => {
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)/gu)].filter(([, selector = '']) => applies(selector.trim()));
  const found = rules.flatMap(([, , body = '']) => [...body.matchAll(new RegExp(`(?:^|;)\\s*${property}:([^;]+)`, 'gu'))].map((match) => match[1] ?? ''));
  return found[found.length - 1];
};

const isOff = (selector: string): boolean => /^\.css-[\w-]+\.Mui-disabled$/u.test(selector);
const isBare = (selector: string): boolean => /^\.css-[\w-]+$/u.test(selector);

interface Look {
  ink: string;
  fills: string[];
}

function lookOf(theme: Theme, props: Partial<ButtonProps>): Look {
  render(
    <ThemeProvider theme={theme}>
      <Button {...props} dataTestId="b">Salvar</Button>
    </ThemeProvider>,
  );
  const css = emittedCss(screen.getByTestId('b'));
  cleanup();
  const off = Boolean(props.disabled || props.loading);
  const read = (property: string): string | undefined => (off ? written(css, property, isOff) : undefined) ?? written(css, property, isBare);
  const image = written(css, 'background', isBare)?.match(COLOUR);
  const fill = read('background-color');
  return { ink: read('color') ?? '', fills: image ? [...image] : fill && fill !== 'transparent' ? [fill] : [] };
}

/** `variant` off in every colour; loading, which wears the same class, in one. */
const offOf = (variant: ButtonProps['variant']): Partial<ButtonProps>[] =>
  [...COLORS.map((color) => ({ variant, color, disabled: true })), { variant, color: 'primary', loading: true }];

const named = ({ variant, color, loading }: Partial<ButtonProps>, brand: { primary: string }, on: string): string =>
  `${variant} ${color}${loading ? ' loading' : ''} of ${brand.primary} on ${on}`;

describe.each(RANGES)('the label of a web Button that is off, $name', ({ contrast, min, max, brands }) => {
  it.each(MODES.flatMap((mode) => VARIANTS.map((variant) => ({ mode, variant }))))('$variant, $mode', ({ mode, variant }) => {
    const outside = brands.flatMap((brand) => {
      const theme = createTheme(muiThemeOptionsFrom(themeFor(mode, brand, contrast)));
      return offOf(variant).flatMap((props) => {
        const { ink, fills } = lookOf(theme, props);
        return Object.entries(surfacesOf(mode)).flatMap(([on, surface]) => {
          const { low, high } = readingsOn(ink, fills, surface);
          // A gradient keeps its two stops painted: where they lie too far apart for one ink, the worse of the two is the one held.
          const over = variant === 'gradient' && high / low > max / min ? low : high;
          const isOver = over > max && !isOverAllowed(mode, variant !== 'gradient' && fills.length > 0, on, min);
          return low >= min && !isOver ? [] : [`${named(props, brand, on)}: ${low.toFixed(2)} to ${high.toFixed(2)}`];
        });
      });
    });
    expect(outside).toEqual([]);
  });
});

describe('a web Button that is off', () => {
  it.each(MODES.flatMap((mode) => VARIANTS.map((variant) => ({ mode, variant }))))('is quieter than the same button on, wherever that one reads itself: $variant, $mode', ({ mode, variant }) => {
    const louder = BRANDS.flatMap((brand) => {
      const theme = createTheme(muiThemeOptionsFrom(solvedThemeFor(mode, brand)));
      return COLORS.flatMap((color) => {
        const [on, off] = [lookOf(theme, { variant, color }), lookOf(theme, { variant, color, disabled: true })];
        const isLouder = Object.values(surfacesOf(mode)).some((surface) => readingsOn(off.ink, off.fills, surface).low >= readingsOn(on.ink, on.fills, surface).low);
        return isLouder ? [`${variant} ${color} of ${brand.primary}`] : [];
      });
    });
    expect(louder.sort()).toEqual(FAINT_ENABLED[mode].filter((name) => name.startsWith(variant)));
  });

  it.each(MODES)('is calculated on the soft ground it is told, %s', (mode) => {
    const theme = createTheme(muiThemeOptionsFrom(themeFor(mode, BRANDS[0]!)));
    const grounds = ['soft-success', 'soft-warning', 'soft-danger'] as const;
    const outside = grounds.flatMap((name) => VARIANTS.flatMap((variant) => {
      if (variant === 'gradient') return [];
      const { ink, fills } = lookOf(theme, { variant, disabled: true, ground: softGround(name) });
      const { low, high } = readingsOn(ink, fills, groundColor(theme, name));
      return low >= 2.8 && high <= 3.2 ? [] : [`${variant} on ${name}: ${low.toFixed(2)} to ${high.toFixed(2)}`];
    }));
    expect(outside).toEqual([]);
  });

  it('is the only one that has a label calculated for it', () => {
    render(<ThemeProvider theme={createTheme()}><Button dataTestId="b">Salvar</Button></ThemeProvider>);
    expect(written(emittedCss(screen.getByTestId('b')), 'color', isOff)).toBe(createTheme().palette.action.disabled);
  });
});
