import type { StyleProp, ViewStyle } from 'react-native';

import type { TableBaseProps } from './Table.base';

export type {
  ColumnConfig,
  SortConfig,
  TableDensity,
  TableLabels,
  TableRowKeyExtractor,
  TableSection,
  TableSortDirection,
  TableStripeColor,
  TableVariant,
  TableVerticalAlign,
} from './Table.base';

/**
 * The native table: the shared contract (`Table.base.ts`), a press handler in
 * place of the DOM row click, and a native style.
 */
export interface TableProps extends TableBaseProps {
  /** A press on a body row: the row's data and its position. */
  onRowClick?: (rowData: Record<string, unknown>, index: number) => void;
  /** The outer view's style. */
  style?: StyleProp<ViewStyle>;
  /** The outer view's test id; the parts hang theirs off it (`<id>-header`, `<id>-row-0`). */
  testID?: string;
  /** The web's test id, taken as `testID` when that is not given, so a story shared with the web finds the table. */
  'data-testid'?: string;
  /** The table's name, as the web's `aria-label` on its `<table>`: what a screen reader calls it (FUT-8553). */
  'aria-label'?: string;
}
