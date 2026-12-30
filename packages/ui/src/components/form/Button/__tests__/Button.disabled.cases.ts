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

/** What a label reads at over `fills` laid on `surface`: the lowest, and the highest. */
export const readingsOn = (ink: string, fills: readonly string[], surface: string): { low: number; high: number } => {
  const under = fills.length > 0 ? paintedOver(fills, [surface]) : [surface];
  const each = under.map((ground) => worstRatio(inkOn(ink, ground), [ground], 0));
  return { low: Math.min(...each), high: Math.max(...each) };
};
