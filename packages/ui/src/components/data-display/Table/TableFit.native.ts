/**
 * The native Table's columns fitted to their whole values (FUT-8543), through
 * the cell module's shared `fitColumns` (FUT-8673): the Table reads a cell's
 * value at `row[column.key]` and shows it through the column's `render`.
 */
import { plainText } from '../../../platform/text-children';

import { TABLE_DENSITY_METRICS } from './Table.metrics';
import type { ColumnConfig, TableDensity } from './Table.types.native';
import { fitColumns as fitWholeColumns, type CellReader } from './TableCell.native';

/** A Table cell's value, and the text it shows: the column's `render` when it gives text, else the value itself. */
const TABLE_READER: CellReader<ColumnConfig, Record<string, unknown>> = {
  value: (column, row) => row[column.key],
  text: (column, value, row) => {
    if (!column.render) return value === undefined || value === null ? null : String(value as string);
    return plainText(column.render(value, row));
  },
};

/**
 * The columns, each whose whole values need more than its `minWidth` raised
 * to fit them; `cap` is a virtual row's font-scale cap, where a whole value
 * stays on one line.
 */
export const fitColumns = (
  columns: ColumnConfig[],
  data: Record<string, unknown>[],
  density: TableDensity,
  fontScale: number,
  cap?: number,
): ColumnConfig[] => {
  const { cellPadding, fontSize } = TABLE_DENSITY_METRICS[density];
  return fitWholeColumns(columns, data, TABLE_READER, { fontSize, padding: cellPadding[1], fontScale, cap });
};
