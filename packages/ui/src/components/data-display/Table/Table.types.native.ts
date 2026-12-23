import type { StyleProp, ViewStyle } from 'react-native';

import type { TableBaseProps } from './Table.base';

export type {
  ColumnConfig,
  SortConfig,
  TableDensity,
  TableLabels,
  TableRowKeyExtractor,
  TableSortDirection,
} from './Table.base';

/**
 * The props part B (FUT-7904) brings to native: virtual rows, the column menu
 * and the decorative variants. Left out here so a caller cannot pass one that
 * would do nothing; see NATIVE-NOTES.md.
 */
type LaterProps =
  | 'virtualScrolling'
  | 'rowHeight'
  | 'overscan'
  | 'responsive'
  | 'columnPriorities'
  | 'showColumnToggle'
  | 'variant'
  | 'stripeColor'
  | 'glow'
  | 'pulse';

/**
 * The native table: the shared contract (`Table.base.ts`) less part B's
 * props, a press handler in place of the DOM row click, and a native style.
 */
export interface TableProps extends Omit<TableBaseProps, LaterProps> {
  /** A press on a body row: the row's data and its position. */
  onRowClick?: (rowData: Record<string, unknown>, index: number) => void;
  /** The outer view's style. */
  style?: StyleProp<ViewStyle>;
  /** The outer view's test id; the parts hang theirs off it (`<id>-header`, `<id>-row-0`). */
  testID?: string;
}
