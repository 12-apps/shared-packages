/**
 * THE LABEL OF A NATIVE BUTTON THAT IS OFF READS IN THE RANGE THE THEME DECLARES (FUT-9516), on every variant, mode
 * and surface. A native gradient gives its colour up for the disabled fill.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { softGround } from '../../../button-extras/index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { disabledInk } from '../../../tokens/disabled-ink';
import { rgbaValues } from '../../../tokens/hold-contrast';
import type { UiTheme } from '../../../tokens/theme';
import { Banner } from '../../data-display/Banner/index.native';
import { Box } from '../../layout/Box/index.native';
import { background } from '../../layout/Box/box-colors';
import { Card } from '../../layout/Card/index.native';
import { BRANDS, brandsOfPart, COLORS, FAINT_ENABLED, isFaintOn, FILLED_PARTS, groundsOfPart, isOverAllowed, type Look, louderOff, MODES, NEAR_STOPS, NOT_GRADIENT, type Part, RANGES, readingsAcross, readingsOn, solvedThemeFor, surfacesOf, themeFor, UNFILLED, VARIANTS, WASHED_PARTS } from './__tests__/Button.disabled.cases';
import { Button } from './Button.native';
import type { ButtonProps } from './Button.types.native';

afterEach(cleanup);

/** Each part a button is laid in, as this renderer draws it. */
const PARTS: Record<Part, (button: React.ReactElement) => React.ReactElement> = {
  'primary Box': (button) => <Box bg="primary">{button}</Box>,
  'secondary Box': (button) => <Box bg="secondary">{button}</Box>,
  'danger Box': (button) => <Box bg="danger">{button}</Box>,
  'inverse Box': (button) => <Box bg="inverse">{button}</Box>,
  'gradient Card': (button) => <Card variant="gradient">{button}</Card>,
  'soft-success Box': (button) => <Box bg="soft-success">{button}</Box>,
  'soft-warning Box': (button) => <Box bg="soft-warning">{button}</Box>,
  'soft-danger Box': (button) => <Box bg="soft-danger">{button}</Box>,
  'selected Box': (button) => <Box bg="selected">{button}</Box>,
  'hover Box': (button) => <Box bg="hover">{button}</Box>,
  'divider Box': (button) => <Box bg="divider">{button}</Box>,
  'glass Card': (button) => <Card variant="glass">{button}</Card>,
  'section Card in a primary Box': (button) => <Box bg="primary"><Card variant="section">{button}</Card></Box>,
  Banner: (button) => <Banner variant="info" dismissLabel="Close">{button}</Banner>,
};

function lookOf(theme: UiTheme, props: Partial<ButtonProps>, within = (button: React.ReactElement) => button): Look {
  render(
    <UiProvider theme={theme}>
      {within(<Button {...props} dataTestId="b">Salvar</Button>)}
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

  it.each(MODES)('has the very ink of the soft ground it is told, not the page\'s, %s', (mode) => {
    const theme = themeFor(mode, BRANDS[0]!);
    const looks = (['soft-success', 'soft-warning', 'soft-danger'] as const).flatMap((name) => UNFILLED.map((variant) => {
      const { ink, fills } = lookOf(theme, { variant, disabled: true, ground: softGround(name) });
      const filled = fills.some((fill) => (rgbaValues(fill)[3] ?? 1) > 0);
      return { ink: rgbaValues(ink), told: rgbaValues(disabledInk(theme, { filled, on: [background(theme, name)] })), page: rgbaValues(disabledInk(theme, { filled })) };
    }));
    expect(looks.map(({ ink }) => ink)).toEqual(looks.map(({ told }) => told));
    expect(looks.map(({ ink }) => ink)).not.toEqual(looks.map(({ page }) => page));
  });
});

describe('a native Button on a ground that is not the page', () => {
  const cases = MODES.flatMap((mode) => [...FILLED_PARTS, 'gradient Card' as const, ...WASHED_PARTS].map((part) => ({ mode, part })));

  it.each(cases)('has its label calculated on that ground while it is off: $part, $mode', ({ mode, part }) => {
    const outside = [BRANDS[0]!, NEAR_STOPS].flatMap((brand) => {
      const ui = themeFor(mode, brand);
      const theme = ui;
      const grounds = groundsOfPart(part, mode, ui, [ui.palette.primary.main]);
      return NOT_GRADIENT.flatMap((variant) => {
        const { ink, fills } = lookOf(theme, { variant, disabled: true }, PARTS[part]);
        const { low, high } = readingsAcross(ink, fills, grounds);
        // One colour is all a primary Box paints, so there the label is held under the maximum too.
        const isOver = part === 'primary Box' && high > 3.2;
        return low >= 2.8 && !isOver ? [] : [`${variant} of ${brand.secondary}: ${low.toFixed(2)} to ${high.toFixed(2)}`];
      });
    });
    expect(outside).toEqual([]);
  });

  it.each(cases.filter(({ part }) => !WASHED_PARTS.some((washed) => washed === part)))('reads as text while it is on, louder than while it is off: $part, $mode', ({ mode, part }) => {
    const ui = themeFor(mode, NEAR_STOPS);
    const theme = ui;
    const grounds = groundsOfPart(part, mode, ui, [ui.palette.primary.main]);
    const faint = UNFILLED.flatMap((variant) => (['primary', 'danger'] as const).flatMap((color) => {
      const [on, off] = [lookOf(theme, { variant, color }, PARTS[part]), lookOf(theme, { variant, color, disabled: true }, PARTS[part])];
      // A press keeps the rest fill and adds a ring, so the label is read on one ground.
      const read = readingsAcross(on.ink, on.fills, grounds).low;
      return read >= 4.5 && read > readingsAcross(off.ink, off.fills, grounds).low ? [] : [`${variant} ${color}: ${read.toFixed(2)}`];
    }));
    expect(faint).toEqual([]);
  });

  it.each(cases)('never reads as high off as the same button on, on any one ground, wherever that one reads itself: $part, $mode', ({ mode, part }) => {
    const louder = brandsOfPart(part).flatMap((brand) => {
      const ui = solvedThemeFor(mode, brand);
      const theme = ui;
      const grounds = groundsOfPart(part, mode, ui, [ui.palette.primary.main]);
      return NOT_GRADIENT.flatMap((variant) => {
        const off = lookOf(theme, { variant, disabled: true }, PARTS[part]);
        return COLORS.filter((color) => !isFaintOn(part, mode, `${variant} ${color} of ${brand.primary}`)).flatMap((color) => louderOff(lookOf(theme, { variant, color }, PARTS[part]), off, grounds).map((said) => `${variant} ${color} of ${brand.primary}: ${said}`));
      });
    });
    expect(louder).toEqual([]);
  });
});
