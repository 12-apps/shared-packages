import { describe, expect, it } from 'vitest';

import { createTheme } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { choiceColours, choiceHalo } from '../choice-paint';
import { blend, decomposeColor, getContrastRatio } from '../color';
import { resolveContrast } from '../contrast.core';
import { controlWord } from '../control-word';
import { paintedBy } from '../page-around';
import { createUiTheme } from '../theme';

/**
 * THE MARK OF A BOX OR A DOT IS SEEN AT THE NUMBER THE THEME DECLARES (FUT-8235), at rest and under every wash a pointer or
 * a finger lays there; one that is disabled keeps the disabled ink (FUT-9516). The grounds are laid here, never asked of the library.
 */

const TOLERANCE = 0.03;
const over = (under: string, layer: string): string => {
  const [r, g, b, a = 1] = decomposeColor(layer).values;
  return blend(under, `rgb(${r}, ${g}, ${b})`, a);
};
const least = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => getContrastRatio(over(ground, ink), ground)));
const best = (grounds: readonly string[]): number => Math.max(least('#000000', grounds), least('#ffffff', grounds));

const BRANDS = { default: undefined, pale: '#FDE68A', dark: '#1E3A8A' } as const;
const cases = (['light', 'dark'] as const).flatMap((mode) => Object.entries(BRANDS).flatMap(([brand, main]) => ([4.5, 7] as const).map((text) => [mode, brand, text, main] as const)));

describe.each(cases)('a tick, %s, %s brand, contrast %s', (mode, _brand, text, main) => {
  const ui = createUiTheme({ mode, contrast: { text }, ...(main && { palette: { primary: { main } } }) });
  const onPage = createTheme(muiThemeOptionsFrom(ui));
  const { background, primary, success } = onPage.palette;
  const { nonText } = resolveContrast(ui.contrast);

  it.each([
    ['the page', onPage, [background.default, background.paper]],
    ['a box in its own colour', paintedBy(onPage, { own: [primary.main] }), [primary.main]],
    ['a filled box', paintedBy(onPage, { own: [success.main] }), [success.main]],
  ] as const)('reads on %s', (_where, theme, around) => {
    const low: string[] = [];
    const reads = (name: string, ink: string, grounds: readonly string[], min: number): void => {
      if (least(ink, grounds) < Math.min(min, best(grounds)) - TOLERANCE) low.push(`${name}: ${least(ink, grounds).toFixed(2)}`);
    };
    const { on, un, off, hover, pressed, ring, spinner } = choiceColours(theme, primary);
    const hovered = around.map((under) => over(under, hover));
    const held = [...around, ...hovered].map((under) => over(under, pressed));
    for (const [name, mark] of Object.entries({ on, un })) {
      reads(`${name} at rest`, mark.rest, around, nonText);
      reads(`${name} touched`, mark.touched, [...around, ...hovered, ...held], nonText);
    }
    reads('ring', ring, around, nonText);
    reads('spinner', spinner, around, nonText);
    reads('off', off, around, 2.75);

    const { glow, beside, off: offWord } = choiceHalo(theme);
    const half = (decomposeColor(glow.to).values[3] ?? 1) / 2;
    const lit = around.map((under) => blend(under, 'rgb(25, 118, 210)', half));
    reads('label off beside a halo', offWord, [...around, ...lit], 2.75);
    for (const word of ['primary', 'secondary', 'error'] as const) reads(`${word} beside a halo`, controlWord(theme, word, beside), [...around, ...lit], text);
    expect(low).toEqual([]);
  });
});

it('paints a mark in the brand as it was typed where that is seen', () => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ palette: { primary: { main: '#1E3A8A' } } })));
  expect(choiceColours(theme, theme.palette.primary).on).toEqual({ rest: theme.palette.primary.main, touched: theme.palette.primary.main });
});
