/**
 * A native DataGrid row's React and `FlatList` key (FUT-7813 R2-C1, FUT-8608),
 * made from its selection id (the grid state's `rowIdAt`), so the two always agree.
 */
import { rowReactKey } from '../../../utils/row-identity';

/**
 * A row's React and `FlatList` key: `rowReactKey` of its selection id, as the
 * grid state's `rowIdAt` gives it. That id is `getRowId`, else `row.id` when
 * present (`0` and `''` included), else `\u0000row-<i>`, `i` the row's index
 * in the caller's `rows`. A string id is its own key; a number id keys as
 * `\u0000number-<n>`, apart from the string of the same digits; an object id
 * (whose `String` is "[object Object]" for every row) gets `\u0000object-id-<n>`,
 * a sequence number held as long as the object lives. Two rows share a key
 * only when they share a selection id.
 */
export const rowKeyOf = <T,>(rowIdAt: (row: T, index: number) => string | number, row: T, index: number): string =>
  rowReactKey(rowIdAt(row, index));
