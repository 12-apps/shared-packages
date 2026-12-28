/**
 * THE CONTRACT BOTH `DropdownMenu` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import type { ReactNode } from 'react';

export interface DropdownMenuItem {
  /**
   * Unique identifier for the menu item
   */
  id: string;
  
  /**
   * Label to display for the menu item
   */
  label: string;
  
  /**
   * Icon to display before the label
   */
  icon?: ReactNode;
  
  /**
   * Whether the item is disabled
   */
  disabled?: boolean;
  
  /**
   * Type of menu item
   */
  type?: 'item' | 'divider' | 'header';
  
  /**
   * Click handler for the menu item
   */
  onClick?: () => void;
  
  /**
   * Nested items for submenu
   */
  children?: DropdownMenuItem[];
  
  /**
   * Whether to show a chevron for submenu
   */
  showChevron?: boolean;
  
  /**
   * Custom component to render
   */
  component?: ReactNode;
  
  /**
   * A checkable item's state: set, the item is a `menuitemcheckbox` announced
   * checked or not checked; unset, a plain `menuitem`. The item draws no box of
   * its own, so a caller showing one passes it as `icon`.
   */
  checked?: boolean;

  /**
   * Keyboard shortcut to display
   */
  shortcut?: string;
  
  /**
   * Color variant for the item
   */
  color?: ColorValue;

  /**
   * Test ID for the rendered item.
   *
   * Needed by any surface where an action MOVES into this menu when the row
   * runs out of room: the action's id has to survive the move, or a suite that
   * drives it by id passes on a wide screen and fails on a narrow one.
   */
  dataTestId?: string;
}

export interface DropdownMenuBaseProps {
  /**
   * The variant of the dropdown menu
   */
  variant?: 'default' | 'glass' | 'minimal';
  
  /**
   * Menu items to display
   */
  items: DropdownMenuItem[];
  
  /**
   * Trigger element for the dropdown
   */
  trigger?: ReactNode;
  
  /**
   * Whether the menu is open
   */
  open?: boolean;
  
  /**
   * Callback when menu opens
   */
  onOpen?: () => void;
  
  /**
   * Callback when menu closes
   */
  onClose?: () => void;
  
  /**
   * Size of the menu items
   */
  size?: SizeValue;
  
  /**
   * Maximum height of the menu
   */
  maxHeight?: number | string;
  
  /**
   * Minimum width of the menu
   */
  minWidth?: number | string;
  
  /**
   * Whether to close on item click
   */
  closeOnItemClick?: boolean;
  
  /**
   * Whether to show icons space even when no icons
   */
  showIconSpace?: boolean;
}
