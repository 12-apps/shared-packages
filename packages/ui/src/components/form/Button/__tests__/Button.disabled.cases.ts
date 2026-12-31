import { background } from '../../../layout/Box/box-colors';
import { CARD_GLASS, CARD_SECTION_BACKGROUND } from '../../../layout/Card/Card.metrics';
import { alpha } from '../../../../tokens/color';
import { inkOn, paintedOver, worstRatio } from '../../../../tokens/hold-contrast';
import { raisedEdgeColor } from '../../../../tokens/raised-paper.core';
import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import type { UiContrastOptions } from '../../../../tokens/contrast.core';

/** What the web's and the native test of a Button that is off share: the themes, and how a painted label is read (FUT-9516). */

export const VARIANTS = ['solid', 'gradient', 'glass', 'outline', 'ghost', 'text'] as const;
export const COLORS = ['primary', 'secondary', 'danger', 'neutral'] as const;
export const BRANDS = [
  { primary: '#24507a', secondary: '#c9862b' },
  { primary: '#ffe45c', secondary: '#101010' },
  { primary: '#767676', secondary: '#f5f5f5' },
  { primary: '#b3135e', secondary: '#0f9d8a' },
];
export const RANGES: { name: string; contrast: UiContrastOptions | undefined; min: number; max: number; brands: typeof BRANDS }[] = [
  { name: 'by default', contrast: undefined, min: 2.8, max: 3.2, brands: BRANDS },
  { name: 'at the range a host states', contrast: { disabledLabel: { min: 3.4, aim: 3.6, max: 3.8 } }, min: 3.4, max: 3.8, brands: BRANDS },
  { name: 'whatever the theme asks of an icon and of a word', contrast: { nonText: 4.5, text: 7 }, min: 2.8, max: 3.2, brands: BRANDS.slice(0, 1) },
];

const NEUTRAL = {
  light: { page: '#fbf8f4', paper: '#ffffff', raised: '#ffffff', sunken: '#efe9e0' },
  dark: { page: '#141210', paper: '#1b1816', raised: '#23201d', sunken: '#0c0b0a' },
} as const;

export const MODES = ['light', 'dark'] as const;
type Mode = (typeof MODES)[number];
type Brand = (typeof BRANDS)[number];

export const themeFor = (mode: Mode, brand: (typeof BRANDS)[number], contrast?: UiContrastOptions): UiTheme => {
  const { page, paper, raised, sunken } = NEUTRAL[mode];
  return { ...createUiTheme({ mode, contrast, palette: { ...brand, background: { default: page, paper } } }), uiSurfaces: { raised, sunken } };
};

/** The same surfaces under a brand the solver has answered for, whose enabled words all read. */
export const solvedThemeFor = (mode: Mode, brand: (typeof BRANDS)[number]): UiTheme => {
  const { raised, sunken } = NEUTRAL[mode];
  return { ...createUiTheme({ mode, brandPalette: solveBrandPalette({ ...brand, mode }) }), uiSurfaces: { raised, sunken } };
};

/** The surfaces a button is laid on, by name. */
export const surfacesOf = (mode: Mode): Record<string, string> => {
  const own = NEUTRAL[mode];
  return mode === 'light' ? { ...own } : { ...own, card: raisedEdgeColor(own.paper, 1) };
};

/**
 * The surfaces a label on the disabled fill passes the maximum on. By night that fill is a wash of white, and one ink over
 * it reads up to 1.15 times more on the darkest surface than on a Card's lifted paper: the default range spans 1.14 and
 * the other 1.12, so no ink lands on all. The minimum is kept on every one, so the darkest reads over.
 */
const NIGHT_FILL = { byDefault: ['sunken'], stated: ['page', 'sunken'] };

export const isOverAllowed = (mode: Mode, isOnFill: boolean, on: string, min: number): boolean =>
  mode === 'dark' && isOnFill && NIGHT_FILL[min === 2.8 ? 'byDefault' : 'stated'].includes(on);

/**
 * The enabled words that read under the range themselves: `ghost` and `text` write in one step of `main`, whatever it reads
 * at, so a pale brand by day and a near-black one by night have no quieter word than their own. No label that is off is.
 */
export const FAINT_ENABLED: Record<Mode, string[]> = {
  light: ['ghost primary of #ffe45c', 'ghost secondary of #767676', 'text primary of #ffe45c', 'text secondary of #767676'],
  dark: ['ghost secondary of #ffe45c', 'text secondary of #ffe45c'],
};

/** The enabled words too faint to have a quieter one in `part`. A filled part holds its words, so there none is; `outline` in a near-black brand reads 2.97 on the lighter wash of a selected row by night. */
export const isFaintOn = (part: Part, mode: Mode, name: string): boolean =>
  WASHED_PARTS.some((washed) => washed === part) && (FAINT_ENABLED[mode].includes(name) || (part === 'selected Box' && mode === 'dark' && name === 'outline secondary of #ffe45c'));

/** Two stops one ink reads on: those of the first of {@link BRANDS} lie too far apart for a word at 4.5. */
export const NEAR_STOPS = { primary: '#24507a', secondary: '#5a2a6b' };

/** The variants that stand on what lies around them, enabled: the others paint a fill of their own. */
export const UNFILLED = ['glass', 'outline', 'ghost', 'text'] as const;
export const NOT_GRADIENT = ['solid', ...UNFILLED] as const;

/** What a button is laid in, by name; each renderer's test draws it with its own components. */
export const FILLED_PARTS = ['primary Box', 'secondary Box', 'danger Box', 'inverse Box'] as const;
export const WASHED_PARTS = ['soft-success Box', 'soft-warning Box', 'soft-danger Box', 'selected Box', 'hover Box', 'divider Box', 'glass Card', 'section Card in a primary Box', 'Banner'] as const;
export type Part = (typeof FILLED_PARTS)[number] | (typeof WASHED_PARTS)[number] | 'gradient Card';

/** Every colour `part` paints under a button, on each surface it may be laid on. `stops` is what the renderer draws a gradient in. */
export const groundsOfPart = (part: Part, mode: Mode, theme: UiTheme, stops: readonly string[]): readonly string[] => {
  const { palette } = theme;
  const surfaces = Object.values(surfacesOf(mode));
  const painted: Record<Part, () => readonly string[]> = {
    'primary Box': () => [palette.primary.main],
    'secondary Box': () => [palette.secondary.main],
    'danger Box': () => [palette.danger.main],
    'inverse Box': () => paintedOver([palette.text.primary], surfaces),
    'gradient Card': () => stops,
    'soft-success Box': () => [background(theme, 'soft-success')],
    'soft-warning Box': () => [background(theme, 'soft-warning')],
    'soft-danger Box': () => [background(theme, 'soft-danger')],
    'selected Box': () => paintedOver([palette.action.selected], surfaces),
    'hover Box': () => paintedOver([palette.action.hover], surfaces),
    'divider Box': () => paintedOver([palette.divider], surfaces),
    'glass Card': () => paintedOver([alpha(palette.background.paper, CARD_GLASS.backgroundAlpha.rest)], surfaces),
    'section Card in a primary Box': () => paintedOver(Object.values(CARD_SECTION_BACKGROUND[mode]), [palette.primary.main]),
    Banner: () => paintedOver([alpha(palette.info.main, 0.1)], surfaces),
  };
  return painted[part]();
};

/** The lowest and the highest a label reads at over `fills`, on every one of `grounds`. */
export const readingsAcross = (ink: string, fills: readonly string[], grounds: readonly string[]): { low: number; high: number } => {
  const each = grounds.map((ground) => readingsOn(ink, fills, ground));
  return { low: Math.min(...each.map(({ low }) => low)), high: Math.max(...each.map(({ high }) => high)) };
};

/** Stops on both sides of the middle: neither white nor black makes 2.8 on the two, and only an ink between them is read on both. */
export const FAR_PAIRS = [
  { primary: '#ffe45c', secondary: '#101010' },
  { primary: '#101010', secondary: '#f5f5f5' },
  { primary: '#f2b632', secondary: '#1d2b4f' },
];
/** Between such stops a label that is on may itself read no higher than the range of one that is off, which then has no room to be quieter (FUT-8193 moves the stops). */
export const faintOn = (part: Part): number => (part === 'gradient Card' ? 3.2 : 0);
export const brandsOfPart = (part: Part): Brand[] => (part === 'gradient Card' ? [...BRANDS, NEAR_STOPS, ...FAR_PAIRS.slice(1)] : BRANDS);

export interface Look {
  ink: string;
  fills: string[];
}

/** The grounds on which a label that is off reads as high as the same one on, or higher: each is asked alone, a reader sees one at a time. One on that reads at `faint` or less there is not asked. */
export const louderOff = (on: Look, off: Look, grounds: readonly string[], faint = 0): string[] =>
  grounds.flatMap((ground) => {
    const [lit, dead] = [readingsOn(on.ink, on.fills, ground).low, readingsOn(off.ink, off.fills, ground).high];
    return dead < lit || lit <= faint ? [] : [`off ${dead.toFixed(2)}, on ${lit.toFixed(2)} on ${ground}`];
  });

/** What a label reads at over `fills` laid on `surface`: the lowest, and the highest. */
export const readingsOn = (ink: string, fills: readonly string[], surface: string): { low: number; high: number } => {
  const under = fills.length > 0 ? paintedOver(fills, [surface]) : [surface];
  const each = under.map((ground) => worstRatio(inkOn(ink, ground), [ground], 0));
  return { low: Math.min(...each), high: Math.max(...each) };
};

/** What one step of lightness may cost a colour against the best of the greys, which move by a finer one. */
export const ONE_STEP = 0.05;

/** Every grey there is: what an ink reads at depends on its light alone, so they stand for every colour. */
const GREYS = Array.from({ length: 256 }, (_, step) => `rgb(${step}, ${step}, ${step})`);

/** The most any ink at all reads at on its worst one of `grounds`, over `fills`. */
export const bestWorst = (fills: readonly string[], grounds: readonly string[]): number => Math.max(...GREYS.map((ink) => readingsAcross(ink, fills, grounds).low));
