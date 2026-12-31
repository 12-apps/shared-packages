import { describe, expect, it } from 'vitest';

import { coloursOf } from '../../components/form/ToggleGroup/ToggleGroup.colours';
import { createTheme } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { blend, decomposeColor, getContrastRatio } from '../color';
import { paintedBy } from '../page-around';
import { createUiTheme } from '../theme';
import { tintOf } from '../tint';
import type { GroupColours, GroupPart } from '../toggle-group-paint';

/**
 * EVERY WORD OF A TOGGLE GROUP READS AT THE NUMBER THE THEME DECLARES (FUT-8235), in each look, not chosen, chosen and
 * under a pointer; an option that is off keeps the disabled ink (FUT-9516).
 *
 * It lays each ground here, so the library's own list of grounds cannot vouch for itself. Where no ink makes the number
 * on a ground, the ink must make what the better of black and white does.
 */

const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
type Look = Omit<Parameters<typeof coloursOf>[1], 'color'>;
const LOOKS: Look[] = [
  {},
  { glass: true },
  { gradient: true },
  { selection: 'quiet' },
  { glass: true, selection: 'quiet' },
  { look: 'segmented' },
  { look: 'segmented', tone: 'field', gradient: true },
  { look: 'fit' },
  { look: 'framed' },
  { look: 'framed', gradient: true },
  { look: 'framed', selection: 'quiet' },
  { look: 'framed', selection: 'inverse' },
  { look: 'framed', frame: 'raised' },
];
const BRANDS = { default: undefined, pale: '#FDE68A', dark: '#1E3A8A' } as const;
const CONTRASTS = [undefined, 4.5, 7] as const;
const TOLERANCE = 0.03;

const over = (under: string, layer: string): string => {
  if (layer === 'transparent') return under;
  const [r, g, b, a = 1] = decomposeColor(layer).values;
  return blend(under, `rgb(${r}, ${g}, ${b})`, a);
};
const reads = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => getContrastRatio(over(ground, ink), ground)));
const best = (grounds: readonly string[]): number => Math.max(reads('#000000', grounds), reads('#ffffff', grounds));

/** The colours along a sweep, stop to stop. */
const along = (image: string): string[] => {
  const stops = image.match(/#[0-9a-f]{6}\b|rgba?\([^)]*\)/gi) ?? [];
  return stops.slice(1).flatMap((to, i) => Array.from({ length: 5 }, (_, step) => blend(stops[i] as string, to, step / 4)));
};
const groundsOf = ({ ground, image }: GroupPart, around: readonly string[]): string[] => (image ? along(image) : around.map((under) => over(under, ground)));

/** What a part stands on: the frame of `framed` and the glass pane lie between it and what is around the group. */
const seatOf = (look: Look, colours: GroupColours, around: readonly string[]): string[] => {
  if (look.look === 'framed') return [colours.rest.ground];
  return look.glass ? around.map((under) => over(under, colours.pane)) : [...around];
};

const themeOf = (mode: 'light' | 'dark', brand: string | undefined, contrast: number | undefined) =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, ...(brand && { palette: { primary: { main: brand } } }), ...(contrast && { contrast: { text: contrast } }) })));

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  Object.entries(BRANDS).flatMap(([name, brand]) => CONTRASTS.map((contrast) => [`${mode}, ${name} brand, ${contrast ?? 'default'}`, themeOf(mode, brand, contrast), contrast ?? 4.5] as const)),
);

/** Every state of a drawing that reads under what is asked of it. */
const lowIn = (name: string, colours: GroupColours, seat: readonly string[], text: number): string[] => {
  const words = (['rest', 'hover', 'chosen', 'chosenHover'] as const).flatMap((state) => {
    const grounds = groundsOf(colours[state], seat);
    const read = reads(colours[state].ink, grounds);
    return read < Math.min(text, best(grounds)) - TOLERANCE ? [`${name} ${state}: ${read.toFixed(2)}`] : [];
  });
  const off = (['off', 'chosenOff'] as const).flatMap((state) => {
    const read = reads(colours[state].ink, groundsOf(colours[state], seat));
    return read < 2.75 ? [`${name} ${state}: ${read.toFixed(2)}`] : [];
  });
  return [...words, ...off];
};

describe.each(CASES)('a ToggleGroup in %s', (_name, onPage, text) => {
  const { background, success } = onPage.palette;

  it.each([
    ['the page', onPage, [background.default, background.paper]],
    ['a filled box', paintedBy(onPage, { own: [success.main] }), [success.main]],
  ] as const)('reads in every look and state on %s', (_where, theme, around) => {
    const low = COLORS.flatMap((color) =>
      LOOKS.flatMap((look) => {
        const colours = coloursOf(theme, { ...look, color });
        return lowIn(`${color} ${JSON.stringify(look)}`, colours, seatOf(look, colours, around), text);
      }),
    );
    expect(low).toEqual([]);
  });

  it.each([
    ['the page', onPage, [background.default, background.paper]],
    ['a filled box', paintedBy(onPage, { own: [success.main] }), [success.main]],
  ] as const)('reads a tinted choice on %s', (_where, theme, around) => {
    const low = (['primary', 'success', 'warning', 'info', 'error'] as const).flatMap((color) => lowIn(color, tintOf(theme, theme.palette[color]), around, text));
    expect(low).toEqual([]);
  });
});
