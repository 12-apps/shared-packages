/**
 * A column wide enough for its widest unbreakable value (FUT-8543).
 *
 * Native lays the columns out itself (`layoutColumns`), so nothing in a cell
 * widens its column as the web's `<table>` does. An amount or a number is
 * never ellipsized, and a run of it with no space cannot wrap, so a column
 * narrower than that run let the value paint over its neighbour. Each column
 * whose values stay whole (`cellClamps` false: a number, or a right- or
 * centre-aligned column) takes the widest such run, at the cell's type size
 * and the reader's font scale, plus the cell's padding, as its `minWidth`.
 */
import { plainText } from '../../../platform/text-children';
import { estimateText } from '../HeatMap/heat-map-measure.base';

import { isFixedWidth } from './Table.layout';
import { TABLE_COLUMN_MIN_WIDTH, TABLE_DENSITY_METRICS } from './Table.metrics';
import type { ColumnConfig, TableDensity } from './Table.types.native';

/** Whether a cell's value stays whole: a number, or any value in a right- or centre-aligned column. */
export const keepsWhole = (column: ColumnConfig, value: unknown): boolean =>
  typeof value === 'number' || column.align === 'right' || column.align === 'center';

/** The text a cell shows for its value: the column's `render` when it gives text, else the value itself. */
const shownText = (column: ColumnConfig, value: unknown, row: Record<string, unknown>): string | null => {
  if (!column.render) return value === undefined || value === null ? null : String(value as string);
  return plainText(column.render(value, row));
};

/** The width of a text's widest run without a space, in design px at `fontSize`. */
const runWidth = (text: string, fontSize: number): number =>
  Math.max(...text.split(/\s+/).map(run => estimateText(run, fontSize)));

/** The widest run without a space among a column's whole values, in design px at `fontSize`. */
const widestRun = (column: ColumnConfig, data: Record<string, unknown>[], fontSize: number): number => {
  let widest = 0;
  for (const row of data) {
    const value = row[column.key];
    const text = keepsWhole(column, value) ? shownText(column, value, row) : null;
    if (text) widest = Math.max(widest, runWidth(text, fontSize));
  }
  return widest;
};

/** The columns, each whose whole values need more than its `minWidth` raised to fit them. */
export const fitColumns = (
  columns: ColumnConfig[],
  data: Record<string, unknown>[],
  density: TableDensity,
  fontScale: number,
): ColumnConfig[] => {
  const { cellPadding, fontSize } = TABLE_DENSITY_METRICS[density];
  return columns.map(column => {
    const run = widestRun(column, data, fontSize);
    if (run === 0) return column;
    const needed = Math.ceil(run * fontScale + 2 * cellPadding[1]);
    // A shared column already has the default floor; a fixed one (number, px or percent) only its width.
    const floor = column.minWidth ?? (isFixedWidth(column.width) ? 0 : TABLE_COLUMN_MIN_WIDTH);
    return needed > floor ? { ...column, minWidth: needed } : column;
  });
};
