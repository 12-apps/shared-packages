import type { UiSolvedColor } from './brand-palette.types';
import { alpha, isReadable, shareOf } from './color';
import { resolveContrast } from './contrast.core';
import type { DeclaredRole } from './declared-role';
import { inkOn, laidOver, worstRatio } from './hold-contrast';
import { inkFor, type InkLayer, type InkTheme } from './ink-for';
import { flatGrounds, type GroundedTheme } from './page-grounds.core';
import { remember } from './remember';

/**
 * WHAT A ROLE IS PAINTED AS (FUT-8240): a word, a mark, a line or a tint, on the web and on native.
 *
 * A theme made from a solved palette states each one, and it is returned as it is. The FALLBACKS here are for a theme
 * that does not: they return what the package painted before the tokens existed, so no host changes colour the day a
 * component reads this file. They go away once every theme is solved. A component calls these and has none of its own.
 */

/** A role as either renderer's theme carries it. */
export interface PaintedRole extends UiSolvedColor {
  main: string;
  ink?: string;
  declared?: DeclaredRole;
}

/** Whether the role still paints the `main` its other colours were made for: a host may have written another over it. */
const isCurrent = ({ main, declared }: PaintedRole): boolean => (declared?.to?.main ?? main) === main;

/** The role's own tokens where a solved palette made them, which its `outline` tells: it is stated even as `null`. */
const solvedOf = (role: PaintedRole): PaintedRole | undefined => (role.outline !== undefined && isCurrent(role) ? role : undefined);

/** The role as a WORD on the page and the card. */
export const roleWord = (role: PaintedRole): string => (isCurrent(role) ? role.ink : undefined) ?? role.main;

/** The role as a word on a selected or hovered row. */
export const roleSelectedWord = (role: PaintedRole): string => solvedOf(role)?.selectedText ?? roleWord(role);

/** The role as a word on its own tint ({@link roleWash}, {@link roleBannerWash}). */
export const roleWashWord = (role: PaintedRole): string => solvedOf(role)?.washInk ?? roleWord(role);

/**
 * The role as a word on a `ground` that is neither the page nor the flat card, such as a dark dialog's lifted paper: only
 * there, since the solved ink is held on those two already. It is that ink where it reads at the theme's number, else its
 * nearest shade that does. More than one layer is given the lowest first.
 */
export const roleWordOver = (theme: InkTheme, role: PaintedRole, ...ground: readonly InkLayer[]): string => inkFor(theme, { ink: roleWord(role), on: ground });

/** The role as a word on its own {@link roleWash}: the solved ink as it is, else {@link roleWord} held on `strength` of `main`. */
export const roleWordOnWash = (theme: InkTheme, role: PaintedRole, strength: number): string =>
  solvedOf(role) ? roleWashWord(role) : roleWordOver(theme, role, roleWash(role, strength));

/** A layer a word may or may not have under it, such as a wash under the pointer: {@link roleWordOver} then holds the word on both. One no ratio can be read from stays as it is. */
export const maybeOver = (layer: string): InkLayer => (isReadable(layer) ? [alpha(layer, 0), layer] : layer);

/** `painted` where it reads as a mark on this theme's page and card (a colour no ratio can be read from counts as one), else the role's `ink`. */
const heldMark = (theme: GroundedTheme, role: PaintedRole, painted: string): string => {
  const { nonText } = resolveContrast(theme.contrast);
  return worstRatio(painted, flatGrounds(theme), nonText) >= nonText ? painted : roleWord(role);
};

const marks = remember<string>(100);

/** The role as a MARK: an icon, a focus ring. A solved status has no other mark than its `main`, which reads as a word. */
export const roleMark = (theme: GroundedTheme, role: PaintedRole): string => {
  const solved = solvedOf(role);
  return solved ? (solved.mark ?? solved.main) : marks(`${role.main}|${roleWord(role)}`, () => heldMark(theme, role, role.main), theme);
};

/** The role as a mark on a selected or hovered row. */
export const roleSelectedMark = (theme: GroundedTheme, role: PaintedRole): string => solvedOf(role)?.selectedMark ?? roleMark(theme, role);

/** The role as a LINE round a control: a status solves one of its own. */
export const roleLine = (theme: GroundedTheme, role: PaintedRole): string => solvedOf(role)?.border ?? roleMark(theme, role);

/** The {@link roleLine} under the pointer: the role's darker shade, moved until it reads as a mark. */
export const roleHoverLine = (theme: InkTheme, { main, dark = main }: PaintedRole & { dark?: string }): string => inkFor(theme, { ink: dark, as: 'nonText' });

/** The one tint a solved palette states for the role over the page. */
const solvedWash = (role: PaintedRole): string | undefined => {
  const solved = solvedOf(role);
  return solved?.wash ?? solved?.ground;
};

/**
 * The role's faint TINT over the page. `strength` is the share of `main` an unsolved theme paints there. A solved theme
 * states ONE tint, whatever the strength: a control whose tint grows under a press asks {@link rolePressedWash} for it.
 */
export const roleWash = (role: PaintedRole, strength: number): string => solvedWash(role) ?? alpha(role.main, strength);

/** The strengths a tint is painted at, at rest and under a press. */
export interface WashStep {
  rest: number;
  pressed: number;
}

/**
 * An opaque `ground` under a press: `ink`, the word written on it, laid over it as far as a tint goes from `rest` to
 * `pressed`. It moves toward the word and not toward `main`, which may be the page's own colour, so the step shows for
 * any brand, light and dark. The word is held on the result by whoever writes it.
 */
export const pressedGround = (ground: string, ink: string, { rest, pressed }: WashStep): string =>
  laidOver(ground, inkOn(ink, ground), (pressed - rest) / (1 - rest));

/** {@link roleWash} under a press: a step past a solved tint, and the stronger share of an unsolved `main`. */
export const rolePressedWash = (role: PaintedRole, step: WashStep): string => {
  const wash = solvedWash(role);
  return wash === undefined ? alpha(role.main, step.pressed) : pressedGround(wash, roleWashWord(role), step);
};

/** The same tint over the card. `unsolved` is what a theme that solved none paints there, where that is not the faint tint. */
export const roleBannerWash = (role: PaintedRole, strength: number, unsolved = alpha(role.main, strength)): string => {
  const solved = solvedOf(role);
  return solved?.bannerWash ?? solved?.ground ?? unsolved;
};

/** The decorative line round a tint over the card. */
export const roleBannerLine = (role: PaintedRole, strength: number): string => {
  const solved = solvedOf(role);
  return solved?.bannerBorder ?? solved?.border ?? alpha(role.main, strength);
};

/** The line that alone tells a small part from what lies around it (a pill, an outlined label): the role's {@link roleLine} where one is solved. */
export const roleEdge = (theme: GroundedTheme, role: PaintedRole, strength: number): string =>
  solvedOf(role) ? roleLine(theme, role) : alpha(role.main, strength);

/**
 * Roles run into one another as a GROUND, at `angle` degrees: tints ({@link roleWash}), or the exact `main`s of a ring no
 * word is written on. A word over it is held on every stop, not on the middle.
 */
export const roleGradient = (angle: number, ...stops: readonly string[]): string => `linear-gradient(${angle}deg, ${stops.join(', ')})`;

/** A dial as a GROUND: `fill` from the top clockwise as far as `percent`, and `rest` for what is left. No word is written on it. */
export const roleDial = (percent: number, fill: string, rest: string): string => {
  const end = `${percent * 3.6}deg`;
  return `conic-gradient(${fill} 0deg ${end}, ${rest} ${end} 360deg)`;
};

/** The role's exact `main` at a `share` of itself, as it was drawn before the tokens existed: a bar painted in it, or what a calculated colour may not read under. */
export const roleTyped = (role: PaintedRole, share: number): string => shareOf(role.main, share);

/** {@link roleTyped} for a shadow, which no word is held on: a colour no arithmetic reads (`var(--brand)`, `color(…)`) is mixed by the browser. */
export const roleTypedShadow = (role: PaintedRole, share: number): string =>
  isReadable(role.main) ? roleTyped(role, share) : `color-mix(in srgb, ${role.main} ${share * 100}%, transparent)`;

/** The role's glow round a control: decoration. It marks no focus on its own, so a focused control draws a {@link roleMark} line too. */
export const roleHalo = (role: PaintedRole, strength: number): string => alpha(solvedOf(role)?.mark ?? role.main, strength);
