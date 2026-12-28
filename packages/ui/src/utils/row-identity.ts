/**
 * A row's identity and its React key, shared by the web and native DataGrid
 * and Table (FUT-8608). Imports no MUI and no react-native.
 *
 * Two values per row, one derived from the other:
 *
 * - The row id (`rowIdWithFallback`) is what selection and expansion hold. It
 *   is the caller's own value when there is one: `getRowId` or
 *   `rowKeyExtractor`, else `row.id` when it is neither `undefined` nor `null`
 *   (so `0` and `''` stay ids). A row with no id gets `\u0000row-<i>`, where
 *   `i` is its index in the CALLER's rows, before any sort, filter or page of
 *   the component's own: so its tick and its open detail stay on it through
 *   the DataGrid's own sort, and through a parent that passes new but equal
 *   row objects. The leading NUL keeps it from equalling any caller id, number
 *   or string.
 * - The React key (`rowReactKey`) is a string made from the row id. A string id
 *   is its own key, and every other type gets a NUL-prefixed tag. The number
 *   `1` keys as `\u0000number-1` and the string `"1"` keys as `"1"`. The rule
 *   gives one key per distinct row id, as the selection's `Set` and `includes`
 *   tell ids apart, so two rows share a key only when they share a selection
 *   id. The key and the selection agree.
 */

/** The NUL prefix every made-up id or key starts with; a caller id never does. */
const NAMESPACE = '\u0000';

/** A sequence number per object id, so the same id object keeps the same key across sorts. */
const objectIdKeys = new WeakMap<object, number>();
let nextObjectIdKey = 0;

/**
 * The id given to a row that has none: `\u0000row-<index>`, where `index` is
 * the row's position in the caller's rows (never in a sorted, filtered or
 * paged view of them).
 */
export function missingRowId(index: number): string {
  return `${NAMESPACE}row-${index}`;
}

/**
 * A row's own `id` when it is present (`0` and `''` included), else its
 * `missingRowId` of `index`, the row's position in the caller's rows.
 * Whatever type the caller's `id` is (an object id included), it is kept.
 */
export function rowIdWithFallback<Id = string | number>(row: unknown, index: number): Id {
  const id = (row as { id?: unknown } | null | undefined)?.id;
  return (id ?? missingRowId(index)) as Id;
}

/**
 * A row id's React key. A string is its own key; a number is
 * `\u0000number-<n>`, so it never meets the string of the same digits; an
 * object or function id gets `\u0000object-id-<n>`, a sequence number held as
 * long as the object lives (its `String` would be "[object Object]" for every
 * row); anything else is `\u0000<type>-<String(id)>`.
 */
export function rowReactKey(id: unknown): string {
  if (typeof id === 'string') return id;
  if (typeof id === 'number') return `${NAMESPACE}number-${String(id)}`;
  if ((typeof id === 'object' && id !== null) || typeof id === 'function') {
    let key = objectIdKeys.get(id);
    if (key === undefined) {
      key = nextObjectIdKey++;
      objectIdKeys.set(id, key);
    }
    return `${NAMESPACE}object-id-${key}`;
  }
  return `${NAMESPACE}${typeof id}-${String(id)}`;
}
