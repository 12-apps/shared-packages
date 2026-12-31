import { describe, expect, it } from 'vitest';

import { createTheme } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { choiceColours } from '../choice-paint';
import { blend, decomposeColor, getContrastRatio } from '../color';
import { resolveContrast } from '../contrast.core';
import { controlRole } from '../control-role';
import { paintedBy } from '../page-around';
import { radioCard, radioPill, radioRow, radioSegment, radioWord, type RadioPartColours } from '../radio-paint';
import { createUiTheme } from '../theme';

/**
 * EVERY WORD AND MARK OF A RADIO GROUP READS AT THE NUMBER THE THEME DECLARES (FUT-8235), in its five looks, at rest, under
 * a pointer and under a finger. The grounds are laid here, never asked of the library. One that is off keeps the disabled ink (FUT-9516).
 */

const TOLERANCE = 0.03;
const over = (under: string, layer: string): string => {
  if (layer === 'transparent') return under;
  const [r, g, b, a = 1] = decomposeColor(layer).values;
  return blend(under, `rgb(${r}, ${g}, ${b})`, a);
};
const laid = (grounds: readonly string[], ...layers: readonly string[]): string[] => layers.reduce<string[]>((under, layer) => under.map((ground) => over(ground, layer)), [...grounds]);
const least = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => getContrastRatio(over(ground, ink), ground)));
const best = (grounds: readonly string[]): number => Math.max(least('#000000', grounds), least('#ffffff', grounds));

const BRANDS = { default: undefined, pale: '#FDE68A', dark: '#1E3A8A' } as const;
const COLOURS = ['primary', 'warning', 'danger', 'neutral'] as const;
const FLAGS = [false, true] as const;
const cases = (['light', 'dark'] as const).flatMap((mode) => Object.entries(BRANDS).flatMap(([brand, main]) => ([4.5, 7] as const).map((text) => [mode, brand, text, main] as const)));

describe.each(cases)('a radio group, %s, %s brand, contrast %s', (mode, _brand, text, main) => {
  const ui = createUiTheme({ mode, contrast: { text }, ...(main && { palette: { primary: { main } } }) });
  const onPage = createTheme(muiThemeOptionsFrom(ui));
  const { background, primary, success } = onPage.palette;
  const { nonText } = resolveContrast(ui.contrast);
  const places = [
    ['the page', onPage, [background.default, background.paper]],
    ['a box in its own colour', paintedBy(onPage, { own: [primary.main] }), [primary.main]],
    ['a filled box', paintedBy(onPage, { own: [success.main] }), [success.main]],
  ] as const;
  const reader = () => {
    const low: string[] = [];
    const reads = (name: string, ink: string, grounds: readonly string[], min: number = text): void => {
      if (least(ink, grounds) < Math.min(min, best(grounds)) - TOLERANCE) low.push(`${name}: ${least(ink, grounds).toFixed(2)}`);
    };
    return { low, reads };
  };

  it.each(places)('reads its rows and its own words on %s', (_where, theme, around) => {
    const { low, reads } = reader();
    for (const color of COLOURS) {
      const role = controlRole(theme, color);
      const { hover } = choiceColours(theme, role.role);
      for (const isFramed of FLAGS) {
        const row = radioRow(theme, role, isFramed);
        const [chosen, off] = isFramed ? [laid(around, row.chosen), laid(around, row.off)] : [around, around];
        const name = `${color} ${isFramed ? 'row' : 'option'}`;
        reads(`${name} word`, row.un.word, around);
        reads(`${name} note`, row.un.note, around);
        reads(`${name} chosen word`, row.on.word, chosen);
        reads(`${name} chosen note`, row.on.note, chosen);
        reads(`${name} off word`, row.offWords.word, off, 2.75);
        reads(`${name} off note`, row.offWords.note, isFramed ? laid(off, row.tag) : off);
        reads(`${name} mark`, row.marks.un.rest, around, nonText);
        reads(`${name} chosen mark`, row.marks.on.rest, chosen, nonText);
        reads(`${name} touched mark`, row.marks.on.touched, laid(chosen, hover), nonText);
        reads(`${name} edge`, row.edge, [...around, ...chosen], nonText);
      }
const beside = [...around, ...laid(around, radioCard(theme, role).halo.hover.replace(/[\d.]+\)$/, '0.1)'))];
      // Where no one ink reads on both, the label is held where it rests.
      reads(`${color} label beside a card`, radioWord(theme, 'primary', { card: role }), best(beside) < text * 1.1 ? around : beside);
    }
    expect(low).toEqual([]);
  });

  it.each(places)('reads its cards on %s', (_where, theme, around) => {
    const { low, reads } = reader();
    for (const color of COLOURS) for (const selected of FLAGS) for (const compact of FLAGS) for (const glass of FLAGS) for (const gradient of FLAGS) {
      const role = controlRole(theme, color);
      const card = radioCard(theme, { ...role, selected, compact, glass, gradient });
      const resting = card.sweep ? card.sweep.flatMap((stop) => laid(around, stop)) : laid(around, card.ground);
      const pointed = card.sweep ? card.sweep.flatMap((stop) => laid(around, card.hover, stop)) : laid(around, card.hover);
      const all = compact ? resting : [...resting, ...pointed].flatMap((ground) => [ground, over(ground, card.grown)]);
      const name = `${color}${selected ? ' chosen' : ''}${compact ? ' compact' : ''}${glass ? ' glass' : ''}${gradient ? ' gradient' : ''} card`;
      const rested = compact || !selected ? resting : resting.flatMap((ground) => [ground, over(ground, card.grown)]);
      // Where no one ink reads on both, the words are held where the card rests.
      const words = best(all) < text ? rested : all;
      reads(`${name} word`, card.word, words);
      reads(`${name} note`, card.note, words);
      reads(`${name} icon`, card.icon, words);
      reads(`${name} mark`, card.mark, all, nonText);
      reads(`${name} off`, card.offWord, resting, 2.75);
      reads(`${name} edge`, card.edge, around, nonText);
    }
    expect(low).toEqual([]);
  });

  it.each(places)('reads its pills and segments on %s', (_where, theme, around) => {
    const { low, reads } = reader();
    const part = (name: string, colours: RadioPartColours & { sweep?: readonly string[] }, behind: readonly string[]): void => {
      const { rest, hover, press, off, sweep } = colours;
      const resting = sweep ? [...sweep] : laid(behind, rest.ground);
      const pointed = sweep ? [...sweep] : laid(behind, hover.ground);
      reads(`${name} at rest`, rest.ink, resting);
      reads(`${name} hovered`, hover.ink, pointed);
      reads(`${name} pressed`, hover.ink, laid(pointed, press));
      reads(`${name} off`, off, resting, 2.6);
    };
    for (const color of COLOURS) for (const selected of FLAGS) for (const glass of FLAGS) {
      const role = controlRole(theme, color);
      const name = `${color}${selected ? ' chosen' : ''}${glass ? ' glass' : ''}`;
      for (const gradient of FLAGS) part(`${name}${gradient ? ' gradient' : ''} pill`, radioPill(theme, { ...role, selected, glass, gradient }), around);
      const segment = radioSegment(theme, { ...role, selected, glass });
      part(`${name} segment`, segment, laid(around, segment.track));
    }
    expect(low).toEqual([]);
  });
});

describe('what a card paints', () => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme()));
  const role = controlRole(theme, 'primary');

  it('stays paper under a pointer, so its words never lie on what is around it', () => {
    expect(decomposeColor(radioCard(theme, role).hover).values[3] ?? 1).toBe(1);
  });

  it('names what shows through, and nothing for one of paper', () => {
    expect(radioCard(theme, role).layers).toBeUndefined();
    expect(radioCard(theme, { ...role, glass: true }).layers).toHaveLength(1);
    expect(radioCard(theme, { ...role, selected: true }).layers).toHaveLength(2);
    expect(radioCard(theme, { ...role, selected: true, compact: true }).layers).toHaveLength(1);
  });

  it('keeps the chosen name in its colour as it was typed where that reads', () => {
    const dark = createTheme(muiThemeOptionsFrom(createUiTheme({ palette: { primary: { main: BRANDS.dark } } })));
    expect(radioCard(dark, { ...controlRole(dark, 'primary'), selected: true }).word).toBe(dark.palette.primary.main);
  });
});

describe('a word on a tint over a mid-tone box', () => {
  const teal = '#0e9f8e';
  const ui = createUiTheme({ mode: 'dark', contrast: { text: 4.5 }, palette: { primary: { main: teal } } });
  const theme = paintedBy(createTheme(muiThemeOptionsFrom(ui)), { own: [teal] });
  // What Chromium paints: `warning` at .08 over the box, one step under the blend.
  const pixel = 'rgb(32, 159, 133)';

  it('keeps its number in the halo of a pill under a pointer', () => {
    const indigo = '#6366F1';
    const day = createUiTheme({ mode: 'light', contrast: { text: 4.5 }, palette: { primary: { main: indigo } } });
    const onIndigo = paintedBy(createTheme(muiThemeOptionsFrom(day)), { own: [indigo] });
    // What Chromium paints where the group's label stands above a `danger` pill under a pointer.
    const lit = 'rgb(100, 100, 237)';
    const word = radioWord(onIndigo, 'primary', { card: { ...controlRole(onIndigo, 'danger'), pill: true } });
    expect(least(word, [lit])).toBeGreaterThanOrEqual(4.5);
  });

  it('reads on the pixel of a chosen glass card, which two washes make', () => {
    const { word } = radioCard(theme, { ...controlRole(theme, 'primary'), selected: true, glass: true });
    expect(getContrastRatio(word, 'rgb(13, 157, 140)')).toBeGreaterThanOrEqual(4.5);
  });

  it('reads on the pixel a chosen row is painted in, not only on the blend', () => {
    const { on } = radioRow(theme, controlRole(theme, 'warning'), true);
    expect(getContrastRatio(on.word, pixel)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(on.note, pixel)).toBeGreaterThanOrEqual(4.5);
  });
});
