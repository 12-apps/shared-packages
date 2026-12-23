import { darken, lighten } from './color';
import { resolveContrast, type UiContrast, type UiContrastOptions } from './contrast.core';
import { declaredPair, tintOf } from './declared-role';
import { type GroundedTheme, holdContrast, holdsAt, inkOn, isTranslucent, pageGrounds, paintedOver, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { contrastText, DARK_TEXT_PRIMARY, LIGHT_TEXT_PRIMARY } from './ink-over';
import { type Ends, type HeldSolid, heldSolid } from './pair';
import type { UiPaletteColor, UiPaletteSeed, UiTheme } from './theme';

/**
 * ONE PALETTE ROLE FROM ITS SEED. Split out of `theme.ts` at its 400-line cap
 * and re-exported from there; both hosts of the web theme (`createUiTheme` and
 * `@12-apps/app-shell`'s `createAppTheme`) build their roles through it.
 */

/** MUI's `createPalette` default tonal offset, exactly. */
const TONAL_OFFSET = 0.2;

const mainOf = ({ main, light, dark }: Partial<UiPaletteColor>): string => {
  const stated = main ?? light ?? dark;
  if (!stated) throw new Error('@12-apps/ui: a palette seed needs at least a `main` colour.');
  return stated;
};

/**
 * MUI's `augmentColor` for a custom colour: derive whatever shade the seed
 * left out. `light` is one tonal offset up, `dark` one and a half down.
 * The ink is white wherever white reads at `large`, the theme's own.
 */
export function augmentColor(seed: UiPaletteSeed, { large }: Pick<UiContrast, 'large'> = resolveContrast()): UiPaletteColor {
  const partial = typeof seed === 'string' ? { main: seed } : seed;
  const main = mainOf(partial);
  return {
    main,
    light: partial.light ?? lighten(main, TONAL_OFFSET),
    dark: partial.dark ?? darken(main, TONAL_OFFSET * 1.5),
    contrastText: partial.contrastText ?? contrastText(main, large),
    ...(partial.hover ? { hover: partial.hover } : {}),
    ...(partial.declared ? { declared: partial.declared } : {}),
  };
}

/** What {@link solidRole} reads of a theme: MUI's on the web, `UiTheme` on native. */
export interface SolidTheme extends GroundedTheme {
  palette: GroundedTheme['palette'] & { common?: Ends };
  contrast?: UiContrastOptions;
}

export interface SolidShades {
  main: string;
  contrastText: string;
  dark?: string;
  light?: string;
  hover?: string;
  declared?: { main: string; contrastText: string };
}

/** The two ends of the scale as this theme re-tints them, where it does. */
export const themeEnds = (theme: SolidTheme): Ends | undefined => theme.palette.common;

/**
 * A ROLE AS A SOLID FILL: at rest, hovered (or pressed), and the one ink on both (FUT-8028).
 *
 * The theme's roles come out of {@link paletteRole} calculated already, and one that holds the
 * theme's numbers on the grounds of this theme is returned as it is. Any other (a bare MUI theme's,
 * or one drawn on other grounds than the page's) is calculated here from the pair as typed.
 *
 * A see-through role is painted as the colour it shows on the `paper`: the same pixels there, and
 * nothing behind it matters. An ink reads on what shows through its fill, and the theme knows only
 * its own grounds: on a gradient Card a label at 7.94 read 5.00.
 */
export function solidRole<T extends SolidShades>(theme: SolidTheme, role: T): T & HeldSolid {
  const { text, nonText } = resolveContrast(theme.contrast);
  const grounds = pageGrounds(theme);
  const { main, contrastText: ink, hover } = role;
  const holds = (fill: string): boolean => !isTranslucent(fill) && holdsAt(fill, ink, text) && worstRatio(fill, grounds, nonText) >= nonText;
  if (hover && holds(main) && holds(hover)) return role as T & HeldSolid;
  const shown = <S extends string | undefined>(shade: S): S => (shade && inkOn(shade, theme.palette.background.paper)) as S;
  const typed = declaredPair(role);
  const shades = { main: shown(typed.main), dark: shown(role.dark ?? typed.main), contrastText: typed.contrastText, hover: shown(hover) };
  return { ...role, dark: shades.dark, light: shown(role.light), ...heldSolid(shades, grounds, { text, nonText }, themeEnds(theme)) };
}

const isRole = (value: unknown): value is SolidShades =>
  typeof value === 'object' && value !== null && 'main' in value && 'contrastText' in value;

/** The palette of a theme whose `grounds` are not its page: every role calculated on them, a host's own included. */
export const rolesOnGrounds = <P extends SolidTheme['palette']>(theme: Omit<SolidTheme, 'palette'> & { palette: P }): P =>
  Object.fromEntries(Object.entries(theme.palette).map(([key, value]) => [key, isRole(value) ? solidRole(theme, value) : value])) as P;

/** The fill a hovered or pressed solid of `role` paints under its ink: {@link solidRole}'s. */
export const themeHoverFill = (theme: SolidTheme, role: SolidShades): string => solidRole(theme, role).hover;

/** The ink over a see-through fill as `painted`: the incumbent, else the other where it reads better, in full black where the softer dark one misses `min`. */
function seeThroughInk(painted: readonly string[], incumbent: string, min: number): string {
  const worst = (ink: string): number => worstRatio(ink, painted, min);
  const other = incumbent === LIGHT_TEXT_PRIMARY ? DARK_TEXT_PRIMARY : LIGHT_TEXT_PRIMARY;
  const ink = worst(incumbent) >= Math.min(min, worst(other)) ? incumbent : other;
  return ink === DARK_TEXT_PRIMARY && worst(ink) < min ? ABSOLUTE_INK.black : ink;
}

/**
 * {@link augmentColor}, with the pair a fill is read in (`main` under `contrastText`) and its
 * `hover` calculated from the theme's `contrast` on its `page` and `paper` ({@link solidRole}).
 *
 * One rule for every seed, the package's own and a host's: a pair that holds both numbers is
 * returned byte for byte, any other moves, with the typed one kept as `declared`. `light` and `dark`
 * derive from the SEED, not from the fill that moved, so a text or a border built on them stays. A
 * see-through seed keeps its `main` as typed, for it is text, a border and a tint too; under an ink
 * it is painted by {@link solidRole}.
 */
export function paletteRole(seed: UiPaletteSeed, contrast: UiContrastOptions | undefined, page: string, paper: string): UiPaletteColor {
  const resolved = resolveContrast(contrast);
  const typed = augmentColor(seed, resolved);
  const declared = declaredPair(typed);
  const held = solidRole({ palette: { background: { default: page, paper } }, contrast: resolved }, typed);
  if (isTranslucent(declared.main)) {
    const ink = seeThroughInk(paintedOver([declared.main], [page, paper]), declared.contrastText, resolved.text);
    return { ...typed, main: declared.main, contrastText: ink, hover: held.hover, declared };
  }
  const moved = held.main !== declared.main || held.contrastText !== declared.contrastText;
  return { ...typed, main: held.main, contrastText: held.contrastText, hover: held.hover, ...(moved ? { declared } : {}) };
}

type TextTheme = GroundedTheme & { palette: Pick<UiTheme['palette'], 'background'> & { action: { hover: string } }; contrast?: UiContrastOptions };

/**
 * A role that moved, as text. It moved until its label read on it, which can leave it a hair
 * from the brand's own colour: on a flat gradient Card the text sank into the ground. Held on
 * the page under the hover wash as well, it clears both. A role that did not move is as typed.
 */
export const roleAsText = (theme: TextTheme, role: Omit<UiPaletteColor, 'hover'>): string => {
  if (role.main === tintOf(role)) return role.main;
  const grounds = pageGrounds(theme);
  return holdContrast(role.main, [...grounds, ...grounds.map((ground) => inkOn(theme.palette.action.hover, ground))], resolveContrast(theme.contrast).text, ABSOLUTE_INK);
};
