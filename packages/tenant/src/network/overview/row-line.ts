/**
 * The overview table row's sizing: its cells' widths and the width under which
 * a row's line wraps so a long name keeps a readable cell (FUT-9280).
 */
import { TEXT_OUTGROWS_PX } from './platform';

/**
 * A figure's cell width in the table, in px, on a phone and on a wide window
 * alike: what a currency figure of seven digits with its cents
 * ("R$ 9.999.999,00", about 121) takes on one line. It was 80 on a phone, to
 * leave a nested name room beside two of them, and 112 on a wide window, and
 * broke that figure after its "R$" on both (FUT-9635); the name's room is kept
 * by {@link rowLine}, which sends the figures under a name that has less than
 * its floor beside them.
 */
export const FIGURE_CELL = 124;
/**
 * A figure's cell in a row: the column's width. Where a text can outgrow it,
 * that width is its floor, so a figure stays whole at the reader's largest
 * font size.
 */
export const figureCell = (width: number): { minWidth: number } | { width: number } =>
  TEXT_OUTGROWS_PX ? { minWidth: width } : { width };
/** The line of a row's figures: where they can grow, one with no room beside the others goes under them, in the card. */
export const FIGURES_LINE = TEXT_OUTGROWS_PX ? ({ wrap: true, justify: 'end', maxWidth: '100%' } as const) : {};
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
