import type { UiSolvedColor } from './brand-palette.types';
import { alpha, getContrastRatio, isReadable } from './color';
import { resolveContrast } from './contrast.core';
import type { DeclaredRole } from './declared-role';
import { inkOn, laidOver } from './hold-contrast';
import { flatGrounds, type GroundedTheme } from './page-grounds.core';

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
const isCurrent = ({ main, declared }: PaintedRole): boolean => declared?.to?.main === undefined || declared.to.main === main;

/** The role's own tokens where a solved palette made them, which its `outline` tells: it is stated even as `null`. */
const solvedOf = (role: PaintedRole): PaintedRole | undefined => (role.outline !== undefined && isCurrent(role) ? role : undefined);

const inkOf = (role: PaintedRole): string | undefined => (isCurrent(role) ? role.ink : undefined);

/** The role as a WORD on the page and the card. */
export const roleWord = (role: PaintedRole): string => inkOf(role) ?? role.main;

/** The role as a word on a selected or hovered row. */
export const roleSelectedWord = (role: PaintedRole): string => solvedOf(role)?.selectedText ?? roleWord(role);

/** The role as a word on its own tint ({@link roleWash}, {@link roleBannerWash}). */
export const roleWashWord = (role: PaintedRole): string => solvedOf(role)?.washInk ?? roleWord(role);

/** `painted` where it reads as a mark on this theme's page and card, else the role's `ink`. */
const heldMark = (theme: GroundedTheme, role: PaintedRole, painted: string): string => {
  const grounds = flatGrounds(theme);
  if (![painted, ...grounds].every(isReadable)) return painted;
  const { nonText } = resolveContrast(theme.contrast);
  return grounds.every((ground) => getContrastRatio(painted, ground) >= nonText) ? painted : roleWord(role);
};

/** The role as a MARK: an icon, a focus ring. A solved status has no other mark than its `main`, which reads as a word. */
export const roleMark = (theme: GroundedTheme, role: PaintedRole): string => {
  const solved = solvedOf(role);
  return solved ? (solved.mark ?? solved.main) : heldMark(theme, role, role.main);
};

/** The role as a mark on a selected or hovered row. */
export const roleSelectedMark = (theme: GroundedTheme, role: PaintedRole): string => solvedOf(role)?.selectedMark ?? roleMark(theme, role);

/** The role as a LINE round a control: a status solves one of its own. */
export const roleLine = (theme: GroundedTheme, role: PaintedRole): string => solvedOf(role)?.border ?? roleMark(theme, role);

/** The one tint a solved palette states for the role over the page. */
const solvedWash = (role: PaintedRole): string | undefined => solvedOf(role)?.wash ?? solvedOf(role)?.ground;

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

/**
 * Roles run into one another as a GROUND, at `angle` degrees: tints ({@link roleWash}), or the exact `main`s of a ring no
 * word is written on. A word over it is held on every stop, not on the middle.
 */
export const roleGradient = (angle: number, ...stops: readonly string[]): string => `linear-gradient(${angle}deg, ${stops.join(', ')})`;

/** The role's glow round a control: decoration. It marks no focus on its own, so a focused control draws a {@link roleMark} line too. */
export const roleHalo = (role: PaintedRole, strength: number): string => alpha(solvedOf(role)?.mark ?? role.main, strength);
