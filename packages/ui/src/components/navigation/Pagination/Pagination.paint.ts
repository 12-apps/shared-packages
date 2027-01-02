import type { PaginationColor, PaginationVariant } from './Pagination.base';
import { DOT_ALPHA, MUI_PAGINATION_ITEM, POINTER_WASH } from './Pagination.metrics';
import { controlPaint, type SolidPaint } from '../../../tokens/brand-fill';
import { groundsUnder } from '../../../tokens/ink-for';
import { neutralTones } from '../../../tokens/neutral-tones';
import { augmentColor, solidRole } from '../../../tokens/palette-role';
import { PRESSED_STEP, pressedMark, stepBetween } from '../../../tokens/pressed-mark';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { type PaintedRole, roleHalo, roleTyped, roleWord } from '../../../tokens/role-paint';
import { edgeOnFill, layersHere, markHere, statedMark, statedWord } from '../../../tokens/words-on-fill';
import { markBeside, plainWash, washHere } from '../quiet-and-lit';

/** The pagination's colours, for both renderers: each is the theme's, and follows the `color` the caller picked. */

/** The role behind `color`: a brand's, or the theme's strong grey under the plain text ink. */
const roleOf = (theme: RendererTheme, color: PaginationColor) =>
  color === 'neutral' ? { ...augmentColor(neutralTones(theme).strong), ink: theme.palette.text.primary } : theme.palette[color];

/** The current page's fill, its ink on it, and its fill under the pointer. */
const currentFill = (theme: RendererTheme, color: PaginationColor): SolidPaint => {
  const role = roleOf(theme, color);
  const grey = (): SolidPaint => {
    const { main, contrastText, hover } = solidRole(theme, role);
    return { fill: main, ink: contrastText, hover };
  };
  return controlPaint(theme, color, role, grey);
};

/** The line round the current page: the one that shows where its fill ends, where the ground around swallows it. */
const currentEdge = (theme: RendererTheme, color: PaginationColor, { fill, ink }: SolidPaint): string => {
  const role = roleOf(theme, color);
  return solidRole(theme, role).outline ?? edgeOnFill(theme, ink, fill, false) ?? roleTyped(role, MUI_PAGINATION_ITEM.selectedBorderAlpha);
};

/** What a pointer lays on a page. A dot has nothing else to show, so on a fill or a tint, which may be the role's own, it is a shade of the mark that is seen there. */
const pointerWash = (theme: RendererTheme, variant: PaginationVariant, role: PaintedRole): string => {
  if (variant !== 'dots') return washHere(theme, role, POINTER_WASH[variant]);
  return roleTyped(layersHere(theme).length > 0 ? { main: markHere(theme, role) } : role, POINTER_WASH.dots);
};

/** A page that is not the current one: its words at rest and under the pointer, over the wash laid there. */
const idlePaint = (theme: RendererTheme, variant: PaginationVariant, color: PaginationColor) => {
  const { text } = theme.palette;
  const role = roleOf(theme, color);
  const wash = pointerWash(theme, variant, role);
  const minimal = variant === 'minimal';
  const focus = plainWash(theme, 'focus');
  return {
    ground: variant === 'dots' ? roleTyped({ main: statedWord(theme, text.secondary) }, DOT_ALPHA) : 'transparent',
    ink: statedWord(theme, minimal ? text.secondary : text.primary),
    wash,
    washInk: statedWord(theme, minimal ? roleWord(role) : text.primary, [wash]),
    focus: { ground: focus, ink: statedWord(theme, minimal ? text.secondary : text.primary, [focus]) },
  };
};

/** The current page under the keyboard's focus: a filled one keeps its fill, as under the pointer, and the minimal one is washed. */
const focusPaint = (theme: RendererTheme, variant: PaginationVariant, role: PaintedRole, { ink, hover }: SolidPaint): { ground: string; ink: string } => {
  if (variant !== 'minimal') return { ground: hover, ink };
  const ground = washHere(theme, role, POINTER_WASH.default);
  return { ground, ink: statedWord(theme, roleWord(role), [ground]) };
};

/**
 * The current dot under a pointer or a press: the hover of its role, as it reads there. Held there, that shade may land on the one
 * the dot rests in; where it shows less of a change than the role's own, it is the nearest shade a step away.
 */
const dotHover = (theme: RendererTheme, { fill, hover }: SolidPaint, dot: string): string => {
  const held = statedMark(theme, hover);
  if (stepBetween(dot, held) >= stepBetween(fill, hover)) return held;
  return pressedMark(dot, PRESSED_STEP, groundsUnder(theme, layersHere(theme)));
};

/** The current page where it has no fill to write on: the minimal one's word and line, and the dot. */
const currentMark = (theme: RendererTheme, role: PaintedRole, solid: SolidPaint) => ({
  dot: markHere(theme, role),
  hover: dotHover(theme, solid, markHere(theme, role)),
  // A pointer or a press may wash the item the line lies on, and not what lies around it.
  line: markBeside(theme, role, pointerWash(theme, 'minimal', role)),
});

/** Every colour one variant draws a page with. */
export const paginationPaint = (theme: RendererTheme, variant: PaginationVariant, color: PaginationColor) => {
  const role = roleOf(theme, color);
  const solid = currentFill(theme, color);
  const { dot, hover, line } = currentMark(theme, role, solid);
  const idle = idlePaint(theme, variant, color);
  return {
    idle,
    current: variant === 'dots' ? { fill: dot, ink: solid.ink, hover } : solid,
    edge: currentEdge(theme, color, solid),
    word: statedWord(theme, roleWord(role)),
    focus: focusPaint(theme, variant, role, solid),
    line,
    glow: (strength: number): string => roleHalo(role, strength),
  };
};

/** The words beside the pages: the select's label and the page info. */
export const asideInk = (theme: RendererTheme): string => statedWord(theme, theme.palette.text.secondary);
