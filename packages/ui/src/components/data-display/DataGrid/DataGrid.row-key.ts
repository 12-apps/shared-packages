/**
 * A native DataGrid row's React and `FlatList` key (FUT-7813 R2-C1), apart
 * from its selection id (`rowIdOf`), which may be any value the caller gives.
 */
import { rowIdOf } from './DataGrid.state';

/** A sequence number per object id, so the same id object keeps the same key across sorts. */
const objectIdKeys = new WeakMap<object, number>();
let nextObjectIdKey = 0;

/**
 * A row's React and `FlatList` key (R2-C1). Its id when that is a string or a
 * number; an object id (whose `String` is "[object Object]" for every row)
 * gets its own sequence number, held as long as the object lives; anything
 * else falls back to the row's index. The leading NUL keeps either from
 * meeting a caller's string id. The selection keeps `rowIdOf`.
 */
export const rowKeyOf = <T,>(row: T, index: number, getRowId?: (row: T, index: number) => string | number): string => {
  const id: unknown = rowIdOf(row, index, getRowId);
  if (typeof id === 'string' || typeof id === 'number') return String(id);
  if ((typeof id === 'object' && id !== null) || typeof id === 'function') {
    let key = objectIdKeys.get(id);
    if (key === undefined) {
      key = nextObjectIdKey++;
      objectIdKeys.set(id, key);
    }
    return `\u0000object-id-${key}`;
  }
  return `\u0000row-${index}`;
};
