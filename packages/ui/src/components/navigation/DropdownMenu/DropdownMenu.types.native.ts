import type { DropdownMenuBaseProps, DropdownMenuItem as DropdownMenuBaseItem } from './DropdownMenu.base';

export type { DropdownMenuBaseProps } from './DropdownMenu.base';

/** The shared item, and what only the native menu draws and says. */
export interface DropdownMenuItem extends DropdownMenuBaseItem {
  children?: DropdownMenuItem[];
  /**
   * The one item that is the current choice: it is washed and announced, and the
   * menu opens on it. For a list one thing is picked from; `checked` is for
   * items that go on and off by themselves.
   */
  selected?: boolean;
  /** What a screen reader says in place of `label`, for an item that shows more than its label. */
  accessibilityLabel?: string;
}

export interface DropdownMenuProps extends Omit<DropdownMenuBaseProps, 'items'> {
  items: DropdownMenuItem[];
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}
