/**
 * The overview table row's sizing: its cells' widths and the width under which
 * a row's line wraps so a long name keeps a readable cell (FUT-9280).
 */

/**
 * A figure's cell width in the table, in px: wide, then on a phone, where two
 * 112 cells beside a nested unit left its name about 20 px (390 wide).
 */
export const FIGURE_CELL = { wide: 112, compact: 80 } as const;
/** The toggle's place in a row, kept by a unit beside groups so names line up. */
export const TOGGLE_CELL = 40;
/** Each level of a group's rows steps in by this much (spacing units), wide and on a phone. */
export const DEPTH_STEP = { wide: 3, compact: 2 } as const;
/**
 * The narrowest a long name's own cell may be beside its figures, in design px
 * (9.5rem): narrower, a name of several words stacks one word a line (FUT-9280).
 */
const NAME_CELL_MIN = 152;
/** A row's `gap={1}` in px, at the theme's default spacing unit. */
const ROW_GAP = 8;

/**
 * The row width (design px) under which a name's cell would fall below
 * {@link NAME_CELL_MIN} beside its figures: the toggle's place, the name's
 * floor and every figure cell, with the gaps between them.
 */
export function rowLine(toggle: boolean, cells: number, cell: number): number {
  return (toggle ? TOGGLE_CELL + ROW_GAP : 0) + NAME_CELL_MIN + ROW_GAP + cells * cell + Math.max(cells - 1, 0) * ROW_GAP;
}
