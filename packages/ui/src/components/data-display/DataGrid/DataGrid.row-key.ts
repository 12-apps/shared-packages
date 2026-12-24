/**
 * A native DataGrid row's React and `FlatList` key (FUT-7813 R2-C1, FUT-8608),
 * made from its selection id (`rowIdOf`), so the two always agree.
 */
import { rowReactKey } from '../../../utils/row-identity';

import { rowIdOf } from './DataGrid.state';

/**
 * A row's React and `FlatList` key: `rowReactKey` of its selection id. That id
 * is `getRowId`, else `row.id` when present (`0` and `''` included), else
 * `\u0000row-<index>`. A string id is its own key; a number id keys as
 * `\u0000number-<n>`, apart from the string of the same digits; an object id
 * (whose `String` is "[object Object]" for every row) gets `\u0000object-id-<n>`,
 * a sequence number held as long as the object lives. Two rows share a key
 * only when they share a selection id.
 */
export const rowKeyOf = <T,>(row: T, index: number, getRowId?: (row: T, index: number) => string | number): string =>
  rowReactKey(rowIdOf(row, index, getRowId));
