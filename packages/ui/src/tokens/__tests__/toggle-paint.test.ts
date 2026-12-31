import { describe, expect, it } from 'vitest';

import { toggleStyles } from '../../components/form/Toggle/Toggle.styles';
import { createTheme, type Theme } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { blend, decomposeColor, getContrastRatio } from '../color';
import { paintedBy } from '../page-around';
import { createUiTheme } from '../theme';

/**
 * EVERY WORD OF A TOGGLE READS AT THE NUMBER THE THEME DECLARES (FUT-8235), at rest, under a pointer, chosen and both.
 *
 * It reads the rules the Toggle writes and lays each layer here, so the library's own list of grounds cannot vouch for
 * itself. Where no ink makes the number on a ground, the ink must make what the better of black and white does.
 */

const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const VARIANTS = ['default', 'outline', 'soft'] as const;
const EFFECTS = [{}, { glass: true }, { gradient: true }, { glow: true }, { glass: true, gradient: true }, { glass: true, glow: true }] as const;
const BRANDS = { default: undefined, pale: '#FDE68A', dark: '#1E3A8A' } as const;
const CONTRASTS = [undefined, 4.5, 7] as const;
const TOLERANCE = 0.03;

type Rule = Record<string, unknown>;

const over = (under: string, layer: string): string => {
  if (layer === 'transparent') return under;
  const [r, g, b, a = 1] = decomposeColor(layer).values;
  return blend(under, `rgb(${r}, ${g}, ${b})`, a);
};
const reads = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => getContrastRatio(over(ground, ink), ground)));
const best = (grounds: readonly string[]): number => Math.max(reads('#000000', grounds), reads('#ffffff', grounds));
const both = (grounds: readonly string[], layer: string): string[] => [...grounds, ...grounds.map((ground) => over(ground, layer))];

const stopsOf = (image: unknown): string[] => (typeof image === 'string' ? (image.match(/#[0-9a-f]{6}\b|rgba?\([^)]*\)/gi) ?? []) : []);
/** The colours along a sweep, stop to stop. */
const along = (stops: readonly string[]): string[] => stops.slice(1).flatMap((to, i) => Array.from({ length: 5 }, (_, step) => blend(stops[i] as string, to, step / 4)));

/** What lies under the words where `rule` paints, with the layers a pointer brings. */
const groundsOf = (rule: Rule, around: readonly string[], layers: readonly string[]): string[] => {
  const stops = stopsOf(rule.backgroundImage);
  const bare = stops.length > 0 ? along(stops) : around.map((ground) => over(ground, String(rule.backgroundColor)));
  return layers.reduce(both, bare);
};

interface Drawn {
  state: string;
  ink: string;
  grounds: string[];
}

const drawn = (theme: Theme, look: Parameters<typeof toggleStyles>[1], around: readonly string[]): Drawn[] => {
  const css = toggleStyles(theme, look) as Rule;
  const chosen = css['&.Mui-selected'] as Rule;
  const circle = String((css['&::before'] as Rule).backgroundColor);
  const sheen = stopsOf((chosen['&::after'] as Rule | undefined)?.backgroundImage);
  const hover = css['&:hover'] as Rule;
  const chosenHover = { ...chosen, ...(chosen['&:hover'] as Rule) };
  return [
    { state: 'rest', ink: String(css.color), grounds: groundsOf(css, around, []) },
    { state: 'hover', ink: String(hover.color), grounds: groundsOf(hover, around, [circle]) },
    { state: 'chosen', ink: String(chosen.color), grounds: groundsOf(chosen, around, sheen) },
    // Over a solid the circle is the fill's own colour, or so near it that it is the fill's two shades it runs between.
    { state: 'chosen hover', ink: String(chosenHover.color), grounds: groundsOf(chosenHover, around, sheen.length > 0 ? sheen : [circle]) },
  ];
};

const themeOf = (mode: 'light' | 'dark', brand: string | undefined, contrast: number | undefined) =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, ...(brand && { palette: { primary: { main: brand } } }), ...(contrast && { contrast: { text: contrast } }) })));

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  Object.entries(BRANDS).flatMap(([name, brand]) => CONTRASTS.map((contrast) => [`${mode}, ${name} brand, ${contrast ?? 'default'}`, themeOf(mode, brand, contrast), contrast ?? 4.5] as const)),
);

describe.each(CASES)('a Toggle in %s', (_name, onPage, text) => {
  const { background } = onPage.palette;
  const page = [background.default, background.paper];

  it.each([
    ['the page', onPage, page],
    ['a filled box', paintedBy(onPage, { own: [onPage.palette.success.main] }), [onPage.palette.success.main]],
  ] as const)('reads in every state on %s', (_where, theme, around) => {
    const low = COLORS.flatMap((color) =>
      VARIANTS.flatMap((variant) =>
        EFFECTS.flatMap((effects) =>
          drawn(theme, { size: 'md', color, variant, ...effects }, around)
            .filter(({ ink, grounds }) => reads(ink, grounds) < Math.min(text, best(grounds)) - TOLERANCE)
            .map(({ state, ink, grounds }) => `${color} ${variant} ${Object.keys(effects).join('+')} ${state}: ${ink} ${reads(ink, grounds).toFixed(2)}`),
        ),
      ),
    );
    expect(low).toEqual([]);
  });
});
