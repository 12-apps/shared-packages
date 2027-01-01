/**
 * The overview table's figure columns: how wide each one is, and whether they
 * stand side by side. In a browser both are fixed, as every cell gives way
 * with its header's; Metro resolves `figure-columns.native.ts` beside it,
 * where the figures on the screen decide them.
 */
import { FIGURE_CELL } from './row-line';

export interface FigureColumns {
  /** Each column's width in px, the header's cell and every row's alike. */
  readonly widths: readonly number[];
  /** Whether the header's labels and every row's figures stand one under another instead of side by side. */
  readonly stacked: boolean;
  /** What measures the table's line, given to a box as wide as it. */
  readonly line: object;
  /** What measures a row's figure, given to its text. */
  readonly figure: (row: string, column: string) => object;
}

const NOTHING = {};

/** The columns of the rows on the screen, by the rows' ids and the columns' keys. */
export function useFigureColumns(_rows: readonly string[], columns: readonly string[]): FigureColumns {
  return { widths: columns.map(() => FIGURE_CELL), stacked: false, line: NOTHING, figure: () => NOTHING };
}
