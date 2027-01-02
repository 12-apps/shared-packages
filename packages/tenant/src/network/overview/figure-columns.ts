/**
 * The overview table's figure columns: how wide each one is, and whether they
 * stand side by side. In a browser both are fixed, as every cell gives way
 * with its header's; Metro resolves `figure-columns.native.ts` beside it,
 * where the figures on the screen decide them.
 */
import type { FigureColumns } from './figure-columns.types';
import { FIGURE_CELL } from './row-line';

const NOTHING = {};

/** The columns of the rows on the screen, by the rows' ids and the columns' keys. */
export function useFigureColumns(_rows: readonly string[], columns: readonly string[]): FigureColumns {
  return { widths: columns.map(() => FIGURE_CELL), stacked: false, line: NOTHING, figure: () => NOTHING };
}
