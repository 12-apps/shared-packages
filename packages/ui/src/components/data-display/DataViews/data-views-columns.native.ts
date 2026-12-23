/**
 * The native grid's column builders, handed to `useDataViewsStateCore`: the
 * native kebab column and the clickable-cell grid columns. The object is
 * module-stable (no theme is read: the actions column's width is design px the
 * native grid scales itself), so the derived columns never rebuild for it.
 */
import type { DataViewsColumnBuilders } from './data-views-columns.core';
import { buildGridColumns, buildRowActionsColumn } from './data-views-grid-helpers.native';

export type { HideableColumn } from './data-views-columns.core';

const NATIVE_COLUMN_BUILDERS: DataViewsColumnBuilders = {
  actionsColumn: buildRowActionsColumn,
  gridColumns: buildGridColumns,
};

/** The native column builders, the same object on every render. */
export function useNativeColumnBuilders(): DataViewsColumnBuilders {
  return NATIVE_COLUMN_BUILDERS;
}
