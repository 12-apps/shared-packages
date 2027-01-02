import { alpha, darken, getContrastRatio, isReadable, lighten } from './color';
import { type ContrastLevel, resolveContrast, type UiContrastOptions } from './contrast.core';
import { type DeclaredRole, declaredPair, hoverOf, statesInk, tintStep } from './declared-role';
import { paintedOver, stepUntilHeld, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './absolute-ink.core';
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

export interface Typed {
  main: string;
  contrastText: string;
  /** Whether the ink is the host's word. On a bare MUI theme nobody says, so one that is not what MUI derives from `main` is. */
  stated: boolean;
  light: string;
  dark: string;
  hover?: string;
}

/** A brand as it was typed, each colour the host re-stated since read as its own. */
export const typedOf = (role: FillRole): Typed => {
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

/** The inks nobody stated, in the order they are asked: the light one, the one the role came with, the theme's dark one, then full black, which reads wherever white misses 4.5. */
const inksOf = (incumbent: string, black: string): string[] => [LIGHT_TEXT_PRIMARY, incumbent, alpha(black, 0.87), black, ABSOLUTE_INK.black];

/** The first of `inks` that reads on every one of `fills`, else the one that reads best. */
const inkAmong = (inks: readonly string[], fills: readonly string[], min: number): string => {
  const reads = (ink: string): number => worstRatio(ink, fills, min);
  return inks.find((ink) => reads(ink) >= min) ?? inks.reduce((best, ink) => (reads(ink) > reads(best) ? ink : best));
};

/** The ink on `stops` that no longer move: `own`, or a plain one that reads better on the worst of them and, up to `min`, lower than `own` on none. */
export const inkOnStops = (stops: readonly string[], own: string, min: number): string => {
  const keeps = (ink: string): boolean => stops.every((stop) => worstRatio(ink, [stop], min) >= Math.min(min, worstRatio(own, [stop], min)));
  return inkAmong([own, LIGHT_TEXT_PRIMARY, DARK_TEXT_PRIMARY, ABSOLUTE_INK.black].filter(keeps), stops, min);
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

/** The solid the theme resolved `role` to at `min`, while the role still carries every colour of it. */
export const solvedPaint = (role: FillRole, min: number): SolidPaint | undefined => {
  const { main: fill, contrastText: ink, hover, declared } = role;
  const to = declared?.solvedAt === min ? declared.to : undefined;
  return hover && to && Object.entries(to).every(([key, color]) => role[key as keyof typeof to] === color) ? { fill, ink, hover } : undefined;
};

const paints = remember<SolidPaint>(500);

/** The solid of a brand `role`: its colour as typed, the ink on it held at the theme's number for `as`, and the fill it hovers on. Read off a role its theme resolved; calculated for any other. */
export const brandPaint = (theme: FillTheme, role: FillRole, as: ContrastLevel = 'brand'): SolidPaint => {
  const min = resolveContrast(theme.contrast)[as];
  const solved = solvedPaint(role, min);
  if (solved) return solved;
  const { background, common } = theme.palette;
  // `var(--brand)` has no ratio to read: it is painted as it is, under its own ink.
  if (!isReadable(declaredPair(role).main)) return { fill: role.main, ink: role.contrastText, hover: role.hover ?? role.dark ?? role.main };
  const typed = typedOf(role);
  const over = [background.default, background.paper].filter(isReadable);
  const black = common?.black && isReadable(common.black) ? common.black : ABSOLUTE_INK.black;
  return paints(JSON.stringify([typed, min, over, black]), () => {
    const ink = typed.stated ? typed.contrastText : inkAmong(inksOf(typed.contrastText, black), paintedOver([typed.main], over), min);
    return { fill: typed.main, ink, hover: hoverUnder(typed, ink, over, min) };
  });
};

/**
 * What a control paints for the palette role `color`: a brand's own solid ({@link brandPaint}), and for a signal, whose
 * fill is the package's to move, what the control says in `signal`, or the role as it is.
 */
export const controlPaint = <T = SolidPaint>(theme: FillTheme, color: string, role: FillRole, signal?: () => T, as?: ContrastLevel): SolidPaint | T => {
  if (isBrand(color)) return brandPaint(theme, role, as);
  const { main, contrastText: ink, dark = main, hover = dark } = role;
  return signal ? signal() : { fill: main, ink, hover };
};
