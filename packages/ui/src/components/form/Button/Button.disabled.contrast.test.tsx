/**
 * THE LABEL OF A WEB BUTTON THAT IS OFF READS IN THE RANGE THE THEME DECLARES (FUT-9516), on every variant, mode and
 * surface, disabled or loading. Read off what the button writes in the page.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { softGround } from '../../../button-extras';
import { alpha, createTheme, ThemeProvider, type Theme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { disabledInk } from '../../../tokens/disabled-ink';
import { rgbaValues } from '../../../tokens/hold-contrast';
import { Banner } from '../../data-display/Banner';
import { Box } from '../../layout/Box';
import { Card } from '../../layout/Card';
import { emittedCss } from '../../layout/SettingCard/__tests__/emitted-css';
import { Button } from './Button';
import { bestWorst, BRANDS, brandsOfPart, COLORS, faintOn, FAR_PAIRS, FILLED_PARTS, groundsOfPart, isOverAllowed, type Look, louderOff, MODES, NEAR_STOPS, NOT_GRADIENT, ONE_STEP, type Part, RANGES, readingsAcross, readingsOn, solvedThemeFor, surfacesOf, themeFor, UNFILLED, VARIANTS, WASHED_PARTS } from './__tests__/Button.disabled.cases';
import { ForgetsItsRules, isBare, isHovered, isOff, paintedLook, written } from './__tests__/button-css';
import { groundColor } from './Button.ground.styles';
import { GLASS_BORDER_ALPHA } from './Button.metrics';
import type { ButtonProps } from './Button.types';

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

/** What the button writes inside what `within` draws around it: off, or in the state `isLit` picks, over its rest. */
function lookOf(theme: Theme, props: Partial<ButtonProps>, within = (button: React.ReactElement) => button, isLit = isOff): Look {
  render(
    <ThemeProvider theme={theme}>
      <ForgetsItsRules />
      {within(<Button {...props} dataTestId="b">Salvar</Button>)}
    </ThemeProvider>,
  );
  const lit = Boolean(props.disabled || props.loading) || isLit === isHovered;
  const look = paintedLook(screen.getByTestId('b'), lit ? isLit : isBare);
  cleanup();
  return look;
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
  it.each(MODES.flatMap((mode) => VARIANTS.map((variant) => ({ mode, variant }))))('is quieter than the same button on: $variant, $mode', ({ mode, variant }) => {
    const louder = BRANDS.flatMap((brand) => {
      const theme = createTheme(muiThemeOptionsFrom(solvedThemeFor(mode, brand)));
      return COLORS.flatMap((color) => {
        const [on, off] = [lookOf(theme, { variant, color }), lookOf(theme, { variant, color, disabled: true })];
        const isLouder = Object.values(surfacesOf(mode)).some((surface) => readingsOn(off.ink, off.fills, surface).low >= readingsOn(on.ink, on.fills, surface).low);
        return isLouder ? [`${variant} ${color} of ${brand.primary}`] : [];
      });
    });
    expect(louder).toEqual([]);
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

  it.each(MODES)('has the very ink of the soft ground it is told, not the page\'s, %s', (mode) => {
    const theme = createTheme(muiThemeOptionsFrom(themeFor(mode, BRANDS[0]!)));
    const looks = (['soft-success', 'soft-warning', 'soft-danger'] as const).flatMap((name) => UNFILLED.map((variant) => {
      const { ink, fills } = lookOf(theme, { variant, disabled: true, ground: softGround(name) });
      const filled = fills.length > 0;
      return { ink: rgbaValues(ink), told: rgbaValues(disabledInk(theme, { filled, on: [groundColor(theme, name)] })), page: rgbaValues(disabledInk(theme, { filled })) };
    }));
    expect(looks.map(({ ink }) => ink)).toEqual(looks.map(({ told }) => told));
    expect(looks.map(({ ink }) => ink)).not.toEqual(looks.map(({ page }) => page));
  });

  it('has no blur behind a glass one, on the page and on a soft ground', () => {
    for (const ground of [undefined, softGround('soft-success')]) {
      render(<ThemeProvider theme={createTheme()}><Button variant="glass" disabled ground={ground} dataTestId="b">Salvar</Button></ThemeProvider>);
      expect(written(emittedCss(screen.getByTestId('b')), 'backdrop-filter', isOff)).toBe('none');
      cleanup();
    }
  });

  it.each(MODES)('keeps the faint divider round a glass one, which only a button that is on has held, %s', (mode) => {
    const theme = createTheme(muiThemeOptionsFrom(themeFor(mode, BRANDS[0]!)));
    const faint = rgbaValues(alpha(theme.palette.divider, GLASS_BORDER_ALPHA));
    const edgeOf = (props: Partial<ButtonProps>) => {
      render(<ThemeProvider theme={theme}><ForgetsItsRules /><Button variant="glass" {...props} dataTestId="b">Salvar</Button></ThemeProvider>);
      const edge = rgbaValues(getComputedStyle(screen.getByTestId('b')).borderTopColor);
      cleanup();
      return edge;
    };
    for (const ground of [undefined, softGround('soft-success')]) {
      expect(edgeOf({ ground, disabled: true })).toEqual(faint);
      expect(edgeOf({ ground, loading: true })).toEqual(faint);
      expect(edgeOf({ ground })).not.toEqual(faint);
    }
  });

  it('is the only one that has a label calculated for it', () => {
    render(<ThemeProvider theme={createTheme()}><Button dataTestId="b">Salvar</Button></ThemeProvider>);
    expect(written(emittedCss(screen.getByTestId('b')), 'color', isOff)).toBe(createTheme().palette.action.disabled);
  });
});

describe('a web Button on a ground that is not the page', () => {
  const cases = MODES.flatMap((mode) => [...FILLED_PARTS, 'gradient Card' as const, ...WASHED_PARTS].map((part) => ({ mode, part })));

  it.each(cases)('has its label calculated on that ground while it is off: $part, $mode', ({ mode, part }) => {
    const outside = [BRANDS[0]!, NEAR_STOPS].flatMap((brand) => {
      const ui = themeFor(mode, brand);
      const theme = createTheme(muiThemeOptionsFrom(ui));
      const grounds = groundsOfPart(part, mode, ui, [ui.palette.primary.main, ui.palette.secondary.main]);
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
    const theme = createTheme(muiThemeOptionsFrom(ui));
    const grounds = groundsOfPart(part, mode, ui, [ui.palette.primary.main, ui.palette.secondary.main]);
    const faint = UNFILLED.flatMap((variant) => (['primary', 'danger'] as const).flatMap((color) => {
      const [on, off] = [lookOf(theme, { variant, color }, PARTS[part]), lookOf(theme, { variant, color, disabled: true }, PARTS[part])];
      const hovered = lookOf(theme, { variant, color }, PARTS[part], isHovered);
      const reads = [readingsAcross(on.ink, on.fills, grounds).low, readingsAcross(hovered.ink, hovered.fills, grounds).low];
      const isLouder = reads[0]! > readingsAcross(off.ink, off.fills, grounds).low;
      return reads.every((read) => read >= 4.5) && isLouder ? [] : [`${variant} ${color}: ${reads.map((read) => read.toFixed(2)).join(' and ')}`];
    }));
    expect(faint).toEqual([]);
  });

  it.each(cases)('never reads as high off as the same button on, on any one ground, wherever that one reads itself: $part, $mode', ({ mode, part }) => {
    const louder = brandsOfPart(part).flatMap((brand) => {
      const ui = solvedThemeFor(mode, brand);
      const theme = createTheme(muiThemeOptionsFrom(ui));
      const grounds = groundsOfPart(part, mode, ui, [ui.palette.primary.main, ui.palette.secondary.main]);
      return NOT_GRADIENT.flatMap((variant) => {
        const off = lookOf(theme, { variant, disabled: true }, PARTS[part]);
        return COLORS.flatMap((color) => louderOff(lookOf(theme, { variant, color }, PARTS[part]), off, grounds, faintOn(part)).map((said) => `${variant} ${color} of ${brand.primary}: ${said}`));
      });
    });
    expect(louder).toEqual([]);
  });

  it.each(MODES)('starts from the ink of the label that is on where a gradient Card has stops too far apart, %s', (mode) => {
    // Black reads better on these two together; white, the body ink by night, still reads on both and would pass it on the first.
    const theme = createTheme(muiThemeOptionsFrom(themeFor(mode, { primary: '#cc3b30', secondary: '#e07c30' })));
    const grounds = [theme.palette.primary.main, theme.palette.secondary.main];
    const louder = UNFILLED.flatMap((variant) =>
      louderOff(lookOf(theme, { variant }, PARTS['gradient Card']), lookOf(theme, { variant, disabled: true }, PARTS['gradient Card']), grounds).map((said) => `${variant}: ${said}`));
    expect(louder).toEqual([]);
  });

  it.each(MODES.flatMap((mode) => FAR_PAIRS.map((brand) => ({ mode, ...brand }))))('is read on both stops of a gradient Card that neither white nor black serves: $primary and $secondary, $mode', ({ mode, ...brand }) => {
    const wrong = [themeFor(mode, brand), solvedThemeFor(mode, brand)].flatMap((ui) => {
      const grounds = [ui.palette.primary.main, ui.palette.secondary.main];
      return NOT_GRADIENT.flatMap((variant) => {
        const { ink, fills } = lookOf(createTheme(muiThemeOptionsFrom(ui)), { variant, disabled: true }, PARTS['gradient Card']);
        const [{ low, high }, best] = [readingsAcross(ink, fills, grounds), bestWorst(fills, grounds)];
        return low >= Math.min(2.8, best) && high <= 3.2 ? [] : [`${variant} on ${grounds.join(' and ')}: ${low.toFixed(2)} to ${high.toFixed(2)}, where one ink reads ${best.toFixed(2)}`];
      });
    });
    expect(wrong).toEqual([]);
  });

  it.each(MODES.flatMap((mode) => FAR_PAIRS.map((brand) => ({ mode, ...brand }))))('reads while it is on as high as any ink does on the worse stop of such a Card, at rest and under a pointer: $primary and $secondary, $mode', ({ mode, ...brand }) => {
    const lower = [themeFor(mode, brand), solvedThemeFor(mode, brand)].flatMap((ui) => {
      const grounds = [ui.palette.primary.main, ui.palette.secondary.main];
      const theme = createTheme(muiThemeOptionsFrom(ui));
      return UNFILLED.flatMap((variant) => COLORS.flatMap((color) => [isBare, isHovered].flatMap((isLit) => {
        const { ink, fills } = lookOf(theme, { variant, color }, PARTS['gradient Card'], isLit);
        const [{ low }, best] = [readingsAcross(ink, fills, grounds), bestWorst(fills, grounds)];
        return low >= Math.min(4.5, best - ONE_STEP) ? [] : [`${isLit === isHovered ? 'hovered ' : ''}${variant} ${color} on ${grounds.join(' and ')}: ${low.toFixed(2)}, where one ink reads ${best.toFixed(2)}`];
      })));
    });
    expect(lower).toEqual([]);
  });
});
