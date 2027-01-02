import type React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import type { DataGridProps as SharedProps } from './DataGrid.types';

export type {
  EditMode,
  FilterMode,
  GridColumn,
  GridColumnWidthFrom,
  GridDensity,
  GridFilter,
  GridFiltering,
  GridPagination,
  GridRowExpansion,
  GridSelection,
  GridSelectionMode,
  GridSort,
  GridSorting,
  PaginationMode,
  SortDirection,
  SortMode,
} from './DataGrid.types';

/**
 * The props the native grid leaves out, so a caller cannot pass one that would
 * do nothing; see NATIVE-NOTES.md. `editing` goes because nothing ever opens a
 * cell editor (on the web either); the rest are DOM layout the native build
 * does in its own way (it virtualizes rows only, and has no footer).
 */
type WebOnlyProps =
  | keyof React.HTMLAttributes<HTMLElement>
  | 'sizeMode'
  | 'footerHeight'
  | 'stickyFooter'
  | 'virtualizeColumns'
  | 'editing';

/**
 * The native DataGrid: the shared contract (`DataGrid.types.ts`) less the
 * DOM's attributes and the props above, plus a native style and test id.
 */
export interface DataGridProps<T = Record<string, unknown>> extends Omit<SharedProps<T>, WebOnlyProps> {
  /** The outer view's style. */
  style?: StyleProp<ViewStyle>;
  /** The outer view's test id; the parts hang theirs off it (`<id>-header`, `<id>-row-0`). */
  testID?: string;
}
