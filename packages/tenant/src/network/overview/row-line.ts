/**
 * The overview table row's sizing: its cells' widths and the width under which
 * a row's line wraps so a long name keeps a readable cell (FUT-9280).
 */
import type { FigureColumns } from './figure-columns.types';
import { TEXT_OUTGROWS_PX } from './platform';

/**
 * A figure's cell width in the table, in px, on a phone and on a wide window
 * alike. It holds a currency figure of seven digits with its cents
 * ("R$ 9.999.999,00", about 121) on one line, and two of them with their gap
 * are the card's line at 320 (254), so the two columns stay side by side on
 * the narrowest phone. It was 80 on a phone, to leave a nested name room
 * beside two of them, and 112 on a wide window, and broke that figure after
 * its "R$" on both (FUT-9635); the name's room is kept by {@link rowLine},
 * which sends the figures under a name that has less than its floor beside
 * them.
 */
export const FIGURE_CELL = 123;
/**
 * A column's cell, the header's and a row's alike. In a browser it gives way
 * with the others when the card is narrower than the columns,
 * so header and rows stay aligned and in the card; a figure is one line and
 * narrower than its cell, so it stays whole. Where a text can outgrow a px box
 * a cell never gives way, and a row's width is its floor ({@link figureCell}).
 */
export const columnCell = (width: number): { width: number; shrink: 0 | 1; minWidth?: 0 } =>
  TEXT_OUTGROWS_PX ? { width, shrink: 0 } : { width, shrink: 1, minWidth: 0 };
/** A cell that grows with its figure up to the line, the figure at its end. */
const GROWING_CELL = { shrink: 0, maxWidth: '100%', direction: 'column', align: 'end' } as const;
/**
 * A figure's cell in a row: the column's. Where a text can outgrow it, that
 * width is its floor, so a figure stays whole at the reader's largest font
 * size, and its text is only as wide as its figure, which is what the column
 * is measured from (`figure-columns.native.ts`).
 */
export const figureCell = (width: number): typeof GROWING_CELL & { minWidth: number } | ReturnType<typeof columnCell> =>
  TEXT_OUTGROWS_PX ? { ...GROWING_CELL, minWidth: width } : columnCell(width);
/**
 * The line of the cells, never wider than the card. Where figures can grow, one
 * with no room beside the others goes under them: for the frame before the
 * columns are measured, which then stand side by side or stacked for the whole table.
 */
export const FIGURES_LINE = TEXT_OUTGROWS_PX ? ({ wrap: true, justify: 'end', maxWidth: '100%' } as const) : ({ maxWidth: '100%' } as const);
/**
 * Whether a figure is held to one line. In a browser, yes: its cell holds it,
 * and one too long shows past the cell, never broken after its "R$". Where a
 * text can outgrow a px box, no: a device cuts a one-line text that does not
 * fit with "…", so a figure wider than the card's line wraps whole instead.
 */
export const FIGURE_ONE_LINE = !TEXT_OUTGROWS_PX;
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

/** The line the columns take side by side, with the gaps between them. */
export const columnsLine = (widths: readonly number[]): number =>
  widths.reduce((sum, width) => sum + width, 0) + Math.max(widths.length - 1, 0) * ROW_GAP;

/** A level's step in px: {@link DEPTH_STEP} at the theme's default spacing unit. */
export const depthIndent = (depth: number, size: keyof typeof DEPTH_STEP): number => depth * DEPTH_STEP[size] * ROW_GAP;

/**
 * The row width (design px) under which a name's cell would fall below
 * {@link NAME_CELL_MIN} beside its figures: the step of the row's depth, the
 * toggle's place, the name's floor and the figures' box, with the gaps
 * between them. The header's line has no step and no toggle.
 */
export function rowLine(toggle: boolean, { widths, stacked }: Pick<FigureColumns, 'widths' | 'stacked'>, indent = 0): number {
  const figures = stacked ? Math.max(...widths) : columnsLine(widths);
  return indent + (toggle ? TOGGLE_CELL + ROW_GAP : 0) + NAME_CELL_MIN + ROW_GAP + figures;
}
