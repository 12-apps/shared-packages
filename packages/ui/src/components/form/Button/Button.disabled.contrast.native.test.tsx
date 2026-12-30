/**
 * THE LABEL OF A NATIVE BUTTON THAT IS OFF READS IN THE RANGE THE THEME DECLARES (FUT-9516), on every variant, mode
 * and surface. A native gradient gives its colour up for the disabled fill.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { softGround } from '../../../button-extras/index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import type { UiTheme } from '../../../tokens/theme';
import { background } from '../../layout/Box/box-colors';
import { BRANDS, COLORS, FAINT_ENABLED, isOverAllowed, MODES, RANGES, readingsOn, solvedThemeFor, surfacesOf, themeFor, VARIANTS } from './__tests__/Button.disabled.cases';
import { Button } from './Button.native';
import type { ButtonProps } from './Button.types.native';

afterEach(cleanup);

interface Look {
  ink: string;
  fills: string[];
}

function lookOf(theme: UiTheme, props: Partial<ButtonProps>): Look {
  render(
    <UiProvider theme={theme}>
      <Button {...props} dataTestId="b">Salvar</Button>
    </UiProvider>,
  );
  const fill = getComputedStyle(screen.getByTestId('b')).backgroundColor;
  const { color: ink } = getComputedStyle(screen.getByText('Salvar'));
  cleanup();
  return { ink, fills: fill && fill !== 'transparent' ? [fill] : [] };
}

describe.each(RANGES)('the label of a native Button that is off, $name', ({ contrast, min, max, brands }) => {
  it.each(MODES.flatMap((mode) => VARIANTS.map((variant) => ({ mode, variant }))))('$variant, $mode', ({ mode, variant }) => {
    const outside = brands.flatMap((brand) => {
      const theme = themeFor(mode, brand, contrast);
      return COLORS.flatMap((color) => {
        const { ink, fills } = lookOf(theme, { variant, color, disabled: true });
        return Object.entries(surfacesOf(mode)).flatMap(([on, surface]) => {
          const { low, high } = readingsOn(ink, fills, surface);
          const isOver = high > max && !isOverAllowed(mode, fills.length > 0, on, min);
          return low >= min && !isOver ? [] : [`${variant} ${color} of ${brand.primary} on ${on}: ${low.toFixed(2)} to ${high.toFixed(2)}`];
        });
      });
    });
    expect(outside).toEqual([]);
  });
});

describe('a native Button that is off', () => {
  it.each(MODES.flatMap((mode) => VARIANTS.map((variant) => ({ mode, variant }))))('is quieter than the same button on, wherever that one reads itself: $variant, $mode', ({ mode, variant }) => {
    const louder = BRANDS.flatMap((brand) => {
      const theme = solvedThemeFor(mode, brand);
      return COLORS.flatMap((color) => {
        const [on, off] = [lookOf(theme, { variant, color }), lookOf(theme, { variant, color, disabled: true })];
        const isLouder = Object.values(surfacesOf(mode)).some((surface) => readingsOn(off.ink, off.fills, surface).low >= readingsOn(on.ink, on.fills, surface).low);
        return isLouder ? [`${variant} ${color} of ${brand.primary}`] : [];
      });
    });
    expect(louder.sort()).toEqual(FAINT_ENABLED[mode].filter((name) => name.startsWith(variant)));
  });

  it.each(MODES)('is calculated on the soft ground it is told, %s', (mode) => {
    const theme = themeFor(mode, BRANDS[0]!);
    const outside = (['soft-success', 'soft-warning', 'soft-danger'] as const).flatMap((name) => VARIANTS.flatMap((variant) => {
      const { ink, fills } = lookOf(theme, { variant, disabled: true, ground: softGround(name) });
      const { low, high } = readingsOn(ink, fills, background(theme, name));
      return low >= 2.8 && high <= 3.2 ? [] : [`${variant} on ${name}: ${low.toFixed(2)} to ${high.toFixed(2)}`];
    }));
    expect(outside).toEqual([]);
  });
});
