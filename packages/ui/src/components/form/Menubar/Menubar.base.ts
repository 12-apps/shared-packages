/**
 * THE CONTRACT BOTH `Menubar` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
import type { ReactNode } from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

export interface MenubarItem {
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  disabled?: boolean;
  divider?: boolean;
  action?: () => void;
  children?: MenubarItem[];
}

export interface MenubarBaseProps {
  /**
   * The bar's accessible name. REQUIRED: it is a `role="toolbar"` whose items
   * are the host's own, so only the host can say what this bar navigates.
   */
  ariaLabel: string;
  items: MenubarItem[];
  variant?: 'default' | 'glass' | 'gradient' | 'elevated' | 'minimal' | 'bordered';
  size?: SizeValue;
  color?: ColorValue;
  orientation?: 'horizontal' | 'vertical';
  glow?: boolean;
  pulse?: boolean;
  glass?: boolean;
  gradient?: boolean;
  loading?: boolean;
  disabled?: boolean;
  logo?: ReactNode;
  endContent?: ReactNode;
  transparent?: boolean;
  elevation?: number;
  fullWidth?: boolean;
  onClick?: (item: MenubarItem) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  'data-testid'?: string;
}

export interface MenubarGroupBaseProps {
  label: string;
  items: MenubarItem[];
  icon?: ReactNode;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onClick?: (item: MenubarItem) => void;
}

export interface MenubarSeparatorBaseProps {
  orientation?: 'horizontal' | 'vertical';
}
