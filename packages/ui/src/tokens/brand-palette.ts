import { belowDeclaredIn } from './brand-palette.check';
import {
  BAND,
  ELEVATION,
  NEAR_BLACK,
  NEAR_WHITE,
  NEUTRALS,
  SCRIM_OPACITY,
  SHADOW,
  SHADOW_OPACITY,
  SHELF,
  TEXT_MARGIN,
} from './brand-palette.constants';
import { type Ground, groundOf, type Typed, typed } from './brand-palette.ground';
import { cap, lch, rgba, tintSurface } from './brand-palette.math';
import {
  actionRoles,
  bannerOf,
  brandRole,
  chromatic,
  favouriteRoles,
  greyLadder,
  neutralInks,
  pillBorder,
  promoLabel,
  statusRoles,
} from './brand-palette.roles';
import { uiPaletteOf } from './brand-palette.theme';
import type { BelowDeclared, BrandPalette, BrandPaletteInput, BrandPaletteMode, BrandPaletteRole } from './brand-palette.types';
import { resolveContrast, type UiContrast } from './contrast.core';
import { createUiTheme, DEFAULT_BRAND, type UiPaletteColor, type UiPaletteSeed, type UiThemeOptions } from './theme';

/**
 * EVERY COLOUR OF A THEME FROM TWO BRAND COLOURS (FUT-9367).
 *
 *     import { solveBrandPalette } from '@12-apps/ui/tokens/brand-palette';
 *     const brandPalette = solveBrandPalette({ primary: '#1B263B', secondary: '#F8D7A8', mode: 'light' });
 *     const theme = createUiTheme({ brandPalette });
 *
 * The two colours are painted as typed, always: the page moves a step where that makes both stand out, every word, mark,
 * line and status is solved on it at the contrast declared, and what no colour can bring to its number is told in
 * `belowDeclared`. Pure and deterministic, with no renderer behind it: a server and a service worker run it too.
 *
 * It is an entry of its own because it is only needed where a palette is solved: `createUiTheme` takes the result, so a
 * page that passes no brand colours does not load it.
 */

export type * from './brand-palette.types';
export {
  cap,
  contrast,
  type Direction,
  lch,
  matchDarkening,
  minContrast,
  type Oklch,
  over,
  rgba,
  rgbToOklch,
  solve,
  stackLuminance,
  tintSurface,
  tone,
} from './brand-palette.math';

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `#RGB` and `#RRGGBB` as `#RRGGBB` in upper case; no colour as `fallback`. An alpha is refused too: dropping it would paint a colour nobody typed. */
function hexFrom(value: string | null | undefined, name: string, fallback: string): string {
  const given = value === null || value === undefined || value === '' ? fallback : value;
  if (typeof given !== 'string' || !HEX.test(given)) throw new RangeError(`@12-apps/ui: ${name} must be #RGB or #RRGGBB, got "${String(given)}".`);
  const digits = given.slice(1).toUpperCase();
  return `#${digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits}`;
}

type Painted = Pick<BrandPalette, 'common' | 'focus' | 'scrim' | 'shadow' | 'shadowTint' | 'scrimTint' | 'elevation' | 'band' | 'shelf'>;

/** What is painted in the primary's near black, near white and tints. */
function paintedIn(colour: Typed, { text: word, mark }: BrandPaletteRole, muted: string, g: Ground, { text, nonText }: UiContrast): Painted {
  const { mode, page, dir } = g;
  const near = ([lightness, chroma]: readonly [number, number]): string => lch(lightness, cap(chroma, colour), colour.H);
  const black = near(NEAR_BLACK);
  const tint = ({ strength, shows }: typeof BAND | typeof SHELF): BrandPalette['band'] =>
    tintSurface(colour.hex, page, { strength, shows: shows[mode] }, { text: word, muted, mark }, dir, { text: text + TEXT_MARGIN, nonText });
  return {
    common: { black, white: near([NEAR_WHITE, NEUTRALS[mode].paper[1]]) },
    focus: mark,
    scrim: rgba(black, SCRIM_OPACITY[mode]),
    shadow: rgba(near(SHADOW), SHADOW_OPACITY[mode]),
    shadowTint: black,
    scrimTint: black,
    elevation: near(ELEVATION),
    band: tint(BAND),
    shelf: tint(SHELF),
  };
}

/**
 * Every colour of a theme from its two brand colours, for one mode and one contrast.
 *
 * @throws RangeError where a colour is not a 3 or 6 digit hex, or the mode is neither.
 */
export function solveBrandPalette(input: BrandPaletteInput): BrandPalette {
  const { mode } = input;
  const defaults: { primary: string; secondary: string } | undefined = DEFAULT_BRAND[mode];
  if (!defaults) throw new RangeError(`@12-apps/ui: mode must be "light" or "dark", got "${String(mode)}".`);
  const contrast = resolveContrast(input.contrast);
  const p = typed(hexFrom(input.primary, 'primary', defaults.primary));
  const s = typed(hexFrom(input.secondary, 'secondary', defaults.secondary));
  const g = groundOf(mode, p, s, contrast.nonText);
  const banner = bannerOf(s.hex, g);
  const neutrals = neutralInks(p, s, banner, g, contrast);
  const primary = brandRole(p, g, contrast);
  const brands = chromatic([p, s]);
  const status = statusRoles(brands, g, contrast);
  const painted = paintedIn(p, primary, neutrals.text.secondary, g, contrast);
  const palette = {
    mode,
    contrast,
    primary,
    secondary: brandRole(s, g, contrast, [banner]),
    ...status,
    background: { default: g.page, paper: g.paper },
    ...neutrals,
    action: actionRoles(s, neutrals.text, g),
    grey: greyLadder(p, painted.common, contrast),
    ...painted,
    ...favouriteRoles(brands, g, contrast),
    selectedPillBorder: pillBorder(p, g, contrast),
    promo: promoLabel(status.warning, g, contrast),
  };
  return { ...palette, uiPalette: uiPaletteOf(palette), belowDeclared: belowDeclaredIn(wordsNamed(palette), contrast) };
}

const STATUSES = ['success', 'warning', 'error', 'info'] as const;

/** `palette` with each status' own colour named as the word it also is. */
const wordsNamed = (palette: Omit<BrandPalette, 'uiPalette' | 'belowDeclared'>): object => ({
  ...palette,
  ...Object.fromEntries(STATUSES.map((status) => [status, { ...palette[status], text: palette[status].main }])),
});

/** A theme's colours as a host states them: what a palette is solved from, and any role stated over it. */
export interface ThemeDefinition extends BrandPaletteInput {
  mode: BrandPaletteMode;
  /** The roles stated beside the brand colours, as `createUiTheme` takes them. */
  palette?: Omit<NonNullable<UiThemeOptions['palette']>, 'background'>;
}

/** What of a stated role is held at a number: the shades and the ink it draws, and only the shades somebody typed. */
const statedRole = ({ main, contrastText, ink, light, dark, hover }: UiPaletteColor, seed: UiPaletteSeed): object => {
  const typedIn = typeof seed === 'string' ? {} : seed;
  return { main, contrastText, hover, text: ink, ...(typedIn.light ? { light } : {}), ...(typedIn.dark ? { dark } : {}) };
};

/**
 * A lint for a theme's definition: every pair of ink and ground it states that reads under the number declared for it.
 * Nothing is corrected. Run it in the host's tests over its themes, and where a brand's colours are saved.
 *
 * `primary` and `secondary` alone return what {@link BrandPalette.belowDeclared} states: it is one list. A role stated
 * in `palette` takes the solved one's place in it, as it does in the theme. A role is named as in {@link BrandPalette}:
 * the theme's `danger` is `error`.
 */
export function checkThemeDefinition({ palette: stated = {}, ...input }: ThemeDefinition): BelowDeclared[] {
  const solved = solveBrandPalette(input);
  const { palette } = createUiTheme({ brandPalette: solved, palette: stated });
  const roles = (['primary', 'secondary', 'success', 'warning', 'danger', 'info'] as const).flatMap((key) => {
    const seed = stated[key];
    return seed === undefined ? [] : [[key === 'danger' ? 'error' : key, statedRole(palette[key], seed)]];
  });
  return belowDeclaredIn({ ...wordsNamed(solved), ...(Object.fromEntries(roles) as object) }, solved.contrast);
}
