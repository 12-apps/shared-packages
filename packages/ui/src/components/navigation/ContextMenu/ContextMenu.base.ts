/**
 * THE CONTRACT BOTH `ContextMenu` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
import type { ReactNode } from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

export interface ContextMenuItem {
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
   * Keyboard shortcut to display
   */
  shortcut?: string;
  
  /**
   * Color variant for the item
   */
  color?: ColorValue;
  
  /**
   * Whether the item is dangerous/destructive
   */
  dangerous?: boolean;
}

export interface ContextMenuBaseProps {
  /**
   * The variant of the context menu
   */
  variant?: 'default' | 'glass' | 'dark';
  
  /**
   * Menu items to display
   */
  items: ContextMenuItem[];
  
  /**
   * Target element to attach context menu to
   */
  children: ReactNode;
  
  /**
   * Whether the context menu is disabled
   */
  disabled?: boolean;
  
  /**
   * Callback when menu closes
   */
  onClose?: () => void;
  
  /**
   * Size of the menu items
   */
  size?: SizeValue;
}
