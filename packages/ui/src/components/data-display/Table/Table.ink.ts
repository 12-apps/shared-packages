import type { BoxBackground, BoxBorderColor } from '../../layout/Box/Box.base';
import type { ColorValue } from '../../../tokens/vocabulary';

/**
 * Every colour the native table draws with, in one place. Each entry is a
 * neutral key the native primitives resolve against the current theme
 * (`Box`'s `bg` and `borderColor`, `Text`'s and `Icon`'s `color`), so no hex
 * lives in the table. A change of the table's ink (FUT-8229) is one line here.
 */
export interface TableInk {
  headerBg: BoxBackground;
  rowBg: BoxBackground;
  selectedRowBg: BoxBackground;
  rule: BoxBorderColor;
  headerText: ColorValue;
  emptyText: ColorValue;
  sortIcon: ColorValue;
}

export const TABLE_INK: TableInk = {
  /** The header row's fill. */
  headerBg: 'sunken',
  /** A body row's fill, and a selected row's. */
  rowBg: 'transparent',
  selectedRowBg: 'selected',
  /** The rule under the header and between rows. */
  rule: 'divider',
  /** The header labels: the muted ink. */
  headerText: 'neutral',
  /** The empty state's message. */
  emptyText: 'neutral',
  /** The sort arrow on the sorted column. */
  sortIcon: 'primary',
};
