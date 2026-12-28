import { rowIdWithFallback } from '../../../utils/row-identity';

import type { SortConfig, TableRowKeyExtractor, TableSortDirection } from './Table.base';

/**
 * The table's rules, shared by the web and the native build. Imports no MUI
 * and no react-native, so both renderers sort, key and select rows the same.
 */

type RowKey = string | number;

/**
 * A row's selection identity: the caller's extractor, else its `id` when it is
 * present (`0` and `''` included), else the NUL-prefixed `\u0000row-<index>`,
 * which no caller id equals (FUT-8608). Its React key is `rowReactKey` of it.
 */
export const rowKeyOf = (
  rowData: Record<string, unknown>,
  index: number,
  rowKeyExtractor?: TableRowKeyExtractor,
): RowKey => (rowKeyExtractor ? rowKeyExtractor(rowData, index) : rowIdWithFallback<RowKey>(rowData, index));

/** Every row's key, in order: what "select all" selects. */
export const allRowKeys = (
  data: readonly Record<string, unknown>[],
  rowKeyExtractor?: TableRowKeyExtractor,
): RowKey[] => data.map((rowData, index) => rowKeyOf(rowData, index, rowKeyExtractor));

/** The selection after one row's checkbox is set to `selected`. */
export const toggleSelection = (
  selectedRows: readonly RowKey[],
  rowKey: RowKey,
  selected: boolean,
): RowKey[] => (selected ? [...selectedRows, rowKey] : selectedRows.filter(key => key !== rowKey));

/** A header press: the sorted column flips asc to desc; anything else starts at asc. */
export const nextSortDirection = (sortConfig: SortConfig | undefined, key: string): TableSortDirection =>
  sortConfig?.key === key && sortConfig.direction === 'asc' ? 'desc' : 'asc';

/** The select-all checkbox: ticked when every row is, mixed when some are. */
export const selectAllState = (selectedCount: number, rowCount: number) => ({
  checked: selectedCount === rowCount && rowCount > 0,
  indeterminate: selectedCount > 0 && selectedCount < rowCount,
});
