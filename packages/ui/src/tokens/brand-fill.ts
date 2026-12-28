import { alpha, darken, getContrastRatio, isReadable, lighten } from './color';
import { resolveContrast, type UiContrast, type UiContrastOptions } from './contrast.core';
import { type DeclaredRole, declaredPair, hoverOf, statesInk, tintStep } from './declared-role';
import { paintedOver, stepUntilHeld, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { contrastText, DARK_TEXT_PRIMARY, LIGHT_TEXT_PRIMARY } from './ink-over';
import { remember } from './remember';

/**
 * A BRAND COLOUR IS PAINTED AS TYPED, AND THE INK ON IT ANSWERS FOR THE CONTRAST (FUT-8028).
 *
 * The `main` of `primary` and `secondary` never moves. Where the light ink does not read on it at
 * the number the theme declares the dark one is drawn, and an ink the host stated stays the host's.
 * Only the hovered or pressed fill moves, under that same ink. The signals (`danger`, `success`…)
 * are the package's to move and are not calculated here.
 */

/** The part of a palette role a solid is painted from, on either renderer. */
export interface FillRole {
  main: string;
  contrastText: string;
  light?: string;
  dark?: string;
  hover?: string;
  declared?: DeclaredRole;
}

/** What {@link brandPaint} reads of a theme: MUI's on the web, `UiTheme` on native. */
export interface FillTheme {
  palette: { background: { default: string; paper: string }; common?: { black?: string } };
  contrast?: UiContrastOptions;
}

/** A solid at rest, the ink on it in every state, and its hovered or pressed fill. */
export interface SolidPaint {
  readonly fill: string;
  readonly ink: string;
  readonly hover: string;
}

/** The two roles a host types as its brand. */
export const isBrand = (color: string | undefined): color is 'primary' | 'secondary' => color === 'primary' || color === 'secondary';

/** The least ratio between a rest and its hover that is seen as a change. */
const HOVER_SHOWS = 1.15;
/** MUI's `createPalette` tonal offset: `light` is one up, `dark` one and a half down. */
const TONAL_OFFSET = 0.2;

interface Typed {
  main: string;
  contrastText: string;
  /** Whether the ink is the host's word. On a bare MUI theme nobody says, so one that is not what MUI derives from `main` is. */
  stated: boolean;
  light: string;
  dark: string;
  hover?: string;
}

const typedOf = (role: FillRole): Typed => {
  const { main, contrastText: ink } = declaredPair(role);
  const { declared } = role;
  // A host that corrects its own `main` keeps no typed steps: they are the typed colour's, not the corrected one's.
  const own = main === role.main || declared?.dark !== undefined;
  return {
    main,
    contrastText: ink,
    stated: declared ? statesInk(role) : ink !== contrastText(main),
    light: own && role.light ? tintStep({ light: role.light, declared }, 'light') : lighten(main, TONAL_OFFSET),
    dark: own && role.dark ? tintStep({ dark: role.dark, declared }, 'dark') : darken(main, TONAL_OFFSET * 1.5),
    hover: hoverOf(role),
  };
};

/** The inks nobody stated, in the order they are asked: the light one, the theme's dark one, then full black, which reads wherever white misses 4.5. */
const inksOf = (derived: string, black: string): string[] => {
  const dark = alpha(black, 0.87);
  return [...new Set([LIGHT_TEXT_PRIMARY, ...(derived === DARK_TEXT_PRIMARY ? [DARK_TEXT_PRIMARY, dark] : [dark, DARK_TEXT_PRIMARY]), black, ABSOLUTE_INK.black])];
};

/** The first of `inks` that reads on every one of `fills`, else the one that reads best. */
const inkAmong = (inks: readonly string[], fills: readonly string[], min: number): string => {
  const reads = (ink: string): number => worstRatio(ink, fills, min);
  return inks.find((ink) => reads(ink) >= min) ?? inks.reduce((best, ink) => (reads(ink) > reads(best) ? ink : best));
};

/** The hovered fill under `ink`: the stated one or `dark` where it reads there, else `dark` walked until it does. */
const hoverUnder = ({ main, contrastText: incumbent, light, dark, hover }: Typed, ink: string, over: readonly string[], min: number): string => {
  const reads = (fill: string): number => (isReadable(fill) ? worstRatio(ink, paintedOver([fill], over), min) : min);
  const typed = [hover, dark].find((fill) => fill !== undefined && reads(fill) >= min);
  if (typed) return typed;
  const walked = stepUntilHeld(dark, reads, min, { white: LIGHT_TEXT_PRIMARY, black: DARK_TEXT_PRIMARY });
  // Under an ink that took the typed one's place `dark` may walk all the way back to the rest: the lighter step is the hover then.
  return ink !== incumbent && getContrastRatio(main, walked) < HOVER_SHOWS && reads(light) >= min ? light : walked;
};

const paints = remember<SolidPaint>(500);

/** The solid of a brand `role`: its colour as typed, the ink on it held at the theme's number for `as`, and the fill it hovers on. */
export const brandPaint = ({ palette: { background, common }, contrast }: FillTheme, role: FillRole, as: keyof UiContrast = 'brand'): SolidPaint => {
  // `var(--brand)` has no ratio to read: it is painted as it is, under its own ink.
  if (!isReadable(declaredPair(role).main)) return { fill: role.main, ink: role.contrastText, hover: role.hover ?? role.dark ?? role.main };
  const typed = typedOf(role);
  const min = resolveContrast(contrast)[as];
  const over = [background.default, background.paper].filter(isReadable);
  const black = common?.black && isReadable(common.black) ? common.black : ABSOLUTE_INK.black;
  return paints(JSON.stringify([typed, min, over, black]), () => {
    const ink = typed.stated ? typed.contrastText : inkAmong(inksOf(typed.contrastText, black), paintedOver([typed.main], over), min);
    return Object.freeze({ fill: typed.main, ink, hover: hoverUnder(typed, ink, over, min) });
  });
};

/**
 * `role` as a brand's, resolved for its theme: `main` as typed, `contrastText` the ink that reads on it, and the `hover`
 * under that ink. The typed role stays beside it, marked `exact`: whoever holds a role on a ground leaves this one's `main` alone.
 */
export const brandRole = <R extends FillRole>(theme: FillTheme, role: R): R & { light: string; dark: string; hover: string; declared: DeclaredRole } => {
  const typed = typedOf(role);
  const { fill, ink, hover } = brandPaint(theme, role);
  const { light, dark } = typed;
  const to = { main: fill, contrastText: ink, light, dark, hover };
  return { ...role, ...to, declared: { main: fill, contrastText: typed.contrastText, light, dark, inkStated: typed.stated, exact: true, to } };
};
